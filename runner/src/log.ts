import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export interface RunRecord {
  ts: string;
  role: string;
  project: string;
  outcome: "success" | "error" | "budget" | "max_turns" | "blocked";
  costUsd: number;
  turns: number;
  durationMs: number;
  ref?: string; // issue/PR URL produced
  transcript?: string; // path to saved transcript
}

/** Append-only run log. Scorecards, digests and the Coach all read this. */
export function logRun(stateDir: string, rec: RunRecord): void {
  mkdirSync(stateDir, { recursive: true });
  appendFileSync(join(stateDir, "runs.jsonl"), `${JSON.stringify(rec)}\n`);
}

export async function notify(url: string, title: string, message: string, priority: "default" | "high" = "default"): Promise<void> {
  await fetch(url, { method: "POST", headers: { Title: title, Priority: priority }, body: message }).catch(() => undefined);
}
