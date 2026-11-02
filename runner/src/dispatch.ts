// Builder dispatcher. Polls every project for issues labelled `ready` (spec written, QA tests on the branch),
// starts one isolated builder container per task with its own database clone, and moves labels along.
// Run under systemd as a long-lived service.  node src/dispatch.ts
import { spawn, execFileSync } from "node:child_process";
import { loadConfig, loadSecrets, type Project } from "./config.ts";
import { gh, type Issue } from "./github.ts";
import { logRun, notify } from "./log.ts";

const cfg = loadConfig();
const secrets = loadSecrets(cfg, "builder", ["ANTHROPIC_API_KEY", "GITHUB_TOKEN_BUILDER", "GITHUB_TOKEN_ISSUES"]);
const issuesApi = gh(secrets.GITHUB_TOKEN_ISSUES ?? "");
const running = new Map<string, { project: string; started: number }>();
const POLL_MS = 60_000;

const key = (p: Project, n: number): string => `${p.name}#${n}`;
const runningFor = (p: Project): number => [...running.values()].filter((r) => r.project === p.name).length;
const attempts = (i: Issue): number => i.labels.filter((l) => l.name.startsWith("attempt-")).length;

/** Postgres 18 + file_copy_method=clone on XFS/ZFS: a multi-GB template copies in well under a second. */
function cloneDb(p: Project, n: number): string {
  const name = `${p.name}_task_${n}_${Date.now() % 100000}`;
  execFileSync("psql", [cfg.builder.pgAdminUrl, "-c", `CREATE DATABASE "${name}" TEMPLATE "${p.goldenDb}" STRATEGY FILE_COPY`]);
  return name;
}
function dropDb(name: string): void {
  try {
    execFileSync("psql", [cfg.builder.pgAdminUrl, "-c", `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`]);
  } catch {
    /* reaped later */
  }
}

function prompt(p: Project, i: Issue): string {
  return [
    `Implement ${p.repo} issue #${i.number}: ${i.title}`,
    "",
    i.body ?? "",
    "",
    `Your branch task/${i.number} already contains QA's acceptance tests in tests/acceptance/${i.number}/. Make them pass without editing them.`,
    attempts(i) > 0
      ? `This is attempt ${attempts(i) + 1}. First read QA's findings on the PR (\`gh pr view task/${i.number} --comments\`) and fix every P0/P1 with its repro.`
      : "",
    "Finish only when the done-gate lets you. Then push your branch and stop. Never push to main.",
  ].join("\n");
}

async function start(p: Project, i: Issue): Promise<void> {
  const k = key(p, i.number);
  running.set(k, { project: p.name, started: Date.now() });
  await issuesApi.removeLabel(p.repo, i.number, "ready");
  await issuesApi.addLabels(p.repo, i.number, ["building", `attempt-${attempts(i) + 1}`]);

  const db = cloneDb(p, i.number);
  const model = i.labels.some((l) => l.name.startsWith("stop-")) ? "opus" : "sonnet";
  const args = [
    "run", "--rm", "--network", "factory-builders",
    "--cpus", "4", "--memory", "8g", "--pids-limit", "2048",
    "-v", `${cfg.builder.pnpmStore}:/pnpm-store`,
    "-e", `ANTHROPIC_API_KEY=${secrets.ANTHROPIC_API_KEY}`,
    "-e", `GH_TOKEN=${secrets.GITHUB_TOKEN_BUILDER}`,
    "-e", `DATABASE_URL=postgres://builder@host.docker.internal:5432/${db}`,
    "-e", `REPO=${p.repo}`, "-e", `BRANCH=task/${i.number}`,
    "-e", "CLAUDE_CODE_ENABLE_TELEMETRY=1",
    cfg.builder.image,
    "claude", "-p", prompt(p, i),
    "--agent", "factory:builder", "--model", model,
    "--permission-mode", "auto", "--permission-prompts", "none",
    "--max-budget-usd", String(cfg.builder.budgetUsdPerTask),
    "--output-format", "json",
  ];

  const started = Date.now();
  let stdout = "";
  const child = spawn("docker", args, { stdio: ["ignore", "pipe", "inherit"] });
  child.stdout.on("data", (d: Buffer) => (stdout += d.toString()));
  child.on("close", (code) => {
    void finish(p, i, code ?? 1, stdout, started).finally(() => {
      dropDb(db);
      running.delete(k);
    });
  });
}

async function finish(p: Project, i: Issue, code: number, stdout: string, started: number): Promise<void> {
  let cost = 0;
  let turns = 0;
  try {
    const r = JSON.parse(stdout) as { total_cost_usd?: number; num_turns?: number };
    cost = r.total_cost_usd ?? 0;
    turns = r.num_turns ?? 0;
  } catch {
    /* non-JSON output means a crash */
  }
  await issuesApi.removeLabel(p.repo, i.number, "building");
  const ok = code === 0;
  logRun(cfg.stateDir, { ts: new Date().toISOString(), role: "builder", project: p.name, outcome: ok ? "success" : "error", costUsd: cost, turns, durationMs: Date.now() - started, ref: `${p.repo}#${i.number}` });

  if (ok) {
    // The container's entrypoint pushes the branch and marks the draft PR ready; QA takes over from the PR event.
    await issuesApi.addLabels(p.repo, i.number, ["in-review"]);
  } else if (attempts(i) + 1 >= cfg.builder.maxAttempts) {
    await issuesApi.addLabels(p.repo, i.number, ["needs-human"]);
    await notify(cfg.notify.url, `Builder gave up: ${p.name}#${i.number}`, i.title, "high");
  } else {
    await issuesApi.addLabels(p.repo, i.number, ["ready"]); // retry; QA findings are on the PR for the next attempt
  }
}

async function tick(): Promise<void> {
  for (const p of cfg.projects) {
    if (running.size >= cfg.builder.maxConcurrent) return;
    const free = p.maxConcurrentBuilders - runningFor(p);
    if (free <= 0) continue;
    const ready = (await issuesApi.issues(p.repo, "ready")).filter((i) => !i.pull_request && !running.has(key(p, i.number)));
    for (const i of ready.slice(0, free)) await start(p, i);
  }
}

// Requeue issues left in `building` by a crash or reboot.
for (const p of cfg.projects) {
  for (const i of await issuesApi.issues(p.repo, "building")) {
    await issuesApi.removeLabel(p.repo, i.number, "building");
    await issuesApi.addLabels(p.repo, i.number, ["ready"]);
  }
}

for (;;) {
  await tick().catch((e: unknown) => console.error("tick failed", e));
  await new Promise((r) => setTimeout(r, POLL_MS));
}
