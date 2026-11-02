#!/usr/bin/env bash
# Clone the task branch, install, run the agent command passed by the dispatcher, then push and hand to QA.
# The agent's token can push branches only (branch protection blocks main).
set -euo pipefail
: "${REPO:?}" "${BRANCH:?}" "${GH_TOKEN:?}"

gh auth setup-git
git clone --depth 50 --branch "$BRANCH" "https://github.com/$REPO" work
cd work
git config user.name "factory-builder"
git config user.email "factory-builder@users.noreply.github.com"

pnpm install --frozen-lockfile --store-dir "$PNPM_STORE_DIR" >/dev/null
[ -f package.json ] && jq -e '.scripts["db:migrate"]' package.json >/dev/null && pnpm -s db:migrate

set +e
"$@" > /tmp/result.json
status=$?
set -e
cat /tmp/result.json

if [ -f .claude/evidence/GATE_FAILED.md ] || grep -rqs '^BLOCKED:' .claude/evidence/*.md; then
  echo "Done-gate failed or builder blocked" >&2
  exit 3
fi
[ $status -ne 0 ] && exit $status

git push origin "HEAD:$BRANCH"
pr=$(gh pr list --repo "$REPO" --head "$BRANCH" --json number -q '.[0].number')
evidence=$(ls -t .claude/evidence/*.md 2>/dev/null | head -1 || true)
if [ -n "$pr" ]; then
  [ -n "$evidence" ] && gh pr comment "$pr" --repo "$REPO" --body-file "$evidence"
  gh pr ready "$pr" --repo "$REPO"
fi
