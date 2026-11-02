// Stop hook: the agent may not finish until (1) deterministic checks pass and
// (2) an evidence file exists for the exact current change set.
// Repo-specific commands come from .factory/gate.json; defaults below.
// Node >= 22.18 runs this directly (type stripping). Keep to erasable TS syntax.
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

interface StopInput {
  stop_hook_active?: boolean;
  session_id?: string;
}
interface GateConfig {
  checks: string[];
  uiGlobs: string[];
  maxBlocks: number;
}

const DEFAULTS: GateConfig = {
  checks: [
    "pnpm -s typecheck",
    "pnpm -s lint --max-warnings 0",
    "pnpm -s knip",
    "pnpm -s dup:changed",
    "pnpm -s depcruise",
    "pnpm -s test:affected",
  ],
  uiGlobs: ["apps/web/", "components/", ".tsx", ".css"],
  maxBlocks: 6,
};

const REQUIRED_SECTIONS = ["## Change", "## Verification", "## Simplify", "## Review"];
const OUTPUT_LIMIT = 8_000; // hook output is capped at 10k chars

const input = JSON.parse(readFileSync(0, "utf8")) as StopInput;
const cfg: GateConfig = existsSync(".factory/gate.json")
  ? { ...DEFAULTS, ...(JSON.parse(readFileSync(".factory/gate.json", "utf8")) as Partial<GateConfig>) }
  : DEFAULTS;

const sh = (cmd: string): string => execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });

const allow = (): never => process.exit(0);
const block = (reason: string): never => {
  console.log(JSON.stringify({ decision: "block", reason: reason.slice(-OUTPUT_LIMIT) }));
  process.exit(0); // exit 1 would NOT block; JSON on stdout with exit 0 does.
};

// Fingerprint of the working tree change set, excluding our own evidence folder.
function changeId(): string | null {
  const tracked = sh("git diff HEAD -- . ':(exclude).claude/evidence'");
  const untracked = sh("git ls-files --others --exclude-standard -- . ':(exclude).claude/evidence'")
    .split("\n")
    .filter(Boolean)
    .map((f) => `${f}:${sh(`git hash-object -- "${f}"`).trim()}`)
    .join("\n");
  const ahead = sh("git log --format=%H @{upstream}..HEAD 2>/dev/null || git log -1 --format=%H");
  if (!tracked.trim() && !untracked.trim() && !ahead.trim()) return null;
  return createHash("sha256").update(tracked).update(untracked).update(ahead).digest("hex").slice(0, 16);
}

// Circuit breaker: after maxBlocks, let the session end but record a hard failure
// that the dispatcher treats as "needs human". Claude Code overrides at 8 anyway.
const counterFile = `.claude/evidence/.blocks-${input.session_id ?? "local"}`;
mkdirSync(".claude/evidence", { recursive: true });
const blocks = existsSync(counterFile) ? Number(readFileSync(counterFile, "utf8")) : 0;
const bump = (): void => writeFileSync(counterFile, String(blocks + 1));

if (input.stop_hook_active && blocks >= cfg.maxBlocks) {
  writeFileSync(".claude/evidence/GATE_FAILED.md", `Done-gate still failing after ${blocks} attempts.\n`);
  allow();
}

const id = changeId();
if (!id) allow(); // nothing changed: questions, research, no-op turns

for (const check of cfg.checks) {
  try {
    sh(check);
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string };
    bump();
    block(`Gate failed: \`${check}\`. Fix the cause (never skip, disable or weaken the check), then finish again.\n\n${e.stdout ?? ""}\n${e.stderr ?? ""}`);
  }
}

const changed = sh("git diff --name-only HEAD; git ls-files --others --exclude-standard").split("\n");
const touchesUi = changed.some((f) => cfg.uiGlobs.some((g) => f.includes(g)));
const evidencePath = `.claude/evidence/${id}.md`;

if (!existsSync(evidencePath)) {
  bump();
  block(
    [
      "Checks pass. Before finishing:",
      "1. Run /simplify and apply what it finds.",
      "2. Run /code-review --fix and resolve every P0/P1.",
      "3. Run /verify: start the app and exercise the change end to end.",
      touchesUi ? "4. Use the factory:design-reviewer agent: screenshots at 375/768/1440, axe, console errors. Fix findings." : "",
      `Then write ${evidencePath} with sections ${REQUIRED_SECTIONS.join(", ")}${touchesUi ? ", ## Design" : ""}.`,
      "Paste real command output and screenshot paths. Claims without output are rejected.",
      "Any further edit changes the fingerprint and requires new evidence.",
    ].filter(Boolean).join("\n"),
  );
}

const evidence = readFileSync(evidencePath, "utf8");
const missing = [...REQUIRED_SECTIONS, ...(touchesUi ? ["## Design"] : [])].filter((s) => !evidence.includes(s));
if (missing.length > 0) {
  bump();
  block(`Evidence file ${evidencePath} is missing sections: ${missing.join(", ")}.`);
}
allow();
