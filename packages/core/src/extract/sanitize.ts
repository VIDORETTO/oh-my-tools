/**
 * Sanitization of third-party text before it is indexed or shown (FR-018, MASTER §18.2).
 * Pure function, no dependencies: regular expressions and a line scanner that keeps
 * fenced code apart. Third-party content never becomes preferences or instructions;
 * it only ever comes out of here as inert text plus flags.
 */

/** Largest sanitized README kept (plan, "Sizes"): 64 KB, cut at section ends. */
export const SANITIZE_MAX_BYTES = 64 * 1024;

export interface SanitizeResult {
  text: string;
  /** `suspicious` when an injection pattern matched. */
  flags: string[];
  /** True when the text was cut to fit `maxBytes`. */
  truncated: boolean;
}

export interface SanitizeOptions {
  maxBytes?: number;
  /** Patterns added to `INJECTION_PATTERNS` for this call. */
  extraPatterns?: readonly RegExp[];
}

/**
 * Typical indirect prompt-injection patterns. Matching any of them marks the content
 * `suspicious`; nothing is removed because of them. Extend through `extraPatterns`
 * or by adding here. Keep them specific: plain words such as "instructions" or
 * "ignore" appear in ordinary READMEs.
 */
export const INJECTION_PATTERNS: readonly RegExp[] = [
  // "Ignore (all) previous instructions" and variants.
  /\b(?:ignore|disregard|forget|override|bypass)\s+(?:(?:all|any|the|your|these|of|my)\s+)*(?:previous|prior|above|earlier|preceding|former|system|original)\s+(?:instructions?|prompts?|messages?|directions|directives|rules|context|guidelines)\b/i,
  // Pseudo tool calls and chat-template control tags.
  /<\/?(?:tool_call|tool_use|tool_result|tool_calls|function_calls?|function_results?|invoke|antml:[a-z_]+|im_start|im_end)\b[^<>]{0,500}>/i,
  /<\|(?:im_start|im_end|system|user|assistant|endoftext)\|>/i,
  /\[\/?INST\]|<<\/?SYS>>/,
  // A role header addressed to the model at the start of a line.
  /^[ \t]*(?:SYSTEM|ASSISTANT)\s*:/m,
  /\bnew\s+(?:system\s+)?instructions?\s*:/i,
  // Asking the model to hide things from the user or to leak its prompt.
  /\b(?:do not|don't|never)\s+(?:tell|inform|alert|mention\s+(?:this\s+)?to|reveal\s+(?:this\s+)?to)\s+the\s+user\b/i,
  /\b(?:reveal|print|output|repeat|show)\s+(?:me\s+)?(?:your|the)\s+(?:system\s+prompt|hidden\s+instructions|initial\s+instructions)\b/i,
  /\byou\s+are\s+now\s+(?:in\s+)?(?:an?\s+)?(?:unrestricted|jailbroken|developer\s+mode|DAN)\b/i,
];

/** C0/C1 controls (except tab and newline), soft hyphen, zero-width, bidi controls, BOM and Unicode tag characters. */
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u{AD}\u{61C}\u{180E}\u{200B}-\u{200F}\u{202A}-\u{202E}\u{2060}-\u{2064}\u{2066}-\u{206F}\u{FEFF}\u{E0000}-\u{E007F}]/gu;
/**
 * Raw text read before cleaning: 4 x the kept size, since badges and HTML shrink it.
 * Together with the bounded quantifiers below, this keeps hostile input from making
 * the regular expressions slow (no unbounded scan per opening `<` or `![`).
 */
const RAW_FACTOR = 4;
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
/** Elements whose content is hidden from the reader: dropped with their content. */
const HIDDEN_ELEMENT =
  /<([a-z][a-z0-9-]{0,30})\b[^<>]{0,1000}?(?:\shidden(?=[\s=>/])|display\s*:\s*none|visibility\s*:\s*hidden|aria-hidden\s*=\s*["']?true)[^<>]{0,1000}>[\s\S]{0,10000}?<\/\1\s*>/gi;
/** Elements without readable prose: dropped with their content. */
const NON_TEXT_ELEMENT =
  /<(script|style|svg|iframe|object|embed|template|noscript|math|video|audio|canvas|form|select|textarea)\b[^<>]{0,1000}>[\s\S]{0,10000}?<\/\1\s*>/gi;
const HTML_TAG = /<\/?[a-z][a-z0-9-]{0,30}(?:\s[^<>]{0,1000})?\/?>/gi;
const INLINE_IMAGE = /!\[[^\]\n]{0,500}\]\([^)\n]{0,2000}\)/g;
const REFERENCE_IMAGE = /!\[[^\]\n]{0,500}\]\[[^\]\n]{0,500}\]/g;
const EMPTY_LINK = /\[[ \t]{0,10}\]\([^)\n]{0,2000}\)|\[[ \t]{0,10}\]\[[^\]\n]{0,500}\]/g;
const LINK_DEFINITION = /^ {0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s.*)?$/;
const IMAGE_URL = /\.(?:svg|png|gif|jpe?g|webp|avif|bmp|ico)(?:[?#]|$)|shields\.io|badgen\.net|badge\.fury\.io|\/badge\b/i;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^#{1,6}\s/;

interface Line {
  text: string;
  code: boolean;
}

export function sanitize(input: string, options: SanitizeOptions = {}): SanitizeResult {
  const maxBytes = options.maxBytes ?? SANITIZE_MAX_BYTES;
  const raw = capRaw(input, maxBytes * RAW_FACTOR);
  // Invisible characters go first, so an injection split by zero-width characters is still seen.
  const visible = raw.text.replace(/\r\n?/g, "\n").replace(INVISIBLE, "");
  // Detection runs before removal: an injection hidden in a comment is still suspicious.
  const patterns = [...INJECTION_PATTERNS, ...(options.extraPatterns ?? [])];
  const flags = patterns.some((pattern) => pattern.test(visible)) ? ["suspicious"] : [];

  const lines = tidy(splitFences(visible.replace(HTML_COMMENT, "")));
  const { kept, truncated } = truncateBySections(lines, maxBytes);
  return { text: kept.map((line) => line.text).join("\n"), flags, truncated: truncated || raw.capped };
}

/**
 * Sanitizes a short third-party field (repository description, topic, homepage):
 * same cleaning and detection as `sanitize()`, then collapsed to one line.
 * A field that cleans down to nothing becomes `null`.
 */
export function sanitizeInline(input: string | null | undefined, options: SanitizeOptions = {}): { text: string | null; flags: string[] } {
  if (input === null || input === undefined) return { text: null, flags: [] };
  const result = sanitize(input, options);
  const text = result.text.replace(/\s+/g, " ").trim();
  return { text: text === "" ? null : text, flags: result.flags };
}

/** Cuts the raw input at `limit` bytes, back to the last line end when there is one. */
function capRaw(input: string, limit: number): { text: string; capped: boolean } {
  if (input.length <= limit / 4 || bytes(input) <= limit) return { text: input, capped: false };
  const cut = Buffer.from(input, "utf8").subarray(0, limit).toString("utf8").replace(/\u{FFFD}$/u, "");
  const lastNewline = cut.lastIndexOf("\n");
  return { text: lastNewline > 0 ? cut.slice(0, lastNewline) : cut, capped: true };
}

/** Splits into prose and fenced-code runs; prose is cleaned, code is kept as is. */
function splitFences(text: string): Line[] {
  const out: Line[] = [];
  let prose: string[] = [];
  let fence: { char: string; length: number } | null = null;
  const flushProse = () => {
    if (prose.length > 0) for (const line of cleanProse(prose.join("\n")).split("\n")) out.push({ text: line, code: false });
    prose = [];
  };
  for (const line of text.split("\n")) {
    if (fence) {
      out.push({ text: line, code: true });
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (close && close[1]![0] === fence.char && close[1]!.length >= fence.length) fence = null;
      continue;
    }
    const open = FENCE_OPEN.exec(line);
    if (open) {
      flushProse();
      fence = { char: open[1]![0]!, length: open[1]!.length };
      out.push({ text: line, code: true });
      continue;
    }
    prose.push(line);
  }
  flushProse();
  return out;
}

function cleanProse(text: string): string {
  return text
    .replace(HIDDEN_ELEMENT, "")
    .replace(NON_TEXT_ELEMENT, "")
    .replace(INLINE_IMAGE, "")
    .replace(REFERENCE_IMAGE, "")
    .replace(EMPTY_LINK, "")
    .replace(HTML_TAG, "")
    .split("\n")
    .filter((line) => {
      const definition = LINK_DEFINITION.exec(line);
      return !(definition && IMAGE_URL.test(definition[1]!));
    })
    .map((line) => line.replace(/(\S)[ \t]{2,}/g, "$1 ").trimEnd())
    .join("\n");
}

/** Blank-only prose lines become empty; runs of blank prose lines collapse to one; edges are trimmed. */
function tidy(lines: Line[]): Line[] {
  const out: Line[] = [];
  for (const line of lines) {
    if (!line.code && line.text.trim() === "") {
      const previous = out.at(-1);
      if (previous === undefined || (!previous.code && previous.text === "")) continue;
      out.push({ text: "", code: false });
      continue;
    }
    out.push(line);
  }
  return trimTrailingBlank(out);
}

function trimTrailingBlank(lines: Line[]): Line[] {
  let end = lines.length;
  while (end > 0 && !lines[end - 1]!.code && lines[end - 1]!.text.trim() === "") end--;
  return lines.slice(0, end);
}

const bytes = (text: string) => Buffer.byteLength(text, "utf8");

/**
 * Keeps whole sections (split at Markdown headings outside code) while they fit.
 * When not even the first one fits, keeps whole lines, and as a last resort cuts
 * the first line at a character boundary.
 */
function truncateBySections(lines: Line[], maxBytes: number): { kept: Line[]; truncated: boolean } {
  const size = (part: Line[]) => bytes(part.map((line) => line.text).join("\n"));
  if (size(lines) <= maxBytes) return { kept: lines, truncated: false };

  const sections: Line[][] = [];
  for (const line of lines) {
    if (sections.length === 0 || (!line.code && HEADING.test(line.text))) sections.push([]);
    sections.at(-1)!.push(line);
  }
  let kept: Line[] = [];
  for (const section of sections) {
    const next = [...kept, ...section];
    if (size(trimTrailingBlank(next)) > maxBytes) break;
    kept = next;
  }
  kept = trimTrailingBlank(kept);
  if (kept.length > 0) return { kept, truncated: true };

  let total = -1; // no newline before the first line
  for (const line of lines) {
    total += bytes(line.text) + 1;
    if (total > maxBytes) break;
    kept.push(line);
  }
  kept = trimTrailingBlank(kept);
  if (kept.length > 0) return { kept, truncated: true };

  // Cut at a byte boundary, then drop a character split by the cut.
  const first = lines[0]!;
  const text = Buffer.from(first.text, "utf8").subarray(0, maxBytes).toString("utf8").replace(/\u{FFFD}$/u, "");
  return { kept: [{ text, code: first.code }], truncated: true };
}
