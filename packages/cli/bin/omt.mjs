#!/usr/bin/env node
// Launcher for the `omt` bin. In the repo it runs the TypeScript source directly;
// in the published package (no src/) it runs the compiled dist/bin.js.
import { existsSync } from "node:fs";

const source = new URL("../src/bin.ts", import.meta.url);
const compiled = new URL("../dist/bin.js", import.meta.url);
await import(existsSync(source) ? source.href : compiled.href);
