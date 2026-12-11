import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { loadStaticModel } from "./model2vec.ts";

/**
 * `@oh-my-tools/embeddings`: optional local embeddings for hybrid `find` (FR-017, ADR-015).
 * The core imports it dynamically; without it, or without the model, search stays lexical.
 *
 * The model is a Model2Vec static model run in pure JS (tokenizer + embedding table + mean),
 * downloaded once, with the user's consent, into `<data_dir>/models/<name>`.
 */

/** Same shape as `Embedder` in `@oh-my-tools/core` (kept structural so this package does not depend on the core). */
export interface Embedder {
  readonly model: string;
  embed(texts: readonly string[], role: "query" | "passage"): Promise<Float32Array[]>;
}

export interface ModelFile {
  name: string;
  bytes: number;
  /** SHA-256 of the file; checked after download. */
  sha256: string;
}

export interface ModelInfo {
  name: string;
  /** Where it comes from, shown before the download (OT-012). */
  origin: string;
  license: string;
  /** Pinned revision, so every install gets the same bytes. */
  revision: string;
  files: readonly ModelFile[];
}

export const MODELS: Readonly<Record<string, ModelInfo>> = {
  "blink-multilingual-64M-int8": {
    name: "blink-multilingual-64M-int8",
    origin: "https://huggingface.co/minishlab/blink-multilingual-64M-int8",
    license: "MIT",
    revision: "6221f95907a4522e78e9e7663ec65bf86edcffa7",
    files: [
      { name: "config.json", bytes: 86, sha256: "829feadfefd9a20c0b23995cbc0d946b49c9b52f055580576d9f305facc55280" },
      { name: "tokenizer.json", bytes: 11_647_800, sha256: "ef35c27d219591f17dede1e0c14f4c5b9ccf5240faad4b1bb24bcbf51470b97d" },
      { name: "model.safetensors", bytes: 64_000_088, sha256: "728507cfe6788644c6186c18d883c3804468cd14fa317d938a596c12b34df88d" },
    ],
  },
};

/** The model chosen in spike S3 (ADR-015). */
export const DEFAULT_MODEL = "blink-multilingual-64M-int8";

/** A model by name, or the given description itself (tests use a tiny model). */
export function modelInfo(name: string | ModelInfo = DEFAULT_MODEL): ModelInfo {
  if (typeof name !== "string") return name;
  const info = MODELS[name];
  if (info === undefined) throw new Error(`Unknown embeddings model "${name}". Known: ${Object.keys(MODELS).join(", ")}.`);
  return info;
}

export function modelBytes(name: string | ModelInfo = DEFAULT_MODEL): number {
  return modelInfo(name).files.reduce((sum, file) => sum + file.bytes, 0);
}

/** Every file present with the expected size (the hash is checked once, at download). */
export function isModelInstalled(modelsDir: string, name: string | ModelInfo = DEFAULT_MODEL): boolean {
  const info = modelInfo(name);
  const dir = join(modelsDir, info.name);
  return info.files.every((file) => existsSync(join(dir, file.name)) && statSync(join(dir, file.name)).size === file.bytes);
}

/** The embedder of an installed model, or null when the model is not installed. */
export async function createEmbedder(name: string | ModelInfo = DEFAULT_MODEL, options: { modelsDir: string }): Promise<Embedder | null> {
  const info = modelInfo(name);
  if (!isModelInstalled(options.modelsDir, info)) return null;
  const model = loadStaticModel(join(options.modelsDir, info.name));
  return {
    model: info.name,
    async embed(texts) {
      return texts.map((text) => model.encode(text));
    },
  };
}

export interface DownloadOptions {
  modelsDir: string;
  fetch?: typeof globalThis.fetch;
  /** Bytes received so far, out of the total. */
  onProgress?: (received: number, total: number) => void;
}

/**
 * Downloads the model files into `<modelsDir>/<name>`. Files go to a temporary folder,
 * are checked against their size and SHA-256, and only then moved into place, so an
 * interrupted download never leaves a model that looks installed.
 */
export async function downloadModel(name: string | ModelInfo = DEFAULT_MODEL, options: DownloadOptions): Promise<void> {
  const info = modelInfo(name);
  const fetchFn = options.fetch ?? globalThis.fetch;
  const total = modelBytes(info);
  const target = join(options.modelsDir, info.name);
  const temporary = `${target}.${process.pid}.partial`;
  rmSync(temporary, { recursive: true, force: true });
  mkdirSync(temporary, { recursive: true });
  let received = 0;
  try {
    for (const file of info.files) {
      const url = `${info.origin}/resolve/${info.revision}/${file.name}`;
      const response = await fetchFn(url);
      if (!response.ok || response.body === null) throw new Error(`Download of ${file.name} failed: HTTP ${response.status} from ${url}`);
      const hash = createHash("sha256");
      const counted = Readable.fromWeb(response.body as import("node:stream/web").ReadableStream<Uint8Array>).map((chunk: Uint8Array) => {
        hash.update(chunk);
        received += chunk.byteLength;
        options.onProgress?.(received, total);
        return chunk;
      });
      await pipeline(counted, createWriteStream(join(temporary, file.name)));
      const digest = hash.digest("hex");
      if (digest !== file.sha256) throw new Error(`${file.name} from ${url} does not match the expected SHA-256; nothing was installed.`);
    }
    rmSync(target, { recursive: true, force: true });
    renameSync(temporary, target);
  } catch (error) {
    rmSync(temporary, { recursive: true, force: true });
    throw error;
  }
}

export { loadStaticModel } from "./model2vec.ts";
export type { StaticModel } from "./model2vec.ts";
