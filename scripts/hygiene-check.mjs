import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOTS = ["src", "tests", "e2e", "scripts"];
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".css"]);
const CONFLICT_RE = /^(<{7}|={7}|>{7})(?:\s|$)/m;

function collectFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      collectFiles(full, out);
    } else if (EXTENSIONS.has(path.extname(entry))) {
      out.push(full);
    }
  }
  return out;
}

const failures = [];

for (const root of ROOTS) {
  let files = [];
  try {
    files = collectFiles(root);
  } catch {
    continue;
  }
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    if (CONFLICT_RE.test(content)) {
      failures.push(`Merge conflict marker detected in ${file}`);
    }
  }
}

for (const requiredFile of [
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "tsconfig.test.json",
  "playwright.config.ts",
  "next.config.ts",
  "eslint.config.mjs",
]) {
  try {
    statSync(requiredFile);
  } catch {
    failures.push(`Missing required repository configuration file: ${requiredFile}`);
  }
}

if (failures.length > 0) {
  for (const msg of failures) {
    console.error(`ERROR: ${msg}`);
  }
  process.exit(1);
}

console.log(
  "Hygiene check passed: no merge conflict markers and all core config files present."
);
