---
name: evidence
description: How to write the evidence file the done-gate requires before a session can finish. Use whenever the done-gate asks for .claude/evidence/<id>.md.
---

# Evidence file

The done-gate blocks finishing until `.claude/evidence/<id>.md` exists for the exact current change set. `<id>` is printed in the gate's message. Any later edit changes the id, so write evidence last.

## Required sections

```md
## Change
What changed and why, in 3-6 lines. Link the issue.

## Verification
The commands you ran and their real output (trimmed). Include the acceptance tests.
How you exercised the change in the running app (/verify output, curl calls, browser steps).

## Simplify
What /simplify found and what you applied or rejected, with one line of reasoning each.

## Review
/code-review findings by severity and how each was resolved. P0 and P1 must be fixed.

## Design            (only if UI changed)
Output of the factory:design-reviewer agent, with screenshot paths.

## Follow-ups        (optional)
Out-of-scope issues worth a separate task.
```

## Rules
- Paste output. "Tests pass" without output is rejected by QA.
- If something could not be verified, say so plainly under Verification. Never imply it was.
- If you are blocked by a wrong spec or test, start the file with `BLOCKED: <reason>`.
