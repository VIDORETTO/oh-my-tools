import { openSync, readFileSync, readSync, closeSync } from "node:fs";
import { join } from "node:path";
import { Tokenizer } from "@huggingface/tokenizers";

/**
 * Model2Vec static model in pure JS (ADR-015): tokenizer, one embedding row per token,
 * mean of the rows, L2 normalisation. No native code, no ONNX runtime.
 *
 * Files in the model folder: `tokenizer.json`, `config.json` and `model.safetensors`
 * holding one `embeddings` tensor `[vocab, dim]` in F32, F16 or I8 (I8 optionally with a
 * per-row F32 `scales` tensor).
 */

/** Tokens read per text, as Model2Vec's default `max_length`. */
export const MAX_TOKENS = 512;

interface TensorInfo {
  dtype: string;
  shape: number[];
  data_offsets: [number, number];
}

export interface SafeTensors {
  header: Record<string, TensorInfo>;
  /** Byte offset of the data section in the file. */
  dataStart: number;
}

export function readSafeTensorsHeader(file: string): SafeTensors {
  const fd = openSync(file, "r");
  try {
    const size = Buffer.alloc(8);
    readSync(fd, size, 0, 8, 0);
    const length = Number(size.readBigUInt64LE(0));
    const json = Buffer.alloc(length);
    readSync(fd, json, 0, length, 8);
    const header = JSON.parse(json.toString("utf8")) as Record<string, TensorInfo>;
    delete header["__metadata__"];
    return { header, dataStart: 8 + length };
  } finally {
    closeSync(fd);
  }
}

function readTensorBytes(file: string, tensors: SafeTensors, name: string): { info: TensorInfo; bytes: Buffer } {
  const info = tensors.header[name];
  if (info === undefined) throw new Error(`${file} has no "${name}" tensor`);
  const [start, end] = info.data_offsets;
  const bytes = Buffer.alloc(end - start);
  const fd = openSync(file, "r");
  try {
    readSync(fd, bytes, 0, bytes.length, tensors.dataStart + start);
  } finally {
    closeSync(fd);
  }
  return { info, bytes };
}

function f16ToF32(h: number): number {
  const sign = h & 0x8000 ? -1 : 1;
  const exponent = (h >> 10) & 0x1f;
  const fraction = h & 0x3ff;
  if (exponent === 0) return sign * 2 ** -14 * (fraction / 1024);
  if (exponent === 0x1f) return fraction ? Number.NaN : sign * Number.POSITIVE_INFINITY;
  return sign * 2 ** (exponent - 15) * (1 + fraction / 1024);
}

/** Embedding table: `row(id, out)` adds row `id` into `out`. */
interface Table {
  vocab: number;
  dim: number;
  addRow(id: number, out: Float32Array): void;
}

function loadTable(file: string): Table {
  const tensors = readSafeTensorsHeader(file);
  const { info, bytes } = readTensorBytes(file, tensors, "embeddings");
  const [vocab, dim] = info.shape as [number, number];
  const aligned = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  if (info.dtype === "F32") {
    const data = new Float32Array(aligned);
    return {
      vocab,
      dim,
      addRow(id, out) {
        const base = id * dim;
        for (let i = 0; i < dim; i++) out[i]! += data[base + i]!;
      },
    };
  }
  if (info.dtype === "F16") {
    const data = new Uint16Array(aligned);
    return {
      vocab,
      dim,
      addRow(id, out) {
        const base = id * dim;
        for (let i = 0; i < dim; i++) out[i]! += f16ToF32(data[base + i]!);
      },
    };
  }
  if (info.dtype === "I8") {
    const data = new Int8Array(aligned);
    // Per-row scales are optional: without them every row has the same scale, which the
    // normalisation cancels (Minish's int8 models ship that way).
    const scaleBytes = tensors.header["scales"] === undefined ? null : readTensorBytes(file, tensors, "scales").bytes;
    const scales = scaleBytes === null ? null : new Float32Array(scaleBytes.buffer.slice(scaleBytes.byteOffset, scaleBytes.byteOffset + scaleBytes.byteLength));
    return {
      vocab,
      dim,
      addRow(id, out) {
        const base = id * dim;
        const scale = scales === null ? 1 : scales[id]!;
        for (let i = 0; i < dim; i++) out[i]! += data[base + i]! * scale;
      },
    };
  }
  throw new Error(`${file}: unsupported dtype ${info.dtype}`);
}

export interface StaticModel {
  readonly dim: number;
  encode(text: string): Float32Array;
}

/** Loads a Model2Vec folder. Throws when a file is missing or malformed. */
export function loadStaticModel(modelDir: string): StaticModel {
  const tokenizerJson = JSON.parse(readFileSync(join(modelDir, "tokenizer.json"), "utf8")) as { model?: { unk_id?: number; unk_token?: string } };
  const config = JSON.parse(readFileSync(join(modelDir, "config.json"), "utf8")) as { normalize?: boolean };
  const tokenizer = new Tokenizer(tokenizerJson, {});
  const table = loadTable(join(modelDir, "model.safetensors"));
  // Unigram models name the unknown token by id, WordPiece by text.
  const unkToken = tokenizerJson.model?.unk_token;
  const unk = tokenizerJson.model?.unk_id ?? (unkToken === undefined ? undefined : tokenizer.token_to_id(unkToken));
  const normalize = config.normalize !== false;

  return {
    dim: table.dim,
    encode(text) {
      const out = new Float32Array(table.dim);
      const ids = tokenizer.encode(text, { add_special_tokens: false }).ids;
      let count = 0;
      for (const id of ids) {
        if (count >= MAX_TOKENS) break;
        if (id === unk || id < 0 || id >= table.vocab) continue;
        table.addRow(id, out);
        count++;
      }
      if (count > 0) for (let i = 0; i < out.length; i++) out[i]! /= count;
      if (normalize) {
        let norm = 0;
        for (const value of out) norm += value * value;
        norm = Math.sqrt(norm);
        if (norm > 0) for (let i = 0; i < out.length; i++) out[i]! /= norm;
      }
      return out;
    },
  };
}
