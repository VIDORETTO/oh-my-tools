/** Where a managed block sits in a text: `[start, end)` covers its marker lines and their line breaks. */
export interface TomlBlockLocation {
  start: number;
  end: number;
}

/** The two marker comment lines that delimit the block owned by oh-my-tools under `id`. */
export function markers(id: string): { begin: string; end: string } {
  return { begin: `# >>> oh-my-tools:${id} (managed; do not edit) >>>`, end: `# <<< oh-my-tools:${id} <<<` };
}

function eolOf(text: string): string {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

export function findBlock(text: string, id: string): TomlBlockLocation | undefined {
  const { begin, end } = markers(id);
  const start = text.indexOf(begin);
  if (start === -1) return undefined;
  const endMarker = text.indexOf(end, start);
  if (endMarker === -1) return undefined;
  let stop = endMarker + end.length;
  if (text.startsWith("\r\n", stop)) stop += 2;
  else if (text[stop] === "\n") stop += 1;
  return { start, end: stop };
}

/** Writes `body` between the markers, replacing an existing block in place or appending a new one. Text outside the block is never touched. */
export function upsertBlock(text: string, id: string, body: string): string {
  const eol = eolOf(text);
  const { begin, end } = markers(id);
  const block = `${begin}${eol}${body.replace(/\r?\n/g, eol).replace(/(\r?\n)+$/, "")}${eol}${end}${eol}`;
  const existing = findBlock(text, id);
  if (existing !== undefined) return text.slice(0, existing.start) + block + text.slice(existing.end);
  const lead = text === "" || text.endsWith("\n") ? "" : eol;
  return text + lead + block;
}

/** Removes the block; text without one is returned unchanged. */
export function removeBlock(text: string, id: string): string {
  const existing = findBlock(text, id);
  return existing === undefined ? text : text.slice(0, existing.start) + text.slice(existing.end);
}

/** True when a `[table]` header with this exact dotted name exists (used to refuse a duplicate outside our block). */
export function hasTomlTable(text: string, table: string): boolean {
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\./g, "\\s*\\.\\s*");
  return new RegExp(`^[ \\t]*\\[\\s*${escaped}\\s*\\]`, "m").test(text);
}

/** Removes a `[table]` and its `[table.sub]` tables (header to the next unrelated header). Used only for `--force` over a hand-written entry. */
export function removeTomlTable(text: string, table: string): string {
  const lines = text.split(/(?<=\n)/);
  const header = /^[ \t]*\[\[?\s*([^\]]+?)\s*\]\]?[ \t]*(?:#.*)?\r?\n?$/;
  const normalize = (name: string): string => name.replace(/\s*\.\s*/g, ".");
  let skipping = false;
  const kept: string[] = [];
  for (const line of lines) {
    const match = header.exec(line);
    if (match !== null) {
      const name = normalize(match[1]!);
      skipping = name === table || name.startsWith(`${table}.`);
    }
    if (!skipping) kept.push(line);
  }
  return kept.join("");
}
