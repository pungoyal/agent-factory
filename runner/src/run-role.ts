// Run one scheduled role for one project (or the portfolio), unattended, on API billing.
//   node src/run-role.ts market-scout alpha
//   node src/run-role.ts chief-of-staff portfolio
// Authentication: ANTHROPIC_API_KEY in the runner's environment. Never subscription login here.
import { query } from "@anthropic-ai/claude-agent-sdk";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { loadConfig, loadRole, loadSecrets, resolveMcp, type Project } from "./config.ts";
import { logRun, notify } from "./log.ts";

const [roleName, target] = process.argv.slice(2);
if (!roleName || !target) {
  console.error("usage: run-role <role> <project|portfolio>");
  process.exit(2);
}

const cfg = loadConfig();
const { spec, charter } = loadRole(cfg, roleName);
const project: Project | undefined = cfg.projects.find((p) => p.name === target);
if (spec.scope === "project" && !project) throw new Error(`Unknown project ${target}`);

const secrets = loadSecrets(cfg, roleName, spec.secrets);
const mcpServers = resolveMcp(spec.mcp, secrets);
const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${roleName}-${target}`;
const outDir = join(cfg.stateDir, "out", roleName, target);
mkdirSync(outDir, { recursive: true });

const projectContext = project && existsSync(join(project.localPath, "PROJECT.md"))
  ? readFileSync(join(project.localPath, "PROJECT.md"), "utf8")
  : "";

const system = [
  charter,
  project ? `\n# Project: ${project.name} (${project.repo})\n${projectContext}` : "\n# Scope: whole portfolio",
  `\n# Run\nRun id: ${runId}. Today: ${new Date().toISOString().slice(0, 10)}.`,
  `Write your final output to ${join(outDir, `${runId}.md`)} as well as to its destination. If you cannot complete the job, write BLOCKED: <reason> as the first line.`,
].join("\n");

const started = Date.now();
let outcome: "success" | "error" | "budget" | "max_turns" = "error";
let costUsd = 0;
let turns = 0;
const transcript: unknown[] = [];

try {
  for await (const msg of query({
    prompt: `Do this week's ${roleName} job${project ? ` for ${project.name}` : ""} now, following your charter exactly.`,
    options: {
      model: spec.model,
      systemPrompt: { type: "preset", preset: "claude_code", append: system },
      allowedTools: [...spec.allowedTools, `Write(${outDir}/**)`],
      permissionMode: "dontAsk", // anything not explicitly allowed is refused, never prompted
      mcpServers: mcpServers as never,
      maxTurns: spec.maxTurns ?? 100,
      maxBudgetUsd: spec.budgetUsd,
      cwd: project?.localPath ?? cfg.stateDir,
      env: { ...process.env, ...secrets, CLAUDE_CODE_ENABLE_TELEMETRY: "1" },
    },
  })) {
    transcript.push(msg);
    if (msg.type === "result") {
      costUsd = msg.total_cost_usd;
      turns = msg.num_turns;
      outcome = msg.subtype === "success" ? "success" : msg.subtype === "error_max_turns" ? "max_turns" : msg.subtype.includes("budget") ? "budget" : "error";
    }
  }
} catch (err) {
  console.error(err);
}

const transcriptPath = join(outDir, `${runId}.transcript.json`);
writeFileSync(transcriptPath, JSON.stringify(transcript));
logRun(cfg.stateDir, { ts: new Date().toISOString(), role: roleName, project: target, outcome, costUsd, turns, durationMs: Date.now() - started, transcript: transcriptPath });

if (outcome !== "success") {
  await notify(cfg.notify.url, `Role failed: ${roleName}/${target}`, `${outcome} after ${turns} turns, $${costUsd.toFixed(2)}`, "high");
  process.exit(1);
}
if (spec.output.notify) {
  const outFile = join(outDir, `${runId}.md`);
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8").slice(0, 3500) : "Done.";
  await notify(cfg.notify.url, `${roleName}`, body);
}
