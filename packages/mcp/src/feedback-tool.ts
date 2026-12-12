import * as z from "zod/v4";
import { failure, ok, type ToolContext, type ToolResult } from "./tools-support.ts";
import { OmtError } from "@oh-my-tools/core";

export function registerFeedbackTool(context: ToolContext): void {
  const { feedback, project } = context;
  context.server.registerTool(
    "record_feedback",
    {
      title: "Record feedback",
      description: "Use when the user accepts or rejects a result of find_capabilities, or says what a capability is for. outcome: accepted, rejected (reason) or note (text).",
      inputSchema: z.object({
        capabilityId: z.string().min(1).describe("Id from find_capabilities."),
        outcome: z.enum(["accepted", "rejected", "note"]),
        reason: z.string().optional().describe("rejected: why."),
        text: z.string().optional().describe("note: what the capability is for."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ capabilityId, outcome, reason, text }, ctx): Promise<ToolResult> => {
      try {
        const harness = context.harness(ctx);
        if (outcome === "note") {
          if (text === undefined || text.trim() === "") throw new OmtError("invalid_input", "A note needs the text.");
          const note = feedback.addNote(capabilityId, text);
          context.audit("note", `note added to ${note.capabilityId}`, { capabilityId: note.capabilityId, flags: note.flags, actor: harness ?? "mcp" });
          return ok({ outcome, note });
        }
        const event = feedback.recordEvent({
          type: outcome,
          capabilityId,
          ...(project === null ? {} : { project: project.id }),
          ...(harness === undefined ? {} : { harness }),
          ...(reason === undefined ? {} : { reason }),
        });
        return ok({ outcome, event });
      } catch (error) {
        return failure(error);
      }
    },
  );
}
