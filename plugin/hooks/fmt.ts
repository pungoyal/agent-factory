// PostToolUse: format + autofix the file just edited. Never blocks; the Stop gate enforces.
// Runs with Node >= 22.18 (native type stripping), so keep to erasable TypeScript syntax.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

interface HookInput {
  tool_input?: { file_path?: string };
}

const input = JSON.parse(readFileSync(0, "utf8")) as HookInput;
const file = input.tool_input?.file_path;

if (file && /\.(ts|tsx|js|jsx|mjs|cjs|json|css|md)$/.test(file) && existsSync(file)) {
  const run = (cmd: string, args: string[]): void => {
    try {
      execFileSync(cmd, args, { stdio: "ignore", timeout: 50_000 });
    } catch {
      // Formatting failures surface later in the Stop gate with full messages.
    }
  };
  if (existsSync("biome.json") || existsSync("biome.jsonc")) run("pnpm", ["exec", "biome", "check", "--write", file]);
  else run("pnpm", ["exec", "prettier", "--write", file]);
  if (/\.(ts|tsx|js|jsx)$/.test(file)) run("pnpm", ["exec", "eslint", "--fix", file]);
}
process.exit(0);
