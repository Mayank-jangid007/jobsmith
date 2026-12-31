#!/usr/bin/env bash
# Jobsmith bridge runner.
# Run this from a plain Terminal (not inside an IDE sandbox terminal):
#   bash bridge/start.sh
# It polls the repo for bridge/TASK.md, runs it through Codex CLI,
# writes the result to bridge/RESULT.md, then commits and pushes for
# review (developer approved auto-push 20 Dec 2026). Never force-push.
set -uo pipefail
cd "$(dirname "$0")/.."

if ! command -v codex >/dev/null 2>&1; then
  echo "codex CLI not found on PATH. Install it, run 'codex --version', then retry."
  exit 1
fi

# Push local commits, showing the REAL git error when it fails.
# The old version ran `git push --quiet 2>/dev/null` and printed a
# generic "check git credentials" for every failure, so a rejected
# non-fast-forward push (remote moved while Codex was working) looked
# like a credentials problem and the result stayed stuck locally.
# Fix: fetch + rebase onto the remote branch first, never swallow
# stderr, and only mention credentials when git actually says so.
push_pending() {
  local branch upstream ahead behind out
  branch="$(git branch --show-current)"
  if [ -z "$branch" ]; then
    echo "Push skipped: detached HEAD, no branch to push. Local commits are preserved."
    git log --oneline -3
    return 1
  fi
  if ! out="$(git fetch origin 2>&1)"; then
    echo "Push failed at git fetch (branch: $branch). Real error:"
    echo "$out"
    case "$out" in
      *"Authentication failed"*|*"Permission denied"*|*"403"*|*"could not read Username"*|*"Invalid username or password"*)
        echo "This one IS credentials: run 'gh auth login' or fix the"
        echo "credential helper, then restart this script - it retries"
        echo "the stuck commit on startup without re-running Codex." ;;
    esac
    return 1
  fi
  upstream="origin/$branch"
  if git rev-parse --verify --quiet "$upstream" >/dev/null; then
    ahead="$(git rev-list --count "$upstream..HEAD")"
    behind="$(git rev-list --count "HEAD..$upstream")"
    if [ "$ahead" = "0" ]; then
      return 0
    fi
    echo "Pushing $ahead local commit(s) on $branch (remote is $behind ahead)."
    if [ "$behind" != "0" ]; then
      # Remote moved while Codex worked: rebase the local result on
      # top instead of pushing blind and getting rejected.
      if ! out="$(git rebase "$upstream" 2>&1)"; then
        echo "Rebase onto $upstream conflicted. Real error:"
        echo "$out"
        git rebase --abort 2>/dev/null || true
        echo "Rebase aborted, local commit preserved. Resolve by hand:"
        echo "  git pull --rebase origin $branch   # fix conflicts, then"
        echo "  git push origin $branch"
        return 1
      fi
      echo "Rebased onto $upstream cleanly."
    fi
  fi
  if out="$(git push -u origin "$branch" 2>&1)"; then
    echo "$out"
    echo "Pushed for review."
    return 0
  fi
  echo "Push failed (branch: $branch). Real error:"
  echo "$out"
  case "$out" in
    *"Authentication failed"*|*"Permission denied"*|*"403"*|*"could not read Username"*|*"Invalid username or password"*)
      echo "This one IS credentials: run 'gh auth login' or fix the"
      echo "credential helper, then restart this script - it retries"
      echo "the stuck commit on startup without re-running Codex." ;;
    *"non-fast-forward"*|*"fetch first"*|*"rejected"*)
      echo "Remote moved again during push. Restart this script; it"
      echo "rebases and retries the stuck commit on startup." ;;
  esac
  return 1
}

echo "Jobsmith bridge running. Watching bridge/TASK.md (Ctrl+C to stop)."
# Remember the last task across restarts. Without this, restarting the
# script would run the same TASK.md through Codex again and waste credits.
last=""
if [ -f bridge/.last_task_hash ]; then
  last="$(cat bridge/.last_task_hash)"
fi
# A previous run may have committed a result but failed to push it
# (that is exactly how Codex got stuck: "Done. Result in
# bridge/RESULT.md. Push failed"). Retry that push once per distinct
# HEAD on startup/loop, without re-running the task.
push_tried_head=""
while true; do
  if [ -z "$(git status --porcelain)" ]; then
    head_now="$(git rev-parse HEAD 2>/dev/null || echo none)"
    if [ "$head_now" != "$push_tried_head" ]; then
      push_tried_head="$head_now"
      push_pending || true
      # push_pending may have rebased; refresh the marker.
      push_tried_head="$(git rev-parse HEAD 2>/dev/null || echo none)"
    fi
    # Only pull on a clean tree: after Codex edits files locally, a pull
    # could clash with uncommitted work. Show pull errors instead of
    # swallowing them, but keep watching either way.
    if ! out="$(git pull --rebase 2>&1)"; then
      echo "git pull --rebase failed, still watching. Real error:"
      echo "$out"
      git rebase --abort 2>/dev/null || true
    fi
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
      if [ -n "$(git status --porcelain)" ]; then
        git add -A
        if out="$(git commit -m "task result: $(head -1 bridge/TASK.md | sed 's/^# //')" 2>&1)"; then
          echo "$out"
          push_tried_head=""
          push_pending || true
          push_tried_head="$(git rev-parse HEAD 2>/dev/null || echo none)"
        else
          echo "Commit failed, changes left in the working tree. Real error:"
          echo "$out"
        fi
      fi
    fi
  fi
  sleep 60
done
