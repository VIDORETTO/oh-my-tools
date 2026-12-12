import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { CredentialProvider } from "@oh-my-tools/core";

export type ExecFn = (command: string, args: string[]) => Promise<{ stdout: string }>;

const execFileAsync = promisify(execFile);

const defaultExec: ExecFn = async (command, args) => {
  const { stdout } = await execFileAsync(command, args, { windowsHide: true, timeout: 10_000, encoding: "utf8" });
  return { stdout };
};

/** Reuses the GitHub CLI session with `gh auth token`. The token is never stored. */
export function ghCredentialProvider(options: { exec?: ExecFn } = {}): CredentialProvider {
  const exec = options.exec ?? defaultExec;
  return {
    source: "gh",
    async get() {
      try {
        const { stdout } = await exec("gh", ["auth", "token", "--hostname", "github.com"]);
        const token = stdout.trim();
        return token === "" ? null : { token, source: "gh" };
      } catch {
        return null; // gh missing, not logged in, or failed: try the next provider
      }
    },
  };
}
