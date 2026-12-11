/**
 * Deterministic README summary for T1 cards (FR-013): title, first paragraph and
 * the Usage/Install sections. No LLM, no Markdown parser.
 */

import { sanitize } from "./sanitize.ts";

const PARAGRAPH_MAX = 600;
const SECTION_MAX = 800;
const SECTION_TITLES = /^(usage|install(ation)?|getting started|quick ?start|uso|instala[çc][ãa]o)\b/i;

export interface ReadmeSummary {
  title: string | null;
  firstParagraph: string | null;
  sections: { title: string; text: string }[];
}

/** README summary as stored in a card: sanitized first, with the truncation recorded (AC-038). */
export interface CardReadme extends ReadmeSummary {
  truncated: boolean;
}

/**
 * The only way README text reaches a card: `sanitize()` (FR-018), then the summary.
 * Returns the card flags raised by the content (`suspicious`).
 */
export function readmeForCard(raw: string): { readme: CardReadme; flags: string[] } {
  const sanitized = sanitize(raw);
  return { readme: { ...summarizeReadme(sanitized.text), truncated: sanitized.truncated }, flags: sanitized.flags };
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function isProse(block: string): boolean {
  const line = block.trim();
  if (line === "") return false;
  if (/^(#|```|~~~|<|!\[|\[!\[|\||[-*+] |\d+\. |>)/.test(line)) return false; // headings, code, HTML, images, badges, tables, lists, quotes
  return /[A-Za-zÀ-ÿ]{3}/.test(line);
}

/** Words that only point somewhere ("back to the catalog", "index", "next"); they carry no description. */
const NAVIGATION_WORDS = /\b(voltar|volta|back|home|início|inicio|índice|indice|index|catálogo|catalogo|catalog|anterior|próximo|proximo|previous|next|up|top|topo|to|the|ao|à|ao|da|de|do|para|área|area|readme|menu|docs?|documentação|documentation)\b/gi;

/**
 * True for a paragraph that is only links, images, badges or navigation: once link and image
 * markup, bare URLs, HTML tags, arrows and punctuation (and navigation words) are removed,
 * no word is left. Such a paragraph is not a description of the capability.
 */
export function isNavigationOnly(block: string): boolean {
  const rest = block
    .replace(/!?\[[^\]]*\]\([^)]*\)/g, " ") // images and inline links
    .replace(/!?\[[^\]]*\]\[[^\]]*\]/g, " ") // reference links
    .replace(/<[^>]*>/g, " ") // HTML (badges as <img>, <a>)
    .replace(/https?:\/\/\S+/g, " ")
    .replace(NAVIGATION_WORDS, " ");
  return !/[\p{L}]{2}/u.test(rest);
}

export function summarizeReadme(text: string): ReadmeSummary {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let title: string | null = null;
  let firstParagraph: string | null = null;
  const sections: { title: string; text: string }[] = [];

  let inFence = false;
  let paragraph: string[] = [];
  let current: { title: string; lines: string[]; level: number } | null = null;

  const flushParagraph = () => {
    if (firstParagraph === null && current === null && paragraph.length > 0) {
      const block = paragraph.join(" ");
      if (isProse(block) && !isNavigationOnly(block)) firstParagraph = clip(block, PARAGRAPH_MAX);
    }
    paragraph = [];
  };
  const closeSection = () => {
    if (current) {
      const body = clip(current.lines.join("\n"), SECTION_MAX);
      if (body !== "") sections.push({ title: current.title, text: body });
      current = null;
    }
  };

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      if (current) current.lines.push(line);
      else flushParagraph();
      continue;
    }
    const heading = inFence ? null : /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      flushParagraph();
      const level = heading[1]!.length;
      const headingText = heading[2]!.trim();
      if (title === null && level <= 2) {
        title = headingText;
        continue;
      }
      if (current && level > current.level) {
        current.lines.push(line);
        continue;
      }
      closeSection();
      if (SECTION_TITLES.test(headingText)) current = { title: headingText, lines: [], level };
      continue;
    }
    if (current) {
      current.lines.push(line);
      continue;
    }
    if (inFence || line.trim() === "") flushParagraph();
    else paragraph.push(line.trim());
  }
  flushParagraph();
  closeSection();
  return { title, firstParagraph, sections };
}
