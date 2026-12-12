import { createHash } from "node:crypto";
import type { SourceRepo } from "../sources/adapter.ts";
import type { CapabilityOrigin } from "../catalog.ts";
import { readmeForCard, type CardReadme } from "./readme.ts";
import { sanitizeInline } from "./sanitize.ts";

/** T1 card: one per repository, from metadata and the README (FR-013). */
export interface T1Card {
  name: string;
  fullName: string;
  url: string;
  description: string | null;
  homepage: string | null;
  topics: string[];
  languages: string[];
  primaryLanguage: string | null;
  license: string | null;
  health: {
    archived: boolean;
    template: boolean;
    fork: boolean;
    stars: number;
    forks: number;
    pushedAt: string | null;
    latestRelease: { tag: string; publishedAt: string | null } | null;
  };
  readme: CardReadme | null;
  provenance: { source: string; tier: "T1"; headOid: string | null; readmeOid: string | null; observedAt: string };
}

export interface BuiltCard {
  /** Public id, `<prefix><owner>/<repo>#` for T1 (`gh:` on GitHub) (empty path). */
  id: string;
  path: string;
  kind: "repository";
  name: string;
  origin: CapabilityOrigin;
  tier: "T1";
  flags: string[];
  card: T1Card;
  /** Hash of the card without `observedAt`: equal when nothing about the repository changed. */
  cardSha: string;
}

/** Id prefix of a source: `gh:` for GitHub (ids of existing catalogs), `<source id>:` for any other (FD-015). */
export function idPrefix(sourceId: string): string {
  return sourceId === "github" ? "gh:" : `${sourceId}:`;
}

export function publicId(sourceId: string, fullName: string, path: string): string {
  return `${idPrefix(sourceId)}${fullName}#${path}`;
}

export function repoFlags(repo: SourceRepo): string[] {
  const flags: string[] = [];
  if (repo.isArchived) flags.push("archived");
  if (repo.isFork) flags.push("fork");
  if (repo.isTemplate) flags.push("template");
  if (repo.isPrivate) flags.push("private");
  return flags;
}

export function buildT1Card(repo: SourceRepo, origin: CapabilityOrigin, sourceId: string, observedAt: string): BuiltCard {
  let readme: CardReadme | null = null;
  // Every third-party text reaches the card through sanitize() (FR-018).
  const contentFlags = new Set<string>();
  if (repo.readme?.text) {
    const extracted = readmeForCard(repo.readme.text);
    for (const flag of extracted.flags) contentFlags.add(flag);
    readme = extracted.readme;
  }
  const inline = (value: string | null): string | null => {
    const result = sanitizeInline(value);
    for (const flag of result.flags) contentFlags.add(flag);
    return result.text;
  };
  const description = inline(repo.description);
  const homepage = inline(repo.homepage);
  const latestRelease = repo.latestRelease;
  const topics = [...new Set(repo.topics.map(inline).filter((topic): topic is string => topic !== null))];
  const card: T1Card = {
    name: repo.name,
    fullName: repo.fullName,
    url: repo.url,
    description,
    homepage,
    topics,
    languages: repo.languages,
    primaryLanguage: repo.primaryLanguage,
    license: inline(repo.license),
    health: {
      archived: repo.isArchived,
      template: repo.isTemplate,
      fork: repo.isFork,
      stars: repo.stars,
      forks: repo.forks,
      pushedAt: repo.pushedAt,
      latestRelease: latestRelease === null ? null : { ...latestRelease, tag: inline(latestRelease.tag) ?? "" },
    },
    readme,
    provenance: { source: sourceId, tier: "T1", headOid: repo.headOid, readmeOid: repo.readme?.oid ?? null, observedAt },
  };
  const { observedAt: _ignored, ...stableProvenance } = card.provenance;
  const cardSha = createHash("sha256").update(JSON.stringify({ ...card, provenance: stableProvenance, origin })).digest("hex");
  return {
    id: publicId(sourceId, repo.fullName, ""),
    path: "",
    kind: "repository",
    name: repo.name,
    origin,
    tier: "T1",
    flags: [...repoFlags(repo), ...contentFlags],
    card,
    cardSha,
  };
}
