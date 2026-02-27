import { mkdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const PROJECT_ROOT = dirname(import.meta.dir);
const isCompiledExecutable = !/^bun(?:\.exe)?$/.test(basename(process.execPath));
const dataDir = isCompiledExecutable
  ? join(dirname(process.execPath), "data")
  : join(PROJECT_ROOT, "data");

mkdirSync(dataDir, { recursive: true });

export const config = {
  port: 3000,
  host: "0.0.0.0",
  dataDir,
} as const;
