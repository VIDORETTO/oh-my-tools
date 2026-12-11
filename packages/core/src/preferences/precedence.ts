import { DEFAULT_PROACTIVITY, type Preference, type ProactivityLevel } from "./schema.ts";

/**
 * Precedence (MASTER §14.3, FR-007): session > project > global.
 *
 * - `boost`, `block` and `rule exclude` on the same target compete: the most specific scope wins
 *   (a tie goes to the newest). The losers are shown by `explain` and do not apply.
 * - `rule only`: the most specific scope that has any `only` rule decides; the others are overridden.
 * - `proactivity`: the most specific scope decides; the default is `on_request` (Q-17).
 */

export type ScopeKind = "global" | "project" | "session";

export function scopeKind(scope: string): ScopeKind {
  return scope === "global" ? "global" : scope === "session" ? "session" : "project";
}

const RANK: Record<ScopeKind, number> = { global: 1, project: 2, session: 3 };

export interface PreferenceExplanation {
  preference: Preference;
  status: "active" | "overridden";
  /** Id of the preference that wins over this one, when overridden. */
  overriddenBy?: string;
  /** One sentence, the same for the CLI and the MCP tool. */
  reason: string;
}

export interface EffectivePreferences {
  /** What `find` applies: boosts, blocks and rules that survived precedence. Never `proactivity`. */
  preferences: Preference[];
  proactivity: { level: ProactivityLevel; preference: Preference | null };
  explanations: PreferenceExplanation[];
}

function targetKey(preference: Preference): string {
  if (preference.kind === "proactivity") return "proactivity";
  return JSON.stringify(Object.entries(preference.target).sort(([a], [b]) => a.localeCompare(b)));
}

/** Newer and more specific first. `order` is the position in the loaded list, the last tie-breaker. */
function stronger(a: { p: Preference; order: number }, b: { p: Preference; order: number }): boolean {
  const rank = RANK[scopeKind(a.p.scope)] - RANK[scopeKind(b.p.scope)];
  if (rank !== 0) return rank > 0;
  if (a.p.created_at !== b.p.created_at) return a.p.created_at > b.p.created_at;
  return a.order > b.order;
}

function winnerOf<T extends { p: Preference; order: number }>(group: readonly T[]): T {
  return group.reduce((best, entry) => (stronger(entry, best) ? entry : best));
}

/** Two preferences in the same scope that cannot both stand (AC-009); only a `boost` beside an `only` rule is compatible. */
export function conflicts(a: Preference, b: Preference): boolean {
  if (a.scope !== b.scope) return false;
  if (a.kind === "proactivity" || b.kind === "proactivity") return a.kind === b.kind;
  if (targetKey(a) !== targetKey(b)) return false;
  const boostWithOnly = (x: Preference, y: Preference) => x.kind === "boost" && y.kind === "rule" && y.effect === "only";
  return !(boostWithOnly(a, b) || boostWithOnly(b, a));
}

export function resolvePreferences(all: readonly Preference[]): EffectivePreferences {
  const entries = all.map((p, order) => ({ p, order }));
  const verdict = new Map<string, { overriddenBy: string } | null>();
  const why = new Map<string, string>();

  // Stances: boost, block, rule exclude, grouped by target.
  const groups = new Map<string, typeof entries>();
  for (const entry of entries) {
    const { p } = entry;
    if (p.kind === "proactivity" || (p.kind === "rule" && p.effect === "only")) continue;
    const key = targetKey(p);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  for (const group of groups.values()) {
    const winner = winnerOf(group);
    for (const entry of group) {
      if (entry === winner) verdict.set(entry.p.id, null);
      else {
        verdict.set(entry.p.id, { overriddenBy: winner.p.id });
        why.set(entry.p.id, `${winner.p.id} (${scopeKind(winner.p.scope)}) wins over ${scopeKind(entry.p.scope)} for the same target`);
      }
    }
  }

  // Only-rules: the most specific scope that has any decides.
  const only = entries.filter(({ p }) => p.kind === "rule" && p.effect === "only");
  if (only.length > 0) {
    const top = Math.max(...only.map(({ p }) => RANK[scopeKind(p.scope)]));
    const winner = winnerOf(only.filter(({ p }) => RANK[scopeKind(p.scope)] === top));
    for (const entry of only) {
      if (RANK[scopeKind(entry.p.scope)] === top) verdict.set(entry.p.id, null);
      else {
        verdict.set(entry.p.id, { overriddenBy: winner.p.id });
        why.set(entry.p.id, `${winner.p.id} (${scopeKind(winner.p.scope)}) has \`only\` rules of its own, which replace the ${scopeKind(entry.p.scope)} ones`);
      }
    }
  }

  // Proactivity: the most specific scope decides.
  const levels = entries.filter(({ p }) => p.kind === "proactivity");
  const chosen = levels.length === 0 ? null : winnerOf(levels);
  for (const entry of levels) {
    if (entry === chosen) verdict.set(entry.p.id, null);
    else {
      verdict.set(entry.p.id, { overriddenBy: chosen!.p.id });
      why.set(entry.p.id, `${chosen!.p.id} (${scopeKind(chosen!.p.scope)}) sets the level`);
    }
  }

  const explanations = all.map((preference): PreferenceExplanation => {
    const lost = verdict.get(preference.id);
    return lost
      ? { preference, status: "overridden", overriddenBy: lost.overriddenBy, reason: `overridden: ${why.get(preference.id)}` }
      : { preference, status: "active", reason: `applies in the ${scopeKind(preference.scope)} scope` };
  });
  const active = explanations.filter((entry) => entry.status === "active").map((entry) => entry.preference);
  const pro = chosen === null ? null : chosen.p;
  return {
    preferences: active.filter((p) => p.kind !== "proactivity"),
    proactivity: { level: pro?.kind === "proactivity" ? pro.level : DEFAULT_PROACTIVITY, preference: pro },
    explanations,
  };
}
