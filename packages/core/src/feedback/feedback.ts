import { OmtError } from "../errors.ts";
import { resolveCatalogPaths, type CatalogOptions } from "../config/config.ts";
import { sanitize } from "../extract/sanitize.ts";
import { show } from "../show.ts";
import { CatalogRepo } from "../store/catalog-repo.ts";
import { Store } from "../store/store.ts";

/**
 * Intent notes and feedback events (FR-010, FR-011, FR-019). Every text written here comes from the
 * user or from an agent, so it goes through the F1 `sanitize()` first (OT-005): invisible and
 * hidden content is removed and an injection pattern marks the row `suspicious`. A note or a
 * reason is data for search and history only; nothing in this module creates a preference.
 */

export const EVENT_TYPES = ["suggested", "accepted", "rejected"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Longest note or reason kept, in characters (a note is a sentence, not a document). */
export const FEEDBACK_TEXT_MAX = 500;

export interface Note {
  id: number;
  /** Current public id of the capability the note belongs to. */
  capabilityId: string;
  text: string;
  /** `suspicious` when the text matched an injection pattern. */
  flags: string[];
  createdAt: string;
}

export interface FeedbackEvent {
  id: number;
  type: EventType;
  capabilityId: string;
  project: string | null;
  harness: string | null;
  /** Sanitized; null when none was given. */
  reason: string | null;
  flags: string[];
  createdAt: string;
}

export interface RecordEventInput {
  type: EventType;
  /** Public id or an alias, as `omt show` takes it. */
  capabilityId: string;
  project?: string;
  harness?: string;
  reason?: string;
}

export interface ListEventsFilter {
  /** A project id; `null` selects the events recorded without a project. Absent: all. */
  project?: string | null;
  /** Public id or alias. */
  capabilityId?: string;
  type?: EventType;
  /** Newest first; default 100. */
  limit?: number;
}

export interface FeedbackOptions extends CatalogOptions {
  clock?: () => Date;
}

export interface Feedback {
  /** Adds an intent note to a capability; the next `find` indexes it, lexically and by meaning. */
  addNote(capabilityId: string, text: string): Note;
  /** Notes of one capability (public id or alias), or of all, oldest first. */
  listNotes(capabilityId?: string): Note[];
  recordEvent(input: RecordEventInput): FeedbackEvent;
  /** Newest first. */
  listEvents(filter?: ListEventsFilter): FeedbackEvent[];
}

interface CleanText {
  text: string;
  flags: string[];
}

function clean(raw: string, what: string): CleanText {
  const result = sanitize(raw, { maxBytes: FEEDBACK_TEXT_MAX * 4 });
  const text = result.text.replace(/\s+/g, " ").trim().slice(0, FEEDBACK_TEXT_MAX).trim();
  if (text === "") throw new OmtError("invalid_input", `The ${what} is empty.`);
  return { text, flags: result.flags };
}

interface NoteRow {
  id: number;
  text: string;
  flags: string;
  created_at: string;
  cap_id: string | null;
  repo_node_id: string;
  path: string;
}

interface EventRow {
  id: number;
  type: EventType;
  project: string | null;
  harness: string | null;
  reason: string | null;
  flags: string;
  created_at: string;
  cap_id: string | null;
  repo_node_id: string;
  path: string;
}

/** Same public id as the capability has today; the stored (repo, path) when it is gone. */
const CAP_ID = "(SELECT c.id FROM capabilities c WHERE c.repo_node_id = x.repo_node_id AND c.path = x.path)";

/** Library entry for notes and events; `omt note` and the MCP `record_feedback` tool are thin callers. */
export function createFeedback(options: FeedbackOptions = {}): Feedback {
  const paths = resolveCatalogPaths(options);
  const clock = options.clock ?? (() => new Date());

  function withStore<T>(fn: (store: Store) => T): T {
    const store = Store.open(paths.indexFile, { create: false });
    try {
      return fn(store);
    } finally {
      store.close();
    }
  }

  /** Resolves ids and aliases like `show`; an unknown id throws `capability_not_found` with suggestions. */
  function resolve(store: Store, id: string): { repoNodeId: string; path: string } {
    const repo = new CatalogRepo(store);
    const found = repo.resolveCapability(id);
    if (found === null) {
      show(repo, id, "summary");
      throw new OmtError("capability_not_found", `No capability has the id ${id}.`);
    }
    return { repoNodeId: found.repoNodeId, path: found.path };
  }

  const toNote = (row: NoteRow): Note => ({
    id: row.id,
    capabilityId: row.cap_id ?? `${row.repo_node_id}#${row.path}`,
    text: row.text,
    flags: JSON.parse(row.flags) as string[],
    createdAt: row.created_at,
  });

  const toEvent = (row: EventRow): FeedbackEvent => ({
    id: row.id,
    type: row.type,
    capabilityId: row.cap_id ?? `${row.repo_node_id}#${row.path}`,
    project: row.project,
    harness: row.harness,
    reason: row.reason,
    flags: JSON.parse(row.flags) as string[],
    createdAt: row.created_at,
  });

  return {
    addNote(capabilityId, text) {
      const { text: body, flags } = clean(text, "note");
      return withStore((store) => {
        const target = resolve(store, capabilityId);
        const now = clock().toISOString();
        const { lastInsertRowid } = store.db
          .prepare("INSERT INTO notes (repo_node_id, path, text, flags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
          .run(target.repoNodeId, target.path, body, JSON.stringify(flags), now, now);
        const row = store.db.prepare(`SELECT x.*, ${CAP_ID} AS cap_id FROM notes x WHERE x.id = ?`).get(lastInsertRowid) as unknown as NoteRow;
        return toNote(row);
      });
    },

    listNotes(capabilityId) {
      return withStore((store) => {
        const target = capabilityId === undefined ? undefined : resolve(store, capabilityId);
        const rows = store.db
          .prepare(`SELECT x.*, ${CAP_ID} AS cap_id FROM notes x ${target === undefined ? "" : "WHERE x.repo_node_id = ? AND x.path = ?"} ORDER BY x.id`)
          .all(...(target === undefined ? [] : [target.repoNodeId, target.path])) as unknown as NoteRow[];
        return rows.map(toNote);
      });
    },

    recordEvent(input) {
      if (!EVENT_TYPES.includes(input.type)) {
        throw new OmtError("invalid_input", `Unknown event type "${String(input.type)}". Use one of: ${EVENT_TYPES.join(", ")}.`);
      }
      const reason = input.reason === undefined || input.reason.trim() === "" ? null : clean(input.reason, "reason");
      const project = input.project === undefined || input.project.trim() === "" ? null : input.project.trim();
      const harness = input.harness === undefined || input.harness.trim() === "" ? null : input.harness.trim();
      return withStore((store) => {
        const target = resolve(store, input.capabilityId);
        const { lastInsertRowid } = store.db
          .prepare("INSERT INTO events (type, repo_node_id, path, project, harness, reason, flags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .run(input.type, target.repoNodeId, target.path, project, harness, reason?.text ?? null, JSON.stringify(reason?.flags ?? []), clock().toISOString());
        const row = store.db.prepare(`SELECT x.*, ${CAP_ID} AS cap_id FROM events x WHERE x.id = ?`).get(lastInsertRowid) as unknown as EventRow;
        return toEvent(row);
      });
    },

    listEvents(filter = {}) {
      return withStore((store) => {
        const where: string[] = [];
        const args: (string | number)[] = [];
        if (filter.project === null) where.push("x.project IS NULL");
        else if (filter.project !== undefined) (where.push("x.project = ?"), args.push(filter.project));
        if (filter.type !== undefined) (where.push("x.type = ?"), args.push(filter.type));
        if (filter.capabilityId !== undefined) {
          const target = resolve(store, filter.capabilityId);
          where.push("x.repo_node_id = ? AND x.path = ?");
          args.push(target.repoNodeId, target.path);
        }
        const rows = store.db
          .prepare(`SELECT x.*, ${CAP_ID} AS cap_id FROM events x ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY x.id DESC LIMIT ?`)
          .all(...args, filter.limit ?? 100) as unknown as EventRow[];
        return rows.map(toEvent);
      });
    },
  };
}
