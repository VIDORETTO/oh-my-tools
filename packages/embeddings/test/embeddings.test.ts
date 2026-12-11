import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmbedder, downloadModel, isModelInstalled, loadStaticModel, MODELS, DEFAULT_MODEL, modelBytes, type ModelInfo } from "../src/index.ts";

/** A tiny Model2Vec model (WordPiece, 4 tokens x 3 dims), built in the test: nothing is downloaded. */
const VOCAB = { "[UNK]": 0, record: 1, screen: 2, gif: 3 };
const ROWS = [
  [9, 9, 9],
  [1, 0, 0],
  [0, 2, 0],
  [0, 0, 3],
];

function tokenizerJson(): string {
  return JSON.stringify({
    version: "1.0",
    truncation: null,
    padding: null,
    added_tokens: [{ id: 0, content: "[UNK]", single_word: false, lstrip: false, rstrip: false, normalized: false, special: true }],
    normalizer: { type: "BertNormalizer", clean_text: true, handle_chinese_chars: true, strip_accents: null, lowercase: true },
    pre_tokenizer: { type: "BertPreTokenizer" },
    post_processor: null,
    decoder: null,
    model: { type: "WordPiece", unk_token: "[UNK]", continuing_subword_prefix: "##", max_input_chars_per_word: 100, vocab: VOCAB },
  });
}

function safetensors(dtype: "F32" | "I8"): Buffer {
  const flat = ROWS.flat();
  const data = dtype === "F32" ? Buffer.from(new Float32Array(flat).buffer) : Buffer.from(new Int8Array(flat).buffer);
  const header = Buffer.from(JSON.stringify({ embeddings: { dtype, shape: [ROWS.length, 3], data_offsets: [0, data.length] } }));
  const size = Buffer.alloc(8);
  size.writeBigUInt64LE(BigInt(header.length));
  return Buffer.concat([size, header, data]);
}

function modelFiles(dtype: "F32" | "I8" = "F32"): Record<string, Buffer> {
  return {
    "config.json": Buffer.from(JSON.stringify({ normalize: true })),
    "tokenizer.json": Buffer.from(tokenizerJson()),
    "model.safetensors": safetensors(dtype),
  };
}

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function tinyInfo(files = modelFiles()): ModelInfo {
  return {
    name: "tiny-test",
    origin: "https://models.example/tiny-test",
    license: "MIT",
    revision: "abc123",
    files: Object.entries(files).map(([name, bytes]) => ({ name, bytes: bytes.length, sha256: sha256(bytes) })),
  };
}

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "omt-embeddings-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function install(files: Record<string, Buffer>, name = "tiny-test"): string {
  const target = join(dir, name);
  mkdirSync(target, { recursive: true });
  for (const [file, bytes] of Object.entries(files)) writeFileSync(join(target, file), bytes);
  return target;
}

describe("Model2Vec static model in pure JS", () => {
  it.each(["F32", "I8"] as const)("embeds a text as the normalised mean of its token rows, skipping unknown tokens (%s)", (dtype) => {
    const model = loadStaticModel(install(modelFiles(dtype)));
    expect(model.dim).toBe(3);
    const both = Array.from(model.encode("Record SCREEN"));
    expect(both[0]).toBeCloseTo(1 / Math.sqrt(5));
    expect(both[1]).toBeCloseTo(2 / Math.sqrt(5));
    expect(both[2]).toBeCloseTo(0);
    expect(Array.from(model.encode("record zzz"))).toEqual([1, 0, 0]);
    expect(Array.from(model.encode("zzz"))).toEqual([0, 0, 0]);
  });
});

describe("createEmbedder / downloadModel (OT-012)", () => {
  it("createEmbedder is null while the model is not installed, and embeds once it is", async () => {
    const info = tinyInfo();
    expect(await createEmbedder(info, { modelsDir: dir })).toBeNull();
    install(modelFiles());
    const embedder = (await createEmbedder(info, { modelsDir: dir }))!;
    expect(embedder.model).toBe("tiny-test");
    const [vector] = await embedder.embed(["gif"], "query");
    expect(Array.from(vector!)).toEqual([0, 0, 1]);
  });

  it("downloads the pinned revision, checks each file and installs it, reporting progress", async () => {
    const files = modelFiles();
    const info = tinyInfo(files);
    const urls: string[] = [];
    const fetch = vi.fn(async (url: string | URL | Request) => {
      urls.push(String(url));
      const name = String(url).split("/").at(-1)!;
      return new Response(files[name]!);
    }) as unknown as typeof globalThis.fetch;
    const progress: number[] = [];
    await downloadModel(info, { modelsDir: dir, fetch, onProgress: (received) => progress.push(received) });
    expect(urls).toEqual(info.files.map((file) => `https://models.example/tiny-test/resolve/abc123/${file.name}`));
    expect(isModelInstalled(dir, info)).toBe(true);
    expect(progress.at(-1)).toBe(modelBytes(info));
    expect(readdirSync(dir)).toEqual(["tiny-test"]);
  });

  it("a file that does not match its SHA-256 installs nothing", async () => {
    const files = modelFiles();
    const info = tinyInfo(files);
    const fetch = (async (url: string | URL | Request) => {
      const name = String(url).split("/").at(-1)!;
      return new Response(name === "model.safetensors" ? Buffer.alloc(files[name]!.length) : files[name]!);
    }) as typeof globalThis.fetch;
    await expect(downloadModel(info, { modelsDir: dir, fetch })).rejects.toThrow(/SHA-256/);
    expect(isModelInstalled(dir, info)).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("an HTTP error installs nothing", async () => {
    const info = tinyInfo();
    const fetch = (async () => new Response("not found", { status: 404 })) as typeof globalThis.fetch;
    await expect(downloadModel(info, { modelsDir: dir, fetch })).rejects.toThrow(/HTTP 404/);
    expect(existsSync(join(dir, "tiny-test"))).toBe(false);
  });

  it("the default model is the one chosen in ADR-015, pinned and about 76 MB", () => {
    const info = MODELS[DEFAULT_MODEL]!;
    expect(info.origin).toBe("https://huggingface.co/minishlab/blink-multilingual-64M-int8");
    expect(info.revision).toMatch(/^[0-9a-f]{40}$/);
    expect(Math.round(modelBytes() / 1_000_000)).toBe(76);
  });
});
