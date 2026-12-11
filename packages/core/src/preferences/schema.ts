import { z } from "zod";
import { OmtError } from "../errors.ts";

/**
 * Preference schema (MASTER §14, FR-007). One `[[preference]]` in `preferences.toml` is one
 * `Preference`. Kinds: `boost` (soft factor), `rule` (hard `only`/`exclude` filter), `block`
 * (one capability, never recommended) and `proactivity` (how forward the agent is).
 */

export const PREFERENCE_KINDS = ["boost", "rule", "block", "proactivity"] as const;
export type PreferenceKind = (typeof PREFERENCE_KINDS)[number];

export const PREFERENCE_ORIGINS = ["toolkit", "owned", "starred", "external"] as const;
export const PROACTIVITY_LEVELS = ["off", "on_request", "contextual", "proactive"] as const;
export type ProactivityLevel = (typeof PROACTIVITY_LEVELS)[number];
/** Q-17: nothing proactive without opt-in. */
export const DEFAULT_PROACTIVITY: ProactivityLevel = "on_request";

/** A boost is a limited factor on the score (FR-008); same bounds as the origin weights. */
export const BOOST_MIN = 0.5;
export const BOOST_MAX = 1.5;
export const DEFAULT_BOOST_WEIGHT = 1.3;

export const PREFERENCES_FILE_VERSION = 1;

const text = z.string().trim().min(1).max(200);
const many = <T extends z.ZodType>(item: T) => z.union([item, z.array(item).min(1)]);

function list(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : typeof value === "string" ? [value] : value;
}

/** Lowercased, deduplicated, sorted; one value stays a scalar so the TOML reads `origin = "owned"`. */
function canonical(value: string | string[] | undefined, fold: boolean): string | string[] | undefined {
  if (value === undefined) return undefined;
  const items = [...new Set(list(value).map((entry) => (fold ? entry.toLowerCase() : entry)))].sort();
  return items.length === 1 ? items[0]! : items;
}

const TargetShape = z.strictObject({
  origin: many(z.enum(PREFERENCE_ORIGINS)).optional(),
  topic: many(text).optional(),
  owner: many(text).optional(),
  capability: many(text).optional(),
});

export interface Target {
  origin?: string | string[];
  topic?: string | string[];
  owner?: string | string[];
  capability?: string | string[];
}

function normalize(target: z.infer<typeof TargetShape>): Target {
  const out: Target = {};
  const origin = canonical(target.origin, true);
  const topic = canonical(target.topic, true);
  const owner = canonical(target.owner, true);
  const capability = canonical(target.capability, false);
  if (origin !== undefined) out.origin = origin;
  if (topic !== undefined) out.topic = topic;
  if (owner !== undefined) out.owner = owner;
  if (capability !== undefined) out.capability = capability;
  return out;
}

const NEEDS_TARGET = "the target needs at least one of origin, topic, owner or capability";

const AnyTarget = TargetShape.refine((t) => Object.keys(t).length > 0, NEEDS_TARGET).transform(normalize);
const RuleTarget = TargetShape.omit({ capability: true })
  .refine((t) => Object.keys(t).length > 0, "a rule needs at least one of origin, topic or owner")
  .transform(normalize);
const BlockTarget = z
  .strictObject({ capability: many(text) })
  .transform((t) => normalize(t));

const common = {
  statement: z.string().trim().min(1).max(300).optional(),
  source: z.enum(["user", "agent"]).default("user"),
  created_by: z.string().trim().min(1).max(80).optional(),
};

const fields = {
  boost: { kind: z.literal("boost"), target: AnyTarget, weight: z.number().min(BOOST_MIN).max(BOOST_MAX).default(DEFAULT_BOOST_WEIGHT) },
  rule: { kind: z.literal("rule"), effect: z.enum(["only", "exclude"]), target: RuleTarget },
  block: { kind: z.literal("block"), target: BlockTarget },
  proactivity: { kind: z.literal("proactivity"), level: z.enum(PROACTIVITY_LEVELS) },
} as const;

function union<E extends z.ZodRawShape>(extra: E) {
  return z.discriminatedUnion("kind", [
    z.strictObject({ ...fields.boost, ...common, ...extra }),
    z.strictObject({ ...fields.rule, ...common, ...extra }),
    z.strictObject({ ...fields.block, ...common, ...extra }),
    z.strictObject({ ...fields.proactivity, ...common, ...extra }),
  ]);
}

/** What a caller supplies: the id, the creation time and (usually) the scope are filled in by the store. */
export const NewPreferenceSchema = union({ scope: z.string().trim().min(1).optional() });

const ScopeSchema = z.string().regex(/^(global|session|project:.+)$/, 'must be "global", "session" or "project:<id>"');
const IdSchema = z.string().regex(/^p-\d{3,}$/, 'must look like "p-001"');

/** One stored preference (the file and `list()`). */
export const PreferenceSchema = union({ id: IdSchema, scope: ScopeSchema, created_at: z.string().min(1) });

export type Preference = z.infer<typeof PreferenceSchema>;
export type NewPreference = z.input<typeof NewPreferenceSchema>;
export type ParsedNewPreference = z.output<typeof NewPreferenceSchema>;

export function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      const unknownKeys = issue.code === "unrecognized_keys" ? `unknown field ${issue.keys.map((key) => `"${key}"`).join(", ")}` : null;
      return `${path === "" ? "" : `\`${path}\` `}${unknownKeys ?? issue.message}`.trim();
    })
    .join("; ");
}

export function invalid(message: string): OmtError {
  return new OmtError("preference_invalid", message);
}

/** Validates a caller's input; unknown kinds get a message that lists the valid ones. */
export function parseNewPreference(input: unknown): ParsedNewPreference {
  const kind = typeof input === "object" && input !== null ? (input as { kind?: unknown }).kind : undefined;
  if (typeof kind !== "string" || !(PREFERENCE_KINDS as readonly string[]).includes(kind)) {
    throw invalid(`Unknown preference kind ${JSON.stringify(kind)}. Use one of: ${PREFERENCE_KINDS.join(", ")}.`);
  }
  const result = NewPreferenceSchema.safeParse(input);
  if (!result.success) throw invalid(`Invalid ${kind} preference: ${formatIssues(result.error)}.`);
  return result.data;
}

export function targetValues(value: string | string[] | undefined): string[] {
  return list(value);
}

/** `origin=owned, topic=pdf|docs`, the same text in `why`, `list` and `explain`. */
export function describeTarget(target: Target): string {
  return (["origin", "topic", "owner", "capability"] as const)
    .filter((key) => target[key] !== undefined)
    .map((key) => `${key}=${list(target[key]).join("|")}`)
    .join(", ");
}

/** One line: `p-001 [global] boost origin=owned x1.3 - "statement"`. */
export function describePreference(preference: Preference): string {
  const body =
    preference.kind === "boost"
      ? `boost ${describeTarget(preference.target)} x${preference.weight}`
      : preference.kind === "rule"
        ? `rule ${preference.effect} ${describeTarget(preference.target)}`
        : preference.kind === "block"
          ? `block ${describeTarget(preference.target)}`
          : `proactivity ${preference.level}`;
  const statement = preference.statement === undefined ? "" : ` - "${preference.statement}"`;
  return `${preference.id} [${preference.scope}] ${body}${statement}`;
}
