import { loadGolden, runEval, type EvalMetricName, type EvalResult, type EvalThresholds } from "@oh-my-tools/core";
import { EXIT } from "../run.ts";
import type { CliCommand } from "./registry.ts";

interface EvalOptions {
  golden: string;
  json?: boolean;
  minRecall5?: string;
  minMrr?: string;
  minSilence?: string;
}

const LABELS: Record<EvalMetricName, string> = { recall5: "Recall@5", mrr: "MRR", silence: "Silence precision" };

export const evalCommand: CliCommand = {
  register(program, context) {
    program
      .command("eval")
      .description("Measure search quality against a golden set; exits 1 below a minimum")
      .requiredOption("--golden <file>", "golden set (TOML)")
      .option("--json", "print JSON")
      .option("--min-recall5 <x>", "minimum Recall@5 (0-1)")
      .option("--min-mrr <x>", "minimum MRR (0-1)")
      .option("--min-silence <x>", "minimum silence precision (0-1)")
      .action(async (options: EvalOptions) => {
        const json = options.json === true;
        const thresholds: EvalThresholds = {};
        for (const [flag, name, raw] of [
          ["--min-recall5", "recall5", options.minRecall5],
          ["--min-mrr", "mrr", options.minMrr],
          ["--min-silence", "silence", options.minSilence],
        ] as const) {
          if (raw === undefined) continue;
          const value = Number(raw);
          if (raw.trim() === "" || !Number.isFinite(value) || value < 0 || value > 1) {
            context.usageError(`${flag} must be a number from 0 to 1`);
            return;
          }
          thresholds[name] = value;
        }
        try {
          const result = await runEval(context.catalog(), loadGolden(options.golden), thresholds);
          context.io.stdout.write(json ? `${JSON.stringify(result, null, 2)}\n` : formatText(result));
          if (!result.passed) context.setExitCode(EXIT.failure);
        } catch (error) {
          context.fail(error, { json });
        }
      });
  },
};

const pct = (value: number | null) => (value === null ? "n/a" : value.toFixed(2));

function formatText(result: EvalResult): string {
  const breached = new Map(result.breaches.map((breach) => [breach.metric, breach]));
  const lines = [`Golden set: ${result.counts.total} queries (${result.counts.expected} with an expected result, ${result.counts.none} none)`];
  for (const name of ["recall5", "mrr", "silence"] as const) {
    const breach = breached.get(name);
    const min = result.thresholds[name];
    const note = breach === undefined ? (min === undefined ? "" : `  (min ${min}, ok)`) : `  <-- BELOW MINIMUM ${breach.min}`;
    lines.push(`${LABELS[name].padEnd(18)} ${pct(result[name])}${note}`);
  }
  if (result.failures.length > 0) {
    lines.push("", "Failures:");
    for (const failure of result.failures) {
      const expected = failure.expected.length === 0 ? "nothing (silence)" : failure.expected.join(", ");
      lines.push(`- "${failure.text}" [${failure.lang}]`, `    expected: ${expected}`, `    got:      ${failure.got.length === 0 ? "nothing" : failure.got.join(", ")}`);
    }
  }
  lines.push("", result.passed ? "OK" : "FAILED: below the minimum");
  return `${lines.join("\n")}\n`;
}
