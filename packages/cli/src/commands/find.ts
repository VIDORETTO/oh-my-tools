import { formatFindText, resolveProject } from "@oh-my-tools/core";
import type { CliCommand } from "./registry.ts";

interface FindOptions {
  json?: boolean;
  limit?: string;
}

const MIN_LIMIT = 1;
const MAX_LIMIT = 50;

export const findCommand: CliCommand = {
  register(program, context) {
    program
      .command("find")
      .description("Find capabilities you already have for a goal")
      .argument("<goal>", "what you want to do, in plain words")
      .option("--json", "print JSON")
      .option("--limit <n>", `maximum results (${MIN_LIMIT}-${MAX_LIMIT})`)
      .action(async (goal: string, options: FindOptions) => {
        const json = options.json === true;
        if (goal.trim() === "") {
          context.usageError("the goal cannot be empty");
          return;
        }
        let limit: number | undefined;
        if (options.limit !== undefined) {
          limit = Number(options.limit);
          if (!Number.isInteger(limit) || limit < MIN_LIMIT || limit > MAX_LIMIT) {
            context.usageError(`--limit must be an integer from ${MIN_LIMIT} to ${MAX_LIMIT}`);
            return;
          }
        }
        try {
          // Project preferences apply when run inside a git repository (FR-008).
          const project = resolveProject(context.deps.cwd ?? process.cwd());
          const result = await context.catalog().find(limit === undefined ? { goal } : { goal, limit }, { project });
          context.io.stdout.write(json ? `${JSON.stringify(result, null, 2)}\n` : formatFindText(result));
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};
