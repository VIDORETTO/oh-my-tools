import { createCatalog, createPreferenceStore, resolveCatalogPaths, resolveProject, OmtError } from "@oh-my-tools/core";
import { resolveCredential } from "@oh-my-tools/source-github/credentials";
import { createGitHubSource } from "@oh-my-tools/source-github/source";
import { github } from "./auth.ts";
import type { CliCommand } from "./registry.ts";

export const mcpCommand: CliCommand = {
  register(program, context) {
    program
      .command("mcp")
      .description("Serve the oh-my-tools tools over MCP (stdio). Meant to be started by an agent harness.")
      .action(async () => {
        // Loaded here so the other commands do not pay the SDK start-up cost.
        const { createBackgroundSync, createReloadableCatalog, serveOmtStdio } = await import("@oh-my-tools/mcp");
        const { deps } = context;
        const env = deps.env ?? process.env;
        const { dataDir } = resolveCatalogPaths({ env });
        const project = resolveProject(deps.cwd ?? process.cwd());
        // One store for the process: session preferences live in it, and `find` reads the same instance.
        const preferences = createPreferenceStore({ dataDir, project, session: true });
        const factory = deps.createCatalog ?? createCatalog;
        const reloadable = createReloadableCatalog(() => factory({ env, preferences }));
        const sync = createBackgroundSync({
          dataDir,
          run: async () => {
            const gh = github(deps);
            const credential = await resolveCredential(gh.providers);
            if (!credential) throw new OmtError("auth_missing", "You are not signed in to GitHub. Run `gh auth login`.", { hint: "gh auth login" });
            await factory({ env, sources: [createGitHubSource(gh.client(credential.token))] }).sync({});
          },
        });
        // stdout belongs to the protocol (OT-001): nothing else is written to it. The process ends when stdin closes.
        serveOmtStdio({ catalog: reloadable.catalog, preferences, project, sync, onConfigChanged: reloadable.reload });
      });
  },
};
