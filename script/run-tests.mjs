import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TEST_ROOTS = ["server", "client/src", "shared"];
const IGNORED_DIRS = new Set(["node_modules", "dist", "data"]);

function collectTestFiles(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        collectTestFiles(path.join(dir, entry.name), out);
      }
      continue;
    }
    if (entry.isFile() && entry.name.endsWith(".test.ts")) {
      out.push(path.join(dir, entry.name));
    }
  }
}

function resolveTargetFiles(args) {
  if (args.length > 0) return args;
  const discovered = [];
  for (const root of TEST_ROOTS) {
    collectTestFiles(root, discovered);
  }
  return discovered.sort((a, b) => a.localeCompare(b));
}

const files = resolveTargetFiles(process.argv.slice(2));
if (files.length === 0) {
  console.error("No *.test.ts files found in:", TEST_ROOTS.join(", "));
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  ["--test", "--import", "tsx", ...files],
  { stdio: "inherit" }
);

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
