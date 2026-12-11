import type { DatabaseSync } from "node:sqlite";
import type { FindItem } from "../index/search.ts";
import type { EffectivePreferences } from "../preferences/precedence.ts";
import { BOOST_MAX, BOOST_MIN, describeTarget, targetValues, type Preference, type Target } from "../preferences/schema.ts";

/** What a preference can match besides what a `FindItem` already carries (origin, id). */
export interface ItemMeta {
  owner: string;
  topics: readonly string[];
}

const fold = (value: string) => value.toLowerCase();

/** Every field the target names must match (AND); several values in one field match any of them (OR). */
export function matchesTarget(target: Target, item: FindItem, meta: ItemMeta | undefined): boolean {
  const has = (wanted: string[], got: readonly string[]) => wanted.some((value) => got.some((entry) => fold(entry) === fold(value)));
  if (target.origin !== undefined && !has(targetValues(target.origin), [item.origin])) return false;
  if (target.capability !== undefined && !has(targetValues(target.capability), [item.id])) return false;
  if (target.owner !== undefined && !has(targetValues(target.owner), meta === undefined ? [] : [meta.owner])) return false;
  if (target.topic !== undefined && !has(targetValues(target.topic), meta?.topics ?? [])) return false;
  return true;
}

/** Owner and topics of the given capability ids, read from the catalog. */
export function loadItemMeta(db: DatabaseSync, ids: readonly string[]): Map<string, ItemMeta> {
  const meta = new Map<string, ItemMeta>();
  if (ids.length === 0) return meta;
  const rows = db
    .prepare(
      `SELECT c.id AS id, r.owner AS owner, json_extract(c.card, '$.topics') AS topics
         FROM capabilities AS c JOIN repositories AS r ON r.node_id = c.repo_node_id
        WHERE c.id IN (${ids.map(() => "?").join(", ")}) AND r.status = 'active'`,
    )
    .all(...ids) as unknown as { id: string; owner: string; topics: string | null }[];
  for (const row of rows) {
    if (meta.has(row.id)) continue;
    let topics: string[] = [];
    try {
      const parsed: unknown = row.topics === null ? [] : JSON.parse(row.topics);
      topics = Array.isArray(parsed) ? parsed.filter((topic): topic is string => typeof topic === "string") : [];
    } catch {
      topics = [];
    }
    meta.set(row.id, { owner: row.owner, topics });
  }
  return meta;
}

const clamp = (value: number) => Math.min(BOOST_MAX, Math.max(BOOST_MIN, value));

/**
 * Re-ranks the F1 result with the preferences in effect (FR-008): `block` and `rule` are hard
 * filters, `boost` a factor (the product is limited to 0.5-1.5). Each effect on an item is a
 * `pref:<id>` line in its `why`. Without preferences it returns `items` itself.
 */
export function applyPreferences(items: readonly FindItem[], effective: EffectivePreferences, meta: ReadonlyMap<string, ItemMeta>): FindItem[] {
  const { preferences } = effective;
  if (preferences.length === 0) return [...items];
  const rules = (effect: "only" | "exclude") => preferences.filter((p): p is Extract<Preference, { kind: "rule" }> => p.kind === "rule" && p.effect === effect);
  const blocks = preferences.filter((p): p is Extract<Preference, { kind: "block" }> => p.kind === "block");
  const boosts = preferences.filter((p): p is Extract<Preference, { kind: "boost" }> => p.kind === "boost");
  const only = rules("only");
  const exclude = rules("exclude");

  const kept = items.filter((item) => {
    const itemMeta = meta.get(item.id);
    if ([...blocks, ...exclude].some((p) => matchesTarget(p.target, item, itemMeta))) return false;
    return only.every((p) => matchesTarget(p.target, item, itemMeta));
  });

  return kept
    .map((item) => {
      const itemMeta = meta.get(item.id);
      const why = [...item.why];
      for (const p of only) why.push(`pref:${p.id} rule only: ${describeTarget(p.target)}`);
      const matching = boosts.filter((p) => matchesTarget(p.target, item, itemMeta));
      for (const p of matching) why.push(`pref:${p.id} boost x${p.weight}: ${describeTarget(p.target)}`);
      const factor = clamp(matching.reduce((product, p) => product * p.weight, 1));
      return { ...item, score: matching.length === 0 ? item.score : Math.round(item.score * factor * 1000) / 1000, why };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
