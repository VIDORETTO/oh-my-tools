import type { Prompter } from "./prompter.ts";
import type { SearchModelInfo, SearchModelInstaller } from "./commands/init.ts";

export const WORDS_ONLY = "Until then, `omt find` searches by words only.";

export const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

/**
 * Asks for consent to download the search model (OT-012), showing size, origin and license, then
 * downloads it. Declining, or a failed download, leaves search by words (AC-017).
 * `retry` is the command that offers the download again, e.g. "`omt init`".
 */
export async function askAndDownloadModel(
  prompter: Prompter,
  installer: SearchModelInstaller,
  model: SearchModelInfo,
  retry: string,
): Promise<"downloaded" | "declined" | "failed"> {
  const yes = await prompter.confirm({
    message: `Download the search model (${megabytes(model.bytes)}, from ${model.origin}, ${model.license} license)? It lets \`omt find\` match what you mean, even in other words or another language. It is saved on this computer and runs offline. (recommended: yes)`,
    initial: true,
  });
  if (!yes) {
    prompter.note(`No problem: \`omt find\` searches by words only. Run ${retry} again to get the model later.`);
    return "declined";
  }
  try {
    await installer.download();
    prompter.note(`The search model is ready (${model.name}).`);
    return "downloaded";
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    prompter.note(`Could not download the search model: ${reason}. ${WORDS_ONLY} Run ${retry} to try again.`);
    return "failed";
  }
}
