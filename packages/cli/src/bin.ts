#!/usr/bin/env node
import "./silence-sqlite-warning.ts";

// Dynamic on purpose: Node loads a statically imported builtin such as `node:sqlite` while linking, before any module
// body runs, so the warning would already be out. Importing the rest after the filter is installed keeps it quiet (FD-003).
const { run } = await import("./run.ts");

process.exitCode = await run(process.argv.slice(2), process);
