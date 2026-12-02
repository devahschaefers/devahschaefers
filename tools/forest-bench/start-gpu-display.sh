#!/usr/bin/env bash
# Bring up a rootless Xorg on the NVIDIA GPU (no monitor, virtual 3840x2160 screen).
# Idempotent: if our server is already up, it just prints the DISPLAY.
# Usage: ./start-gpu-display.sh
#   RIG_DISPLAY=:NN     the display number (default :91)
#   RIG_GPU_BUSID=...   Xorg's BusID, e.g. PCI:38:0:0 (default: the first GPU nvidia-smi lists)
set -euo pipefail
RIG="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DPY="${RIG_DISPLAY:-:91}"; N="${DPY#:}"
RUN="$RIG/run"; mkdir -p "$RUN"
PIDF="$RUN/xorg$N.pid"; LOG="$RUN/Xorg.$N.log"; CONF="$RUN/xorg.conf"

up() { DISPLAY="$DPY" xdpyinfo >/dev/null 2>&1; }

if [[ -f "$PIDF" ]] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then
  if up; then echo "already up: DISPLAY=$DPY pid=$(cat "$PIDF")"; exit 0; fi
  echo "pid $(cat "$PIDF") alive but display not answering; stop it first ($RIG/stop-gpu-display.sh)" >&2; exit 1
fi
if [[ -e "/tmp/.X$N-lock" ]]; then
  echo "/tmp/.X$N-lock exists and is not ours (pid $(tr -d ' ' < /tmp/.X$N-lock)); pick another RIG_DISPLAY" >&2; exit 1
fi

# nvidia-smi gives the bus id in hex (0000:26:00.0); Xorg wants decimal (PCI:38:0:0).
BUSID="${RIG_GPU_BUSID:-}"
if [[ -z "$BUSID" ]]; then
  HEX="$(nvidia-smi --query-gpu=pci.bus_id --format=csv,noheader | head -1)"
  IFS=':.' read -r _ BUS DEV FN <<< "$HEX"
  BUSID="PCI:$((16#$BUS)):$((16#$DEV)):$((16#$FN))"
fi
sed "s/@BUSID@/$BUSID/" "$RIG/xorg/xorg.conf.in" > "$CONF"

# -seat <non-seat0>: keeps Xorg off the VTs (no /dev/tty0 needed, no root).
# The NVIDIA stack needs /dev/nvidia* (usually world rw), not /dev/dri, for GLX/EGL.
cd "$RUN"
setsid /usr/lib/xorg/Xorg "$DPY" \
  -config "$CONF" -logfile "$LOG" \
  -seat seat-rig -novtswitch -sharevts -noreset -nolisten tcp -ac \
  </dev/null >"$RUN/Xorg.$N.stderr" 2>&1 &
echo $! > "$PIDF"
for _ in $(seq 1 50); do up && break; sleep 0.2; done
if ! up; then echo "Xorg failed to come up; see $LOG" >&2; kill "$(cat "$PIDF")" 2>/dev/null || true; rm -f "$PIDF"; exit 1; fi
echo "up: DISPLAY=$DPY pid=$(cat "$PIDF") gpu=$BUSID log=$LOG"
