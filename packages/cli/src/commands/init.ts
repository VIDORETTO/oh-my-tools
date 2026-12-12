import {
  AVAILABLE_SOURCES,
  DEFAULT_CONFIG,
  loadConfig,
  MODELS_DIR,
  mergeToolkits,
  parseRepoName,
  resolveCatalogPaths,
  saveConfig,
  type ForkPolicy,
  type OmtConfig,
  type SourceKey,
} from "@oh-my-tools/core";
import { join } from "node:path";
import { inspectCredential } from "@oh-my-tools/source-github/client";
import { resolveCredential } from "@oh-my-tools/source-github/credentials";
import { clackPrompter, defaultsPrompter, type PromptOption, type Prompter } from "../prompter.ts";
import { askAndDownloadModel, megabytes, WORDS_ONLY } from "../search-model.ts";
import { github, READ_ONLY_NOTICE, READ_ONLY_TOKEN_HOWTO, SOURCE_LABELS } from "./auth.ts";
import type { CliCommand, CommandContext } from "./registry.ts";
import { sync } from "./sync.ts";

const RECOMMENDED = "recommended";

/** The search model as `omt init` sees it; null when the optional embeddings package is not installed. */
export interface SearchModelInfo {
  name: string;
  origin: string;
  license: string;
  bytes: number;
  installed: boolean;
}

/** Wraps `@oh-my-tools/embeddings` for `omt init`; tests inject a fake so nothing is downloaded. */
export interface SearchModelInstaller {
  info(): Promise<SearchModelInfo | null>;
  download(onProgress?: (received: number, total: number) => void): Promise<void>;
}

const EMBEDDINGS_PACKAGE = "@oh-my-tools/embeddings";

interface EmbeddingsPackage {
  DEFAULT_MODEL: string;
  modelInfo(name: string): { name: string; origin: string; license: string };
  modelBytes(name: string): number;
  isModelInstalled(modelsDir: string, name: string): boolean;
  downloadModel(name: string, options: { modelsDir: string; onProgress?: (received: number, total: number) => void }): Promise<void>;
}

/** The real installer: the optional package, loaded dynamically, with the model in `<data_dir>/models`. */
export function embeddingsInstaller(dataDir: string): SearchModelInstaller {
  const modelsDir = join(dataDir, MODELS_DIR);
  const load = async (): Promise<EmbeddingsPackage | null> => {
    try {
      return (await import(EMBEDDINGS_PACKAGE)) as EmbeddingsPackage;
    } catch {
      return null;
    }
  };
  return {
    async info() {
      const pkg = await load();
      if (pkg === null) return null;
      const info = pkg.modelInfo(pkg.DEFAULT_MODEL);
      return { ...info, bytes: pkg.modelBytes(info.name), installed: pkg.isModelInstalled(modelsDir, info.name) };
    },
    async download(onProgress) {
      const pkg = await load();
      if (pkg === null) throw new Error("the embeddings package is not installed");
      await pkg.downloadModel(pkg.DEFAULT_MODEL, { modelsDir, ...(onProgress === undefined ? {} : { onProgress }) });
    },
  };
}

export const FORK_CHOICES: readonly PromptOption<ForkPolicy>[] = [
  { value: "when_ahead", label: "Only when it has changes of my own", hint: RECOMMENDED },
  { value: "always", label: "Always" },
  { value: "never", label: "Never" },
];

/** Splits "a/b, c/d" into repository names; what is not `owner/repo` is reported, not kept. */
export function parseToolkitList(text: string): { names: string[]; rejected: string[] } {
  const names: string[] = [];
  const rejected: string[] = [];
  for (const part of text.split(/[\s,;]+/)) {
    if (part === "") continue;
    const name = parseRepoName(part);
    if (name === null) rejected.push(part);
    else names.push(name);
  }
  return { names: mergeToolkits([], names), rejected };
}

/** Checks the sign-in; returns whether the first sync can use it. The token itself is never printed. */
async function checkSignIn(context: CommandContext, prompter: Prompter): Promise<boolean> {
  const gh = github(context.deps);
  const credential = await resolveCredential(gh.providers);
  if (!credential) {
    prompter.note(
      `You are not signed in to GitHub yet. Run \`gh auth login\` (oh-my-tools reuses that session), or ${READ_ONLY_TOKEN_HOWTO}. The rest of the setup works without it; run \`omt sync\` once you are signed in.`,
    );
    return false;
  }
  const info = await inspectCredential(gh.client(credential.token));
  prompter.note(`Signed in to GitHub as ${info.login} (${SOURCE_LABELS[credential.source] ?? credential.source}). ${READ_ONLY_NOTICE}`);
  if (info.writeScopes.length === 0) return true;

  prompter.note(
    `Note: this sign-in also allows changes (${info.writeScopes.join(", ")}). oh-my-tools never uses them: it refuses any request that is not a read.`,
  );
  const keep = await prompter.confirm({ message: "Keep using this sign-in? (recommended: yes)", initial: true });
  if (keep) return true;
  prompter.note(
    `To switch to a read-only token, ${READ_ONLY_TOKEN_HOWTO}. While the GitHub CLI is signed in, oh-my-tools uses its session first, so also run \`gh auth logout\`. The first sync is skipped for now.`,
  );
  return false;
}

async function askChoices(prompter: Prompter, base: OmtConfig): Promise<OmtConfig> {
  const sources = await prompter.multiselect<SourceKey>({
    message: "Which of your tools should oh-my-tools keep track of? (both recommended)",
    options: AVAILABLE_SOURCES.map((s) => ({ value: s.key, label: s.label, hint: s.hint })),
    initial: AVAILABLE_SOURCES.filter((s) => base.sources[s.key]).map((s) => s.key),
  });

  const answer = await prompter.text({
    message:
      "Do you keep toolkit repositories, your own collections of skills, prompts or scripts? Type them as owner/repo, separated by commas. Leave it empty if you have none (recommended unless you do).",
    initial: base.toolkits.join(", "),
    placeholder: "owner/repo",
  });
  const toolkits = parseToolkitList(answer);
  if (toolkits.rejected.length > 0) {
    prompter.note(`Skipped ${toolkits.rejected.map((r) => `"${r}"`).join(", ")}: a toolkit is written as owner/repo, for example octo/my-skills.`);
  }

  const countAsOwned = await prompter.select<ForkPolicy>({
    message: "When a repository in your account is a fork of someone else's project, should it count as one of your own tools?",
    options: FORK_CHOICES,
    initial: base.forks.countAsOwned,
  });

  const chosen = new Set(sources);
  return {
    sources: Object.fromEntries(AVAILABLE_SOURCES.map((s) => [s.key, chosen.has(s.key)])) as Record<SourceKey, boolean>,
    toolkits: toolkits.names,
    // Ids of toolkits kept in the list stay pinned; sync resolves the new ones.
    ...(base.toolkitIds === undefined ? {} : { toolkitIds: base.toolkitIds }),
    forks: { countAsOwned },
    // Not asked here: kept as it was (`[index] vectors` in config.toml).
    ...(base.index === undefined ? {} : { index: base.index }),
  };
}

/**
 * Offers the search model (OT-012): asks first, showing size and origin; declining, or a
 * failed download, leaves search by words (AC-017). `--yes` never downloads: that is a
 * third-party download, so it waits for a person to agree.
 */
async function offerSearchModel(prompter: Prompter, installer: SearchModelInstaller, config: OmtConfig, options: { yes: boolean }): Promise<void> {
  if (config.index?.vectors === false) return;
  const model = await installer.info().catch(() => null);
  if (model === null || model.installed) return;
  if (options.yes) {
    prompter.note(`Skipped the search model download (${megabytes(model.bytes)}): it needs your agreement. Run \`omt init\` to get it. ${WORDS_ONLY}`);
    return;
  }
  await askAndDownloadModel(prompter, installer, model, "`omt init`");
}

async function init(context: CommandContext, options: { yes: boolean }): Promise<void> {
  const prompter = context.deps.prompter ?? (options.yes ? defaultsPrompter(context.io.stdout) : clackPrompter());
  const { configFile, dataDir } = resolveCatalogPaths({ env: context.deps.env ?? process.env });
  const current = loadConfig(configFile);

  prompter.note(
    current === null
      ? "Setting up oh-my-tools. Press Enter to keep each recommended answer; you can change everything later with `omt config`."
      : "oh-my-tools is already set up. Your current choices are the defaults; press Enter to keep them.",
  );

  const signedIn = await checkSignIn(context, prompter);
  const config = await askChoices(prompter, current ?? DEFAULT_CONFIG);
  saveConfig(configFile, config);
  prompter.note(`Saved your choices to ${configFile}. Change them any time with \`omt config\`.`);
  if (!config.sources.owned && !config.sources.starred) {
    prompter.note("Every source is turned off, so `omt find` will show nothing. Turn one back on with `omt config sources --enable owned`.");
  }

  await offerSearchModel(prompter, context.deps.models ?? embeddingsInstaller(dataDir), config, options);

  if (signedIn) {
    const now = await prompter.confirm({
      message: "Read your repositories now? This first sync only reads from GitHub and can take a few minutes. (recommended: yes)",
      initial: true,
    });
    if (now) await sync(context, { json: false, full: false });
    else prompter.note("Skipped the first sync. Run `omt sync` when you want.");
  }
  prompter.done('Done. Try `omt find "what you want to do"`.');
}

export const initCommand: CliCommand = {
  register(program, context) {
    program
      .command("init")
      .description("Set up oh-my-tools: GitHub sign-in, sources, toolkits, the search model and the first sync")
      .option("--yes", "accept every recommended answer without asking (for scripts and CI)")
      .action(async (flags: { yes?: boolean }) => {
        try {
          await init(context, { yes: flags.yes === true });
        } catch (error) {
          context.fail(error, { json: false });
        }
      });
  },
};
