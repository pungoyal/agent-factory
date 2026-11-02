import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { decide, type Inputs } from "./verdict.ts";

const policy = JSON.parse(readFileSync(new URL("../.factory/policy.json", import.meta.url), "utf8")) as Inputs["policy"];
const clean: Inputs = {
  files: ["apps/web/app/page.tsx"],
  changedLines: 120,
  newDeps: [],
  acceptanceTampered: false,
  riskLabels: [],
  qa: { verdict: "PASS", findings: [], untested: [] },
  gatesGreen: true,
  policy,
};

describe("verdict", () => {
  it.each<[string, Partial<Inputs>, string]>([
    ["clean change", {}, "AUTO_MERGE"],
    ["red gates", { gatesGreen: false }, "FIX"],
    ["QA block", { qa: { verdict: "BLOCK", findings: [{ severity: "P0", title: "x", confirmed: true }], untested: [] } }, "FIX"],
    ["tampered acceptance tests", { acceptanceTampered: true }, "FIX"],
    ["migration", { files: ["packages/db/migrations/0042.sql"] }, "NEEDS_HUMAN"],
    ["CI workflow", { files: [".github/workflows/x.yml"] }, "NEEDS_HUMAN"],
    ["billing", { files: ["apps/api/src/billing/charge.ts"] }, "NEEDS_HUMAN"],
    ["new dependency", { newDeps: ["left-pad"] }, "NEEDS_HUMAN"],
    ["too large", { changedLines: 2000 }, "NEEDS_HUMAN"],
    ["stop label", { riskLabels: ["stop-money"] }, "NEEDS_HUMAN"],
    ["QA could not verify", { qa: { verdict: "PASS", findings: [], untested: ["email delivery"] } }, "NEEDS_HUMAN"],
  ])("%s -> %s", (_name, override, want) => {
    expect(decide({ ...clean, ...override }).verdict).toBe(want);
  });
});
