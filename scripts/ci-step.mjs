import { appendFileSync } from "node:fs";
import { spawn } from "node:child_process";

const [, , stepName, ...cmdParts] = process.argv;

if (!stepName || cmdParts.length === 0) {
  console.error('Usage: node scripts/ci-step.mjs "<Step Name>" <command...>');
  process.exit(2);
}

const command = cmdParts.join(" ");
const startTime = Date.now();
const MAX_TAIL_LINES = 60;
const tailLines = [];

function recordLines(chunk) {
  const lines = chunk.toString("utf8").split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    tailLines.push(line);
    if (tailLines.length > MAX_TAIL_LINES) {
      tailLines.shift();
    }
  }
}

function appendSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  try {
    appendFileSync(summaryPath, `${markdown}\n`, "utf8");
  } catch {
    // Best-effort summary write; never mask step exit code.
  }
}

console.log(`=== [CI STEP] ${stepName} ===`);
console.log(`Command: ${command}\n`);

const child = spawn(command, {
  shell: true,
  env: process.env,
  stdio: ["inherit", "pipe", "pipe"],
});

child.stdout.on("data", (chunk) => {
  process.stdout.write(chunk);
  recordLines(chunk);
});

child.stderr.on("data", (chunk) => {
  process.stderr.write(chunk);
  recordLines(chunk);
});

child.on("error", (err) => {
  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  console.error(`\n::error title=${stepName} failed to start::${err.message}`);
  console.error(
    `[PIPELINE STOPPED] Step "${stepName}" failed after ${durationSec}s: ${err.message}`
  );
  appendSummary(
    `### ❌ ${stepName} (failed after ${durationSec}s)\n- Command: \`${command}\`\n- Error: \`${err.message}\`\n`
  );
  process.exit(1);
});

child.on("close", (code, signal) => {
  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  if (code === 0) {
    console.log(`\n[PASS] ${stepName} completed in ${durationSec}s.`);
    appendSummary(
      `- ✅ **${stepName}** passed in ${durationSec}s (\`${command}\`)`
    );
    process.exit(0);
  }

  const exitDesc = signal ? `signal ${signal}` : `exit code ${code ?? 1}`;
  const headline =
    tailLines.find((l) => /error|fail|exception|✖|✘/i.test(l)) ||
    tailLines[tailLines.length - 1] ||
    `Command exited with ${exitDesc}.`;

  console.error("\n============================================================");
  console.error(`❌ PIPELINE STOPPED AT STEP: ${stepName}`);
  console.error(`Command   : ${command}`);
  console.error(`Status    : ${exitDesc}`);
  console.error(`Duration  : ${durationSec}s`);
  console.error("Failure details (trailing log lines):");
  for (const line of tailLines) {
    console.error(`  | ${line}`);
  }
  console.error("============================================================\n");
  console.error(
    `::error title=${stepName} failed (${exitDesc})::${headline}`
  );

  const codeBlock = tailLines.length > 0 ? tailLines.join("\n") : headline;
  appendSummary(
    [
      `### ❌ Pipeline Stopped: ${stepName}`,
      `- **Command:** \`${command}\``,
      `- **Status:** ${exitDesc} (${durationSec}s)`,
      "",
      "<details><summary>Failure Log Details</summary>",
      "",
      "```text",
      codeBlock,
      "```",
      "",
      "</details>",
      "",
    ].join("\n")
  );

  process.exit(typeof code === "number" && code !== 0 ? code : 1);
});
