import { appendAudit, createFeedback, type Note } from "@oh-my-tools/core";
import type { CliCommand } from "./registry.ts";

interface NoteOptions {
  json?: boolean;
}

/** `omt note <id> "text"` (US-003, FR-010): an intent note that `find` indexes, lexically and by meaning. */
export const noteCommand: CliCommand = {
  register(program, context) {
    program
      .command("note")
      .description("Add a note about what a capability is for, so `find` can match it (resolves old ids like `show`)")
      .argument("<id>", "capability id, e.g. gh:owner/repo#path")
      .argument("<text>", "your note, in plain words")
      .option("--json", "print JSON")
      .action((id: string, text: string, options: NoteOptions) => {
        const json = options.json === true;
        if (id.trim() === "") {
          context.usageError("the id cannot be empty");
          return;
        }
        if (text.trim() === "") {
          context.usageError("the note cannot be empty");
          return;
        }
        try {
          const { dataDir } = context.catalog().paths;
          const note = createFeedback({ dataDir }).addNote(id, text);
          appendAudit(dataDir, { action: "note", summary: `note added to ${note.capabilityId}`, details: { capabilityId: note.capabilityId, flags: note.flags } });
          context.io.stdout.write(json ? `${JSON.stringify(note, null, 2)}\n` : formatText(note));
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};

function formatText(note: Note): string {
  const lines = [`Note saved for ${note.capabilityId}.`];
  if (note.flags.includes("suspicious")) {
    lines.push("It looks like it contains instructions, so it was marked suspicious: it only helps search and never changes behavior.");
  }
  return `${lines.join("\n")}\n`;
}
