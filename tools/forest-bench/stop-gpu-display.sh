#!/usr/bin/env bash
# Stop the rig's Xorg (only the PID we started). Idempotent.
set -uo pipefail
RIG="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DPY="${RIG_DISPLAY:-:91}"; N="${DPY#:}"; PIDF="$RIG/run/xorg$N.pid"
if [[ ! -f "$PIDF" ]]; then echo "not running (no pidfile)"; exit 0; fi
PID="$(cat "$PIDF")"
if kill -0 "$PID" 2>/dev/null && grep -q Xorg "/proc/$PID/cmdline" 2>/dev/null; then
  kill -TERM "$PID"
  for _ in $(seq 1 50); do kill -0 "$PID" 2>/dev/null || break; sleep 0.1; done
  kill -0 "$PID" 2>/dev/null && kill -KILL "$PID"
  echo "stopped pid $PID"
else
  echo "stale pidfile (pid $PID not our Xorg)"
fi
rm -f "$PIDF"
