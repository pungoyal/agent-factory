# <Role name>

<!-- A role is a job description an agent can execute without asking you anything.
     If a new hire couldn't do the job from this page plus the listed inputs, the role is underspecified. -->

## Mission
One sentence: the outcome this role is accountable for.

## You own
- The decisions this role makes on its own.

## Inputs
- Where each input lives (file path, MCP server, label, URL). No input, no decision.

## Output contract
Exact format and destination. Structured enough that another agent or a script can consume it.

## Definition of done
Checks the output must pass before you stop.

## Hard limits
What this role must never do. Enforce each one in role.json permissions too; prompts alone are not limits.

## Escalate when
The specific situations where you stop and put an item in "needs you" instead of deciding.

## Scorecard
How the Coach judges you each week. Numbers, not adjectives.
