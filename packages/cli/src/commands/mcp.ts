import type { CliCommand } from "./registry.ts";

export const mcpCommand: CliCommand = {
  register(program, context) {
    program
      .command("mcp")
      .description("Serve find_capabilities and get_capability over MCP (stdio). Meant to be started by an agent harness.")
      .action(async () => {
        // Loaded here so the other commands do not pay the SDK start-up cost.
        const { serveOmtStdio } = await import("@oh-my-tools/mcp");
        // stdout belongs to the protocol (OT-001): nothing else is written to it. The process ends when stdin closes.
        serveOmtStdio({ catalog: context.catalog() });
      });
  },
};
