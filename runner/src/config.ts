import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export interface Project {
  name: string;
  repo: string;
  localPath: string;
  goldenDb: string;
  team: "full" | "maintenance";
  maxConcurrentBuilders: number;
  monthlyCapUsd: number;
  roles: string[];
}

export interface FactoryConfig {
  stateDir: string;
  rolesDir: string;
  opsRepo: string;
  notify: { type: "ntfy"; url: string };
  builder: {
    image: string;
    maxConcurrent: number;
    budgetUsdPerTask: number;
    maxAttempts: number;
    pnpmStore: string;
    pgAdminUrl: string;
  };
  projects: Project[];
}

export interface RoleSpec {
  name: string;
  runtime: "scheduled" | "event" | "session";
  scope: "project" | "portfolio";
  model: string;
  budgetUsd: number;
  maxTurns?: number;
  allowedTools: string[];
  mcp: string[];
  secrets: string[];
  output: { type: string; repo?: string; labels?: string[]; notify?: boolean };
}

const here = new URL("..", import.meta.url).pathname;

export function loadConfig(): FactoryConfig {
  const path = process.env.FACTORY_CONFIG ?? join(here, "factory.config.json");
  return JSON.parse(readFileSync(path, "utf8")) as FactoryConfig;
}

export function loadRole(cfg: FactoryConfig, role: string): { spec: RoleSpec; charter: string } {
  const dir = join(cfg.rolesDir, role);
  if (!existsSync(dir)) throw new Error(`Unknown role: ${role}`);
  return {
    spec: JSON.parse(readFileSync(join(dir, "role.json"), "utf8")) as RoleSpec,
    charter: readFileSync(join(dir, "ROLE.md"), "utf8"),
  };
}

/** Per-role secrets live in <stateDir>/secrets/<role>.env (chmod 600). A role never sees another role's keys. */
export function loadSecrets(cfg: FactoryConfig, role: string, names: string[]): Record<string, string> {
  const file = join(cfg.stateDir, "secrets", `${role}.env`);
  const all: Record<string, string> = {};
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m?.[1] && m[2] !== undefined) all[m[1]] = m[2];
    }
  }
  const missing = names.filter((n) => !(n in all));
  if (missing.length > 0) throw new Error(`Role ${role} is missing secrets: ${missing.join(", ")}`);
  return Object.fromEntries(names.map((n) => [n, all[n] ?? ""]));
}

/** Replace ${VAR} placeholders in an MCP server definition with the role's secrets only. */
export function resolveMcp(names: string[], secrets: Record<string, string>): Record<string, unknown> {
  const catalog = JSON.parse(readFileSync(join(here, "mcp.catalog.json"), "utf8")) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const name of names) {
    const def = catalog[name];
    if (!def) throw new Error(`MCP server ${name} not in catalog`);
    const json = JSON.stringify(def).replace(/\$\{([A-Z0-9_]+)\}/g, (_, v: string) => secrets[v] ?? process.env[v] ?? "");
    out[name.replace(/-readonly|-issues|-factory/, "")] = JSON.parse(json) as unknown;
  }
  return out;
}
