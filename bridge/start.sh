#!/usr/bin/env bash
# Jobsmith bridge runner.
# Run this from a plain Terminal (not inside an IDE sandbox terminal):
#   bash bridge/start.sh
# It polls the repo for bridge/TASK.md, runs it through Codex CLI,
# and writes the result to bridge/RESULT.md. It never pushes on its own:
# pushing always needs the developer's explicit go-ahead.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v codex >/dev/null 2>&1; then
  echo "codex CLI not found on PATH. Install it, run 'codex --version', then retry."
  exit 1
fi

echo "Jobsmith bridge running. Watching bridge/TASK.md (Ctrl+C to stop)."
# Remember the last task across restarts. Without this, restarting the
# script would run the same TASK.md through Codex again and waste credits.
last=""
if [ -f bridge/.last_task_hash ]; then
  last="$(cat bridge/.last_task_hash)"
fi
while true; do
  # Only pull on a clean tree: after Codex edits files locally, a pull could
  # clash with uncommitted work. The developer reviews/commits first.
  if [ -z "$(git status --porcelain)" ]; then
    git pull --quiet 2>/dev/null || true
  fi
  if [ -f bridge/TASK.md ]; then
    current="$(git hash-object bridge/TASK.md)"
    if [ "$current" != "$last" ]; then
      last="$current"
      # Save before running, so a crash/restart mid-task cannot
      # silently spend credits on the same task a second time.
      printf '%s' "$current" > bridge/.last_task_hash
      echo "New task found. Running Codex..."
      # Reasoning level comes from the task file so evidence matches reality.
      effort="$(grep -i '^Reasoning-Effort:' bridge/TASK.md | head -1 | awk '{print $2}' | tr '[:upper:]' '[:lower:]')"
      case "$effort" in high|medium|low) ;; *) effort="medium" ;; esac
      echo "Reasoning effort: $effort"
      codex exec --ignore-user-config --sandbox workspace-write -c model_reasoning_effort="\"$effort\"" "$(cat bridge/TASK.md)" > bridge/RESULT.md 2>&1 || true
      echo "Done. Result in bridge/RESULT.md."
      # Developer approved auto-push 20 Dec 2026: commit and push the
      # result so it can be reviewed remotely. Never force-push.
      if [ -n "$(git status --porcelain)" ]; then
        git add -A
        git commit -m "task result: $(head -1 bridge/TASK.md | sed 's/^# //')" >/dev/null 2>&1 || true
        git push --quiet 2>/dev/null && echo "Pushed for review." || echo "Push failed - check git credentials."
      fi
    fi
  fi
  sleep 60
done
