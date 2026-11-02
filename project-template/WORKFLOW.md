# Workflow

## Issue states (labels)
`opportunity` (Scout) → `bet` (Strategist) → `approved` (you) → `spec` (Spec Architect) → `ready` (QA wrote acceptance tests on `task/<n>`) → `building` (dispatcher) → `in-review` (QA on the PR) → merged, or `needs-human`.

Side labels: `stop-data`, `stop-trust`, `stop-money` (risk lane), `qa-blocked`, `qa-overturned`, `audit-miss`, `attempt-N`, `auto-merged`.

## Risk lanes
| Lane | Covers | Path |
|---|---|---|
| auto | Everything reversible | Gates → QA PASS → verdict → auto-merge → canary |
| stop-data | Migrations that drop or rewrite data, deletes, backups | Expand/contract; destructive step needs approval |
| stop-trust | auth, permissions, secrets, CI, gates, tests, agent prompts, new dependencies | Needs approval |
| stop-money | payments, pricing, ad spend, public posts | Weekly approval |

Path rules for the verdict engine live in `.factory/policy.json`. Changing them is itself stop-trust.

## Definition of done (every task)
Done-gate green, evidence file present, QA PASS with hidden scenarios green, verdict AUTO_MERGE or human approval.
