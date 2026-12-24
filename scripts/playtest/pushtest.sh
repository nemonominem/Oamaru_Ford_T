# lays the harness over the tree (one temporary commit), pushes it to start the playtest, then puts the clean tree back
set -e
cd /home/user/oamaru_ford_t
C=$(git rev-parse HEAD); [ -z "$(git status --porcelain)" ]
mkdir -p tools/playtest .github/workflows; cp /tmp/pt/{run,lib,expose}.mjs /tmp/pt/plan.json tools/playtest/; cp /tmp/pt/playtest.yml .github/workflows/
git add -A; git commit -qm "Playtest: temporary harness, not for main"
H=$(git rev-parse HEAD)
git push -q -f origin HEAD:refs/heads/claude/playtest-fixes-yb4u3r
git reset -q --hard $C
sleep 6; gh api "repos/nemonominem/oamaru_ford_t/actions/runs?head_sha=$H" --jq '.workflow_runs[]|"\(.id) \(.name) \(.status)"'
echo clean $C harness $H
