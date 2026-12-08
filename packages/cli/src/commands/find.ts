import type { FindResult } from "@oh-my-tools/core";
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
          const result = await context.catalog().find(limit === undefined ? { goal } : { goal, limit });
          context.io.stdout.write(json ? `${JSON.stringify(result, null, 2)}\n` : formatText(result));
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};

/** Compact text: one block per item with origin, flags and why (MASTER §13.4). */
function formatText(result: FindResult): string {
  if (result.items.length === 0) return "Nothing relevant found.\n";
  return result.items
    .map((item, index) => {
      const tags = [item.origin, ...item.flags].join(", ");
      const summary = item.summary === "" ? "" : `   ${item.summary}\n`;
      return `${index + 1}. ${item.name}  [${tags}]  ${item.id}  (score ${item.score})\n${summary}   why: ${item.why.join("; ")}\n`;
    })
    .join("");
}
