import { parse as parseToml } from "smol-toml";

/**
 * Install and run commands of a capability, derived only from its manifests
 * (FR-022, AC-033). Nothing is guessed: no manifest, no command. Names come from
 * third-party files and end up in shell commands, so only names that match the
 * ecosystem's own naming rules are used; anything else is dropped.
 */

export interface UsageCommand {
  command: string;
  /** File the command comes from, relative to the capability directory, and its blob SHA. */
  evidence: { file: string; sha: string };
}

export interface CapabilityUsage {
  install: UsageCommand[];
  run: UsageCommand[];
}

const NPM_NAME = /^(@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;
const PYPI_NAME = /^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$/;
const CRATE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const COMMAND_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

type Json = Record<string, unknown>;

function object(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : null;
}

function at(value: unknown, ...keys: string[]): unknown {
  let current = value;
  for (const key of keys) current = object(current)?.[key];
  return current;
}

function name(value: unknown, pattern: RegExp): string | null {
  return typeof value === "string" && pattern.test(value) ? value : null;
}

function commandNames(value: unknown): string[] {
  return Object.keys(object(value) ?? {}).filter((key) => COMMAND_NAME.test(key));
}

/**
 * @param files manifest text keyed by path relative to the capability directory
 * @param shaOf blob SHA of a file, by the same relative path
 */
export function deriveUsage(files: ReadonlyMap<string, string>, shaOf: (file: string) => string | undefined): CapabilityUsage {
  const usage: CapabilityUsage = { install: [], run: [] };
  const read = (file: string): { text: string; evidence: UsageCommand["evidence"] } | null => {
    const lower = file.toLowerCase();
    for (const [path, text] of files) {
      const sha = shaOf(path);
      if (path.toLowerCase() === lower && sha !== undefined) return { text, evidence: { file: path, sha } };
    }
    return null;
  };
  const add = (list: UsageCommand[], command: string, evidence: UsageCommand["evidence"]) => {
    if (!list.some((item) => item.command === command)) list.push({ command, evidence });
  };

  const npm = read("package.json");
  if (npm) {
    let pkg: unknown = null;
    try {
      pkg = JSON.parse(npm.text);
    } catch {
      // An unparsable manifest gives no command.
    }
    const pkgName = name(at(pkg, "name"), NPM_NAME);
    // A private package is not on the registry, so no registry command applies.
    if (pkgName && at(pkg, "private") !== true) {
      const bin = at(pkg, "bin");
      // `"bin": "cli.js"` installs a command named after the package, without its scope.
      const bins = typeof bin === "string" ? [pkgName.slice(pkgName.indexOf("/") + 1)] : commandNames(bin);
      if (bins.length > 0) {
        add(usage.install, `npm i -g ${pkgName}`, npm.evidence);
        for (const command of bins) add(usage.run, command === pkgName ? `npx ${pkgName}` : `npx -p ${pkgName} ${command}`, npm.evidence);
      } else if (at(pkg, "exports") !== undefined || at(pkg, "main") !== undefined) {
        add(usage.install, `npm i ${pkgName}`, npm.evidence);
      }
    }
  }

  const py = read("pyproject.toml");
  if (py) {
    let project: unknown = null;
    try {
      project = parseToml(py.text);
    } catch {
      // An unparsable manifest gives no command.
    }
    const pyName = name(at(project, "project", "name"), PYPI_NAME) ?? name(at(project, "tool", "poetry", "name"), PYPI_NAME);
    const scripts = [...commandNames(at(project, "project", "scripts")), ...commandNames(at(project, "tool", "poetry", "scripts"))];
    if (pyName && scripts.length > 0) {
      add(usage.install, `pipx install ${pyName}`, py.evidence);
      for (const script of scripts) add(usage.run, script, py.evidence);
    } else if (pyName) {
      add(usage.install, `pip install ${pyName}`, py.evidence);
    }
  }

  const cargo = read("Cargo.toml");
  if (cargo) {
    let manifest: unknown = null;
    try {
      manifest = parseToml(cargo.text);
    } catch {
      // An unparsable manifest gives no command.
    }
    const crate = name(at(manifest, "package", "name"), CRATE_NAME);
    const binTable = at(manifest, "bin");
    const bins = Array.isArray(binTable) ? binTable.map((entry) => name(at(entry, "name"), COMMAND_NAME)).filter((bin): bin is string => bin !== null) : [];
    // `src/main.rs` is only listed in the tree, not read: its SHA says it is there.
    if (crate && (bins.length > 0 || shaOf("src/main.rs") !== undefined)) {
      add(usage.install, `cargo install ${crate}`, cargo.evidence);
      for (const bin of bins.length > 0 ? bins : [crate]) add(usage.run, bin, cargo.evidence);
    }
  }

  return usage;
}
