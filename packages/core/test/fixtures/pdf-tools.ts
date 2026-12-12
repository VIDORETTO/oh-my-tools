import { Store } from "../../src/store/store.ts";
import { loadFictionalCatalog } from "./catalog-fictional/load.ts";

export const PDF_TOOLS_ID = "gh:ana/pdf-tools#";
export const PDF_MERGE_ID = "gh:paper/pdf-merge#";

/**
 * The fictional catalog plus `ana/pdf-tools` (owned, topic "pdf"). For "merge pdf" the starred
 * `pdf-merge` ranks first and `pdf-tools` second, close enough for a boost to swap them (AC-006).
 */
export function loadCatalogWithPdfTools(indexFile: string): void {
  loadFictionalCatalog(indexFile);
  const store = Store.open(indexFile, { create: false });
  const now = "2026-12-07T00:00:00.000Z";
  try {
    store.db
      .prepare(
        `INSERT INTO repositories (node_id, source_id, full_name, owner, origin, is_owned, is_starred, is_private, flags, metadata, status, first_seen, last_seen)
         VALUES ('R_pdftools', 'github', 'ana/pdf-tools', 'ana', 'owned', 1, 0, 0, '[]', '{}', 'active', ?, ?)`,
      )
      .run(now, now);
    const card = {
      name: "pdf-tools",
      fullName: "ana/pdf-tools",
      description: "Handy PDF utilities.",
      topics: ["pdf"],
      readme: { title: "pdf-tools", firstParagraph: "Merge PDF files.", sections: [], truncated: false },
    };
    store.db
      .prepare(
        `INSERT INTO capabilities (repo_node_id, path, id, kind, name, origin, tier, flags, card, card_sha, updated_at)
         VALUES ('R_pdftools', '', ?, 'repository', 'pdf-tools', 'owned', 'T1', '[]', ?, 'sha-pdftools', ?)`,
      )
      .run(PDF_TOOLS_ID, JSON.stringify(card), now);
  } finally {
    store.close();
  }
}
