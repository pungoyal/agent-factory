// Weekly scorecards: the numbers the Coach reviews and the Chief of Staff reports.
//   node src/scorecard.ts            -> <stateDir>/scorecards/<week>.json and latest.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { loadConfig, loadSecrets } from "./config.ts";
import { gh } from "./github.ts";
import type { RunRecord } from "./log.ts";

const cfg = loadConfig();
const { GITHUB_TOKEN_READONLY = "" } = loadSecrets(cfg, "scorecard", ["GITHUB_TOKEN_READONLY"]);
const api = gh(GITHUB_TOKEN_READONLY);
const since = new Date(Date.now() - 7 * 86_400_000);
const sinceIso = since.toISOString();

const runsFile = join(cfg.stateDir, "runs.jsonl");
const runs: RunRecord[] = existsSync(runsFile)
  ? readFileSync(runsFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as RunRecord).filter((r) => r.ts >= sinceIso)
  : [];

const byRole = (role: string) => runs.filter((r) => r.role === role);
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
const rate = (n: number, d: number): number | null => (d === 0 ? null : Math.round((n / d) * 1000) / 10);

interface ProjectCard {
  merged: number;
  reverted: number;
  autoMerged: number;
  needsHuman: number;
  qaBlocks: number;
  qaOverturned: number;
  escapedDefects: number;
  builderFirstPass: number | null;
  builderAbandon: number | null;
  betsProposed: number;
  betsApproved: number;
  costUsd: number;
}

const projects: Record<string, ProjectCard> = {};
for (const p of cfg.projects) {
  const prs = (await api.pulls(p.repo)).filter((pr) => pr.merged_at && pr.merged_at >= sinceIso);
  const label = async (l: string) => (await api.issues(p.repo, l, "all", sinceIso)).length;
  const tasks = byRole("builder").filter((r) => r.project === p.name);
  const firstPass = (await api.issues(p.repo, "attempt-1", "closed", sinceIso)).filter((i) => !i.labels.some((l) => l.name === "attempt-2")).length;
  projects[p.name] = {
    merged: prs.length,
    reverted: prs.filter((pr) => /^revert/i.test(pr.title)).length,
    autoMerged: prs.filter((pr) => pr.labels.some((l) => l.name === "auto-merged")).length,
    needsHuman: await label("needs-human"),
    qaBlocks: await label("qa-blocked"),
    qaOverturned: await label("qa-overturned"),
    escapedDefects: await label("audit-miss"),
    builderFirstPass: rate(firstPass, prs.length),
    builderAbandon: rate(tasks.filter((t) => t.outcome !== "success").length, tasks.length),
    betsProposed: await label("bet"),
    betsApproved: await label("approved"),
    costUsd: Math.round(sum(runs.filter((r) => r.project === p.name).map((r) => r.costUsd))),
  };
}

const roles: Record<string, { runs: number; failures: number; costUsd: number }> = {};
for (const r of runs) {
  const c = (roles[r.role] ??= { runs: 0, failures: 0, costUsd: 0 });
  c.runs += 1;
  c.failures += r.outcome === "success" ? 0 : 1;
  c.costUsd = Math.round((c.costUsd + r.costUsd) * 100) / 100;
}

const week = since.toISOString().slice(0, 10);
const card = { week, generated: new Date().toISOString(), projects, roles, totalCostUsd: Math.round(sum(runs.map((r) => r.costUsd))) };
const dir = join(cfg.stateDir, "scorecards");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${week}.json`), JSON.stringify(card, null, 2));
writeFileSync(join(dir, "latest.json"), JSON.stringify(card, null, 2));
console.log(JSON.stringify(card, null, 2));
