import { FIELDS, termMatches, tokenize, type Field, type QueryTerm } from "./lexical.ts";

/** Query words that matched each field, in query order, with the same rules as FTS5. */
export function matchedTerms(fields: Record<Field, string>, terms: readonly QueryTerm[]): Partial<Record<Field, string[]>> {
  const matched: Partial<Record<Field, string[]>> = {};
  for (const field of FIELDS) {
    const tokens = tokenize(fields[field]);
    const words = terms.filter((term) => tokens.some((token) => termMatches(term, token))).map((term) => term.word);
    if (words.length > 0) matched[field] = words;
  }
  return matched;
}

/** How a field is named in `why`; the notes are the user's own words (FR-010). */
const FIELD_LABEL: Record<Field, string> = { name: "name", summary: "summary", topics: "topics", readme: "readme", notes: "your note" };

/**
 * `why` for one item: fields and words that matched, then the origin weight, then
 * flags that changed the score. E.g. `["name: extract, pdf", "origin: toolkit (x1.4)"]`.
 */
export function explain(
  fields: Record<Field, string>,
  terms: readonly QueryTerm[],
  origin: { name: string; weight: number },
  penalties: readonly { flag: string; factor: number }[],
): string[] {
  const why = Object.entries(matchedTerms(fields, terms)).map(([field, words]) => `${FIELD_LABEL[field as Field]}: ${words.join(", ")}`);
  why.push(`origin: ${origin.name} (x${origin.weight})`);
  for (const penalty of penalties) why.push(`flag: ${penalty.flag} (x${penalty.factor})`);
  return why;
}
