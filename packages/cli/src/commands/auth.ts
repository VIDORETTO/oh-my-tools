import { OmtError } from "@oh-my-tools/core";
import { createGitHubClient, inspectCredential, type GitHubClient } from "@oh-my-tools/source-github/client";
import {
  ghCredentialProvider,
  githubEntries,
  keyringAccount,
  keyringCredentialProvider,
  resolveCredential,
  systemKeyring,
  type KeyringStore,
} from "@oh-my-tools/source-github/credentials";
import type { CliDeps } from "../run.ts";
import type { CliCommand, CommandContext } from "./registry.ts";

export const READ_ONLY_NOTICE = "oh-my-tools only makes read requests to GitHub, whatever the credential allows.";
export const READ_ONLY_TOKEN_HOWTO =
  "create a fine-grained token with read-only access at https://github.com/settings/personal-access-tokens/new and run `omt auth login --with-token < token.txt`";

export const SOURCE_LABELS: Record<string, string> = {
  gh: "GitHub CLI (gh) session",
  keyring: "system credential vault",
};

/** GitHub wiring shared by `auth`, `init` and `sync`: providers in order (gh, then the vault) and a client factory. */
export function github(deps: CliDeps) {
  const keyring = (): Promise<KeyringStore> => (deps.github?.keyring ? Promise.resolve(deps.github.keyring) : systemKeyring());
  const client = (token: string): GitHubClient =>
    createGitHubClient(deps.github?.fetch === undefined ? { token } : { token, fetch: deps.github.fetch });
  const providers = [
    ghCredentialProvider(deps.github?.exec === undefined ? {} : { exec: deps.github.exec }),
    keyringCredentialProvider(keyring),
  ];
  return { keyring, client, providers };
}

async function readStdin(): Promise<string> {
  let text = "";
  for await (const chunk of process.stdin) text += String(chunk);
  return text;
}

async function status(context: CommandContext, json: boolean): Promise<void> {
  const gh = github(context.deps);
  const credential = await resolveCredential(gh.providers);
  if (!credential) {
    throw new OmtError(
      "auth_missing",
      `You are not signed in to GitHub. Run \`gh auth login\` (oh-my-tools reuses that session), or ${READ_ONLY_TOKEN_HOWTO}.`,
      { hint: "gh auth login" },
    );
  }
  const info = await inspectCredential(gh.client(credential.token));
  if (json) {
    const payload = { account: info.login, source: credential.source, readOnly: true, scopes: info.scopes, writeScopes: info.writeScopes };
    context.io.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return;
  }
  const lines = [
    `GitHub account: ${info.login}`,
    `Credential: ${SOURCE_LABELS[credential.source] ?? credential.source}`,
    READ_ONLY_NOTICE,
  ];
  if (info.writeScopes.length > 0) {
    lines.push(
      `Warning: this credential also allows changes (${info.writeScopes.join(", ")}). oh-my-tools never uses them, but you can switch to a read-only token: ${READ_ONLY_TOKEN_HOWTO}.`,
    );
  }
  context.io.stdout.write(`${lines.join("\n")}\n`);
}

async function login(context: CommandContext, withToken: boolean): Promise<void> {
  if (!withToken) {
    context.usageError(`to sign in without the GitHub CLI, ${READ_ONLY_TOKEN_HOWTO}. With the GitHub CLI, just run \`gh auth login\`.`);
    return;
  }
  const token = (await (context.deps.readSecret ?? readStdin)()).trim();
  if (token === "") {
    context.usageError("no token received on standard input (use `omt auth login --with-token < token.txt`)");
    return;
  }
  const gh = github(context.deps);
  const info = await inspectCredential(gh.client(token));
  const keyring = await gh.keyring();
  for (const entry of githubEntries(keyring)) keyring.delete(keyringAccount(entry.login));
  keyring.set(keyringAccount(info.login), token);

  const lines = [`Saved the GitHub token for ${info.login} in the system credential vault.`, READ_ONLY_NOTICE];
  if (info.writeScopes.length > 0) {
    lines.push(`Warning: this token also allows changes (${info.writeScopes.join(", ")}). A read-only token is safer.`);
  }
  context.io.stdout.write(`${lines.join("\n")}\n`);
}

async function logout(context: CommandContext): Promise<void> {
  const keyring = await github(context.deps).keyring();
  const entries = githubEntries(keyring);
  for (const entry of entries) keyring.delete(keyringAccount(entry.login));
  const removed =
    entries.length === 0
      ? "There was no oh-my-tools token in the system credential vault."
      : `Removed the GitHub token for ${entries.map((entry) => entry.login).join(", ")} from the system credential vault.`;
  context.io.stdout.write(`${removed}\nThe GitHub CLI (gh) session, if any, is not changed.\n`);
}

export const authCommand: CliCommand = {
  register(program, context) {
    const auth = program.command("auth").description("GitHub access (read-only)");

    auth
      .command("status")
      .description("Show which GitHub account and credential oh-my-tools uses")
      .option("--json", "print JSON")
      .action(async (options: { json?: boolean }) => {
        const json = options.json === true;
        try {
          await status(context, json);
        } catch (error) {
          context.fail(error, { json });
        }
      });

    auth
      .command("login")
      .description("Store a read-only GitHub token in the system credential vault")
      .option("--with-token", "read the token from standard input")
      .action(async (options: { withToken?: boolean }) => {
        try {
          await login(context, options.withToken === true);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });

    auth
      .command("logout")
      .description("Remove the oh-my-tools GitHub token from the system credential vault")
      .action(async () => {
        try {
          await logout(context);
        } catch (error) {
          context.fail(error, { json: false });
        }
      });
  },
};
