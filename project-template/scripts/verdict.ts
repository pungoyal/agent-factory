// The merge decision. Deterministic and unit-testable: AI findings are inputs, never the gate.
//   BASE=<sha> HEAD=<sha> RISK_LABELS="stop-data,..." node scripts/verdict.ts
// Writes verdict=AUTO_MERGE|FIX|NEEDS_HUMAN to $GITHUB_OUTPUT and a summary to $GITHUB_STEP_SUMMARY.
import { execSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";

type Verdict = "AUTO_MERGE" | "FIX" | "NEEDS_HUMAN";
interface Finding { severity: "P0" | "P1" | "P2"; title: string; confirmed: boolean }
interface QaVerdict { verdict: "PASS" | "BLOCK"; findings: Finding[]; untested: string[] }
interface Policy { stopData: string[]; stopTrust: string[]; stopMoney: string[]; maxChangedLines: number; allowNewDependencies: boolean }

export interface Inputs {
  files: string[];
  changedLines: number;
  newDeps: string[];
  acceptanceTampered: boolean;
  riskLabels: string[];
  qa: QaVerdict | null;
  gatesGreen: boolean;
  policy: Policy;
}

export function decide(i: Inputs): { verdict: Verdict; reasons: string[] } {
  const reasons: string[] = [];
  const hit = (patterns: string[]): string[] => i.files.filter((f) => patterns.some((p) => new RegExp(p).test(f)));

  if (!i.gatesGreen) reasons.push("FIX: CI gates failed");
  if (i.acceptanceTampered) reasons.push("FIX: acceptance tests changed after QA wrote them");
  if (!i.qa) reasons.push("FIX: no QA verdict");
  else if (i.qa.verdict === "BLOCK") reasons.push(`FIX: QA blocked (${i.qa.findings.filter((f) => f.severity !== "P2").map((f) => f.title).join("; ")})`);
  else if (i.qa.findings.some((f) => f.confirmed && f.severity !== "P2")) reasons.push("FIX: QA passed with confirmed P0/P1 findings");
  if (reasons.length > 0) return { verdict: "FIX", reasons };

  const lanes: [string, string[]][] = [
    ["stop-data", hit(i.policy.stopData)],
    ["stop-trust", hit(i.policy.stopTrust)],
    ["stop-money", hit(i.policy.stopMoney)],
  ];
  for (const [lane, files] of lanes) if (files.length > 0) reasons.push(`NEEDS_HUMAN: ${lane} paths: ${files.slice(0, 5).join(", ")}`);
  for (const l of i.riskLabels) if (l.startsWith("stop-")) reasons.push(`NEEDS_HUMAN: issue labelled ${l}`);
  if (i.newDeps.length > 0 && !i.policy.allowNewDependencies) reasons.push(`NEEDS_HUMAN: new dependencies ${i.newDeps.join(", ")}`);
  if (i.changedLines > i.policy.maxChangedLines) reasons.push(`NEEDS_HUMAN: ${i.changedLines} changed lines > ${i.policy.maxChangedLines}`);
  if (i.qa && i.qa.untested.length > 0) reasons.push(`NEEDS_HUMAN: QA could not verify: ${i.qa.untested.join("; ")}`);
  if (reasons.length > 0) return { verdict: "NEEDS_HUMAN", reasons };

  return { verdict: "AUTO_MERGE", reasons: ["All gates green, QA PASS, auto lane"] };
}

// ---- I/O (kept separate so decide() stays pure and testable) ----
function collect(): Inputs {
  const base = process.env.BASE ?? "origin/main";
  const head = process.env.HEAD_SHA ?? "HEAD";
  const sh = (c: string): string => execSync(c, { encoding: "utf8" }).trim();
  const files = sh(`git diff --name-only ${base}...${head}`).split("\n").filter(Boolean);
  const changedLines = sh(`git diff --numstat ${base}...${head}`)
    .split("\n").filter(Boolean)
    .reduce((n, l) => n + l.split("\t").slice(0, 2).reduce((a, x) => a + (Number(x) || 0), 0), 0);

  const depsAt = (ref: string, file: string): Set<string> => {
    try {
      const pkg = JSON.parse(sh(`git show ${ref}:${file}`)) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      return new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }));
    } catch {
      return new Set();
    }
  };
  const newDeps = files.filter((f) => f.endsWith("package.json")).flatMap((f) => {
    const before = depsAt(base, f);
    return [...depsAt(head, f)].filter((d) => !before.has(d));
  });

  const acceptanceTampered = sh(`git log --format=%an ${base}..${head} -- tests/acceptance`)
    .split("\n").filter(Boolean).some((author) => author !== "factory-qa");

  return {
    files,
    changedLines,
    newDeps,
    acceptanceTampered,
    riskLabels: (process.env.RISK_LABELS ?? "").split(",").filter(Boolean),
    qa: existsSync("qa-verdict.json") ? (JSON.parse(readFileSync("qa-verdict.json", "utf8")) as QaVerdict) : null,
    gatesGreen: process.env.GATES_GREEN === "true",
    policy: JSON.parse(readFileSync(".factory/policy.json", "utf8")) as Policy,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { verdict, reasons } = decide(collect());
  console.log(verdict, reasons);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `verdict=${verdict}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Verdict: ${verdict}\n${reasons.map((r) => `- ${r}`).join("\n")}\n`);
}
