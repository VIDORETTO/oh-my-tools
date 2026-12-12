import {
  AVAILABLE_SOURCES,
  DEFAULT_CONFIG,
  FORK_POLICIES,
  loadConfig,
  mergeToolkits,
  parseRepoName,
  resolveCatalogPaths,
  saveConfig,
  type ForkPolicy,
  type OmtConfig,
  type SourceKey,
} from "@oh-my-tools/core";
import { clackPrompter, defaultsPrompter } from "../prompter.ts";
import { askAndDownloadModel, megabytes, WORDS_ONLY } from "../search-model.ts";
import { embeddingsInstaller, FORK_CHOICES } from "./init.ts";
import type { CliCommand, CommandContext } from "./registry.ts";

const SOURCE_KEYS = AVAILABLE_SOURCES.map((s) => s.key) as readonly string[];

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function configFile(context: CommandContext): string {
  return resolveCatalogPaths({ env: context.deps.env ?? process.env }).configFile;
}

function read(context: CommandContext): OmtConfig {
  return loadConfig(configFile(context)) ?? structuredClone(DEFAULT_CONFIG);
}

export function describeConfig(config: OmtConfig, path: string): string {
  const fork = FORK_CHOICES.find((c) => c.value === config.forks.countAsOwned)?.label ?? config.forks.countAsOwned;
  return [
    "Sources:",
    ...AVAILABLE_SOURCES.map((s) => `  ${config.sources[s.key] ? "on " : "off"}  ${s.label} (${s.key})`),
    `Toolkits: ${config.toolkits.length === 0 ? "none" : config.toolkits.join(", ")}`,
    `Forks in your account count as yours: ${fork} (${config.forks.countAsOwned})`,
    `Search by meaning: ${config.index?.vectors === false ? "off" : "on"} (needs the search model; change with \`omt config search\`)`,
    `File: ${path}`,
  ].join("\n");
}

function show(context: CommandContext, json: boolean): void {
  const config = read(context);
  context.io.stdout.write(json ? `${JSON.stringify(config, null, 2)}\n` : `${describeConfig(config, configFile(context))}\n`);
}

function sources(context: CommandContext, options: { enable: string[]; disable: string[] }): void {
  if (options.enable.length + options.disable.length === 0) {
    context.usageError(`say which source to change, e.g. \`omt config sources --disable starred\` (sources: ${SOURCE_KEYS.join(", ")})`);
    return;
  }
  const unknown = [...options.enable, ...options.disable].filter((key) => !SOURCE_KEYS.includes(key));
  if (unknown.length > 0) {
    context.usageError(`unknown source ${unknown.map((k) => `"${k}"`).join(", ")} (sources: ${SOURCE_KEYS.join(", ")})`);
    return;
  }
  const config = read(context);
  for (const key of options.disable) config.sources[key as SourceKey] = false;
  for (const key of options.enable) config.sources[key as SourceKey] = true;
  saveConfig(configFile(context), config);
  const lines = AVAILABLE_SOURCES.map((s) => `${s.label}: ${config.sources[s.key] ? "on" : "off"}`);
  if (options.disable.length > 0) lines.push("Turned-off sources are only hidden from `omt find`; their data stays on this computer.");
  if (options.enable.length > 0) lines.push("Turned-on sources show up in `omt find` right away, from the data already on this computer.");
  context.io.stdout.write(`${lines.join("\n")}\n`);
}

function toolkits(context: CommandContext, options: { add: string[]; remove: string[] }): void {
  if (options.add.length + options.remove.length === 0) {
    context.usageError("say which toolkit to change, e.g. `omt config toolkits --add owner/repo`");
    return;
  }
  const names: string[] = [];
  for (const text of options.add) {
    const name = parseRepoName(text);
    if (name === null) {
      context.usageError(`"${text}" is not a repository name; write it as owner/repo`);
      return;
    }
    names.push(name);
  }
  const config = read(context);
  const removed = new Set(options.remove.map((text) => (parseRepoName(text) ?? text).toLowerCase()));
  config.toolkits = mergeToolkits(
    config.toolkits.filter((name) => !removed.has(name.toLowerCase())),
    names,
  );
  saveConfig(configFile(context), config);
  context.io.stdout.write(
    `Toolkits: ${config.toolkits.length === 0 ? "none" : config.toolkits.join(", ")}\nThe change applies from the next \`omt sync\`.\n`,
  );
}

function forks(context: CommandContext, policy: string): void {
  if (!(FORK_POLICIES as readonly string[]).includes(policy)) {
    context.usageError(`choose one of ${FORK_POLICIES.join(", ")}`);
    return;
  }
  const config = read(context);
  config.forks.countAsOwned = policy as ForkPolicy;
  saveConfig(configFile(context), config);
  context.io.stdout.write(`Forks in your account count as yours: ${policy}. The change applies from the next \`omt sync\`.\n`);
}

async function search(context: CommandContext, flags: { on?: boolean; off?: boolean; download?: boolean; yes?: boolean }): Promise<void> {
  if (flags.on === true && flags.off === true) {
    context.usageError("choose either --on or --off, not both");
    return;
  }
  const { dataDir } = resolveCatalogPaths({ env: context.deps.env ?? process.env });
  const config = read(context);
  const lines: string[] = [];
  if (flags.on === true || flags.off === true) {
    config.index = { vectors: flags.on === true };
    saveConfig(configFile(context), config);
    lines.push(
      flags.on === true
        ? "Search by meaning: on. `omt find` uses it whenever the search model is on this computer; otherwise it searches by words."
        : "Search by meaning: off. `omt find` searches by words only. The model, if downloaded, stays on this computer.",
    );
  }
  const installer = context.deps.models ?? embeddingsInstaller(dataDir);
  const model = await installer.info().catch(() => null);
  if (flags.download !== true) {
    const state = config.index?.vectors === false ? "off" : "on";
    if (lines.length === 0) {
      lines.push(`Search by meaning: ${state}.`);
      lines.push(
        model === null
          ? "The search model is not available in this installation, so `omt find` searches by words only."
          : model.installed
            ? `The search model is on this computer (${model.name}).`
            : `The search model is not downloaded yet (${megabytes(model.bytes)}). Run \`omt config search --download\` to get it. ${WORDS_ONLY}`,
      );
    }
    context.io.stdout.write(`${lines.join("\n")}\n`);
    return;
  }
  const prompter = context.deps.prompter ?? (flags.yes === true ? defaultsPrompter(context.io.stdout) : clackPrompter());
  if (lines.length > 0) prompter.note(lines.join("\n"));
  if (model === null) {
    prompter.note("The search model is not available in this installation, so `omt find` searches by words only.");
    context.setExitCode(1);
    return;
  }
  if (model.installed) {
    prompter.note(`The search model is already on this computer (${model.name}).`);
    return;
  }
  const result = await askAndDownloadModel(prompter, installer, model, "`omt config search --download`");
  if (result === "failed") context.setExitCode(1);
  if (result === "downloaded" && config.index?.vectors === false) {
    prompter.note("Search by meaning is still off. Turn it on with `omt config search --on`.");
  }
}

export const configCommand: CliCommand = {
  register(program, context) {
    const config = program
      .command("config")
      .description("See or change your oh-my-tools choices (every choice can be undone)")
      .option("--json", "print the current choices as JSON")
      .action((flags: { json?: boolean }) => {
        try {
          show(context, flags.json === true);
        } catch (error) {
          context.fail(error, { json: flags.json === true });
        }
      });

    config
      .command("sources")
      .description("Turn sources on or off; off only hides them from `omt find`")
      .option("--enable <source>", "turn a source on (owned, starred)", collect, [])
      .option("--disable <source>", "turn a source off (owned, starred)", collect, [])
      .action((flags: { enable: string[]; disable: string[] }) => {
        try {
          sources(context, flags);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });

    config
      .command("toolkits")
      .description("Add or remove toolkit repositories (owner/repo)")
      .option("--add <repo>", "designate a repository as toolkit", collect, [])
      .option("--remove <repo>", "stop treating a repository as toolkit", collect, [])
      .action((flags: { add: string[]; remove: string[] }) => {
        try {
          toolkits(context, flags);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });

    config
      .command("forks <policy>")
      .description("When a fork in your account counts as yours: when_ahead, always or never")
      .action((policy: string) => {
        try {
          forks(context, policy);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });

    config
      .command("search")
      .description("Turn search by meaning on or off, or download the search model (asks first)")
      .option("--on", "use the search model when it is on this computer")
      .option("--off", "search by words only")
      .option("--download", "download the search model now (shows size and origin, asks first)")
      .option("--yes", "with --download: agree without asking")
      .action(async (flags: { on?: boolean; off?: boolean; download?: boolean; yes?: boolean }) => {
        try {
          await search(context, flags);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });
  },
};
