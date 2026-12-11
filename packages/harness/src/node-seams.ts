import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, rmdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { ExecFn, HarnessFs } from "./types.ts";

/** Real file system. Production code builds this only at the outermost layer. */
export const nodeFs: HarnessFs = {
  readFile(path) {
    try {
      return readFileSync(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT" || (error as NodeJS.ErrnoException).code === "ENOTDIR") return undefined;
      throw error;
    }
  },
  writeFile(path, data) {
    mkdirSync(dirname(path), { recursive: true });
    const temp = `${path}.omt-${process.pid}.tmp`;
    writeFileSync(temp, data);
    renameSync(temp, path);
  },
  removeFile(path) {
    rmSync(path, { force: true });
  },
  removeDirIfEmpty(path) {
    try {
      if (readdirSync(path).length > 0) return false;
      rmdirSync(path);
      return true;
    } catch {
      return false;
    }
  },
  exists: (path) => existsSync(path),
  isDirectory(path) {
    try {
      return statSync(path).isDirectory();
    } catch {
      return false;
    }
  },
  mtimeMs(path) {
    try {
      return statSync(path).mtimeMs;
    } catch {
      return undefined;
    }
  },
};

/** Real process runner (no shell, so `.cmd` shims are not started; adapters fall back to editing files). */
export const nodeExec: ExecFn = (command, args) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { windowsHide: true, timeout: 30_000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error === null) return resolve({ code: 0, stdout, stderr });
      const code = (error as NodeJS.ErrnoException & { code?: unknown }).code;
      if (typeof code === "number") return resolve({ code, stdout, stderr });
      reject(error);
    });
  });
