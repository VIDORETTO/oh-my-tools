import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { isOmtError } from "@oh-my-tools/core";
import { adapters, readManifest, type HarnessAdapter, type HarnessContext } from "@oh-my-tools/harness";
import { resolveCredential } from "@oh-my-tools/source-github/credentials";
import { github, SOURCE_LABELS } from "./auth.ts";
import { embeddingsInstaller } from "./init.ts";
import { harnessContext } from "./install.ts";
import type { CliCommand, CommandContext } from "./registry.ts";

/** `omt doctor` (FR-017, AC-024): reads state, reports, never fixes. Exit code 1 when any check is a problem. */

export type CheckStatus = "ok" | "warn" | "problem";

export interface DoctorCheck {
  name: string;
  status: CheckStatus;
  detail: string;
}

export interface DoctorSection {
  /** `catalog`, `auth`, `search_model`, `find`, `mcp_server` or `harness:<id>`. */
  id: string;
  title: string;
  status: CheckStatus | "absent";
  checks: DoctorCheck[];
  /** Harness sections only. */
  found?: boolean;
  installed?: boolean;
}

export interface DoctorReport {
  ok: boolean;
  problems: number;
  warnings: number;
  sections: DoctorSection[];
}

/** The server must answer `initialize` within this time (spec: 10 s). */
export const HANDSHAKE_TIMEOUT_MS = 10_000;

const check = (name: string, status: CheckStatus, detail: string): DoctorCheck => ({ name, status, detail });

function section(id: string, title: string, checks: DoctorCheck[], extra: Partial<DoctorSection> = {}): DoctorSection {
  const status = checks.some((c) => c.status === "problem") ? "problem" : checks.some((c) => c.status === "warn") ? "warn" : "ok";
  return { id, title, status, checks, ...extra };
}

/** Starts the server as a harness would and waits for the answer to `initialize`. */
export function handshake(command: string, args: readonly string[], env: Record<string, string | undefined>, timeoutMs = HANDSHAKE_TIMEOUT_MS): Promise<{ ok: boolean; detail: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let out = "";
    let child: ReturnType<typeof spawn>;
    const done = (ok: boolean, detail: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child?.kill();
      resolve({ ok, detail });
    };
    const timer = setTimeout(() => done(false, `The server did not answer within ${timeoutMs / 1000} s.`), timeoutMs);
    try {
      child = spawn(command, [...args], { env: env as NodeJS.ProcessEnv, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    } catch (error) {
      done(false, `The server could not be started: ${error instanceof Error ? error.message : String(error)}.`);
      return;
    }
    child.on("error", (error) => done(false, `The server could not be started: ${error.message}.`));
    child.on("exit", (code) => done(false, `The server exited (code ${code ?? "none"}) before answering.`));
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      out += chunk;
      for (const line of out.split("\n")) {
        try {
          const message = JSON.parse(line) as { id?: number; result?: { serverInfo?: { name?: string; version?: string } } };
          if (message.id === 1 && message.result !== undefined) {
            const info = message.result.serverInfo;
            done(true, `The server answered the handshake${info?.name === undefined ? "" : ` (${info.name} ${info.version ?? ""})`.replace(/ \)$/, ")")}.`);
          }
        } catch {
          // a partial line; wait for more
        }
      }
    });
    child.stdin?.on("error", () => undefined);
    child.stdin?.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "omt-doctor", version: "0" } } })}\n`);
  });
}

async function catalogSection(context: CommandContext): Promise<DoctorSection> {
  const catalog = context.catalog();
  if (!existsSync(catalog.paths.indexFile)) {
    return section("catalog", "Catalog", [check("catalog", "problem", "There is no catalog yet. Run `omt sync` to build it.")]);
  }
  const status = await catalog.status();
  if (status.lastSync === null) return section("catalog", "Catalog", [check("catalog", "problem", "The catalog exists but no sync has finished. Run `omt sync`.")]);
  const checks = [check("last_sync", "ok", `Last sync: ${status.lastSync}; ${status.counts.active} capabilities.`)];
  if (status.errors.length > 0) checks.push(check("sync_errors", "warn", `The last sync reported ${status.errors.length} error(s); \`omt status\` lists them.`));
  return section("catalog", "Catalog", checks);
}

async function authSection(context: CommandContext): Promise<DoctorSection> {
  try {
    const credential = await resolveCredential(github(context.deps).providers);
    if (!credential) return section("auth", "GitHub", [check("auth", "problem", "You are not signed in to GitHub. Run `gh auth login`, or `omt auth login --with-token`.")]);
    return section("auth", "GitHub", [check("auth", "ok", `Signed in through the ${SOURCE_LABELS[credential.source] ?? credential.source}.`)]);
  } catch (error) {
    return section("auth", "GitHub", [check("auth", "problem", `Could not read the GitHub credential: ${error instanceof Error ? error.message : String(error)}.`)]);
  }
}

async function modelSection(context: CommandContext, dataDir: string): Promise<DoctorSection> {
  const info = await (context.deps.models ?? embeddingsInstaller(dataDir)).info().catch(() => null);
  if (info === null) return section("search_model", "Search model", [check("model", "warn", "The search model package is not installed: `omt find` searches by words only.")]);
  if (!info.installed) return section("search_model", "Search model", [check("model", "warn", `The search model (${info.name}) is not installed: \`omt find\` searches by words only. Run \`omt init\` to download it (recommended).`)]);
  return section("search_model", "Search model", [check("model", "ok", `The search model (${info.name}) is installed.`)]);
}

async function findSection(context: CommandContext): Promise<DoctorSection> {
  const catalog = context.catalog();
  if (!existsSync(catalog.paths.indexFile)) return section("find", "Search", [check("find", "warn", "Skipped: there is no catalog to search.")]);
  const started = performance.now();
  try {
    const result = await catalog.find({ goal: "omt doctor sample search", limit: 3 });
    const ms = Math.round(performance.now() - started);
    return section("find", "Search", [check("find", "ok", `A sample search took ${ms} ms (${result.mode} mode).`)]);
  } catch (error) {
    return section("find", "Search", [check("find", "problem", `A sample search failed: ${isOmtError(error) ? `${error.code}: ${error.message}` : String(error)}`)]);
  }
}

/** The script a harness launches: first argument that is not a Node flag (configs start with `--disable-warning=...`). */
function scriptOf(args: readonly string[]): string | undefined {
  return args.find((arg) => !arg.startsWith("-"));
}

async function serverSection(context: CommandContext, ctx: HarnessContext): Promise<DoctorSection> {
  const script = scriptOf(ctx.mcp.args);
  if (script !== undefined && /\.[cm]?[tj]s$/.test(script) && !existsSync(script)) {
    return section("mcp_server", "MCP server", [check("handshake", "problem", `The server file ${script} does not exist.`)]);
  }
  const env = { ...process.env, ...(context.deps.env ?? {}), OMT_DATA_DIR: ctx.dataDir };
  const result = await handshake(ctx.mcp.command, ctx.mcp.args, env);
  return section("mcp_server", "MCP server", [check("handshake", result.ok ? "ok" : "problem", result.detail)]);
}

async function harnessSection(adapter: HarnessAdapter, ctx: HarnessContext): Promise<DoctorSection> {
  const title = adapter.label;
  const detection = await adapter.detect(ctx).catch((error: unknown) => ({ present: false, detail: error instanceof Error ? error.message : String(error) }));
  const id = `harness:${adapter.id}`;
  if (!detection.present) {
    return { id, title, status: "absent", found: false, installed: false, checks: [check("detect", "ok", `${title} was not found on this computer. ${detection.detail}`.trim())] };
  }
  const entry = readManifest(ctx.fs, ctx.dataDir).entries[adapter.id];
  if (entry === undefined) {
    return section(id, title, [check("install", "warn", `${title} is here but omt is not connected to it. Run \`omt install ${adapter.id}\`.`)], { found: true, installed: false });
  }
  const checks: DoctorCheck[] = [];
  const verified = await adapter.verify(ctx, entry).catch((error: unknown) => ({ ok: false, checks: [{ name: "verify", ok: false, detail: String(error) }] }));
  for (const c of verified.checks) checks.push(check(c.name, c.ok ? "ok" : "problem", c.detail));
  // The entry must launch this omt: the file it points to has to exist (OT-006).
  const script = scriptOf(ctx.mcp.args);
  if (script !== undefined) {
    const exists = ctx.fs.exists(script);
    checks.push(check("server_path", exists ? "ok" : "problem", exists ? `The server file ${script} exists.` : `The server file ${script} does not exist; ${title} cannot start omt. Run \`omt install ${adapter.id}\` again from the right checkout.`));
  }
  return section(id, title, checks, { found: true, installed: true });
}

export async function runDoctor(context: CommandContext): Promise<DoctorReport> {
  const ctx = harnessContext(context);
  const sections: DoctorSection[] = [];
  sections.push(await catalogSection(context));
  sections.push(await authSection(context));
  sections.push(await modelSection(context, ctx.dataDir));
  sections.push(await findSection(context));
  sections.push(await serverSection(context, ctx));
  for (const adapter of adapters) sections.push(await harnessSection(adapter, ctx));
  const all = sections.flatMap((s) => s.checks);
  const problems = all.filter((c) => c.status === "problem").length;
  return { ok: problems === 0, problems, warnings: all.filter((c) => c.status === "warn").length, sections };
}

const MARK: Record<CheckStatus, string> = { ok: "ok     ", warn: "warning", problem: "PROBLEM" };

export function formatDoctor(report: DoctorReport): string {
  const lines: string[] = [];
  for (const s of report.sections) {
    lines.push(s.title);
    for (const c of s.checks) lines.push(`  ${MARK[c.status]}  ${c.detail}`);
  }
  lines.push("");
  lines.push(
    report.ok
      ? `Everything looks fine${report.warnings > 0 ? ` (${report.warnings} warning(s) above)` : ""}.`
      : `${report.problems} problem(s) found. omt doctor only reports; it changes nothing.`,
  );
  return `${lines.join("\n")}\n`;
}

export const doctorCommand: CliCommand = {
  register(program, context) {
    program
      .command("doctor")
      .description("Check the catalog, GitHub sign-in, search model and each coding agent's connection. Changes nothing.")
      .option("--json", "print JSON")
      .action(async (options: { json?: boolean }) => {
        const json = options.json === true;
        try {
          const report = await runDoctor(context);
          context.io.stdout.write(json ? `${JSON.stringify(report, null, 2)}\n` : formatDoctor(report));
          if (!report.ok) context.setExitCode(1);
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};
