# Agent Factory

An operating model and starter kit for running software projects with a full team of AI agents: product, build, QA, release, growth. One person acts as chairman.

- **Blueprint:** https://pungoyal.github.io/agent-factory/
- **Build guide:** https://pungoyal.github.io/agent-factory/build.html

## What's here

| Path | What it is |
|---|---|
| `plugin/` | Claude Code plugin `factory`. A Stop hook that won't let a session finish without passing checks and evidence; builder and design-reviewer agents; evidence skill. |
| `roles/` | Twelve role charters (`ROLE.md`) with machine-enforced settings (`role.json`): tools, MCP servers, secrets, schedule, scorecard. |
| `runner/` | For the control-plane box: `run-role.ts` (scheduled roles on the Agent SDK), `dispatch.ts` (one container + database clone per task), `scorecard.ts` (weekly numbers for the Coach), builder image, systemd units. |
| `project-template/` | Copy into each monorepo: `PROJECT.md`, `AGENTS.md`, `WORKFLOW.md`, Claude settings with deny rules, risk policy, QA and spec workflows, the deterministic `verdict.ts`. |
| `packages/config/` | Shared eslint, tsconfig, knip, jscpd and dependency-cruiser rules with fix-it messages. |
| `docs/` | The two pages above (GitHub Pages). |

## Install the plugin in a repo

```bash
claude plugin marketplace add pungoyal/agent-factory --scope project
# then inside Claude Code:
/plugin install factory@agent-factory
```

## Pipeline

`opportunity` → `bet` → **`approved` (you)** → `spec` → QA writes failing acceptance tests → `ready` → builder in an isolated container → QA reviews the running app + hidden scenarios → `verdict.ts` → auto-merge, back to the builder, or `needs-human`.

## Status

The done-gate hook and the verdict engine are tested. The runner typechecks. The workflows and dispatcher need a first run against a real repo, and the MCP endpoints in `runner/mcp.catalog.json` should be checked against each vendor's current docs.
