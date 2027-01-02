#!/bin/bash
# 阿里雲唯一的賽日排程入口（由 cron 每 30 分鐘執行）。
# 安裝：bash scripts/install-aliyun-tick.sh --apply
set -uo pipefail
LOG_DIR="${J18_TICK_LOG_DIR:-/var/log/j18}"
LOG="$LOG_DIR/meeting-tick.log"
mkdir -p "$LOG_DIR"
MODE="${MEETING_TICK_MODE:-all}"
LOOKBACK="${MEETING_TICK_LOOKBACK_DAYS:-3}"
LOOKAHEAD="${MEETING_TICK_LOOKAHEAD_DAYS:-3}"
# 正常一輪最長約 1 小時；超過上限就中止，避免卡住的一輪一直佔著鎖
MAX_SEC="${J18_TICK_TIMEOUT_SEC:-10800}"

exec 9>"${J18_TICK_LOCK:-/run/j18-meeting-tick.lock}"
if ! flock -n 9; then
  echo "[$(date -Iseconds)] skip: previous tick still running" >> "$LOG"
  exit 0
fi

if ! docker ps --format "{{.Names}}" | grep -qx j18-web; then
  echo "[$(date -Iseconds)] j18-web not running" | tee -a "$LOG"
  exit 1
fi

echo "[$(date -Iseconds)] start mode=$MODE lookback=$LOOKBACK" >> "$LOG"
docker exec -w /app -e PYTHONPATH=/app \
  -e MEETING_TICK_AUTO_SECTIONALS_TIMES=true \
  -e MEETING_TICK_SECTIONALS_MIN_AGE_DAYS=5 \
  -e MEETING_TICK_SECTIONALS_MAX_AGE_DAYS=180 \
  -e MEETING_TICK_SECTIONALS_LIMIT=10 \
  j18-web timeout -k 60 "$MAX_SEC" python meeting_tick.py \
    --mode "$MODE" \
    --lookback-days "$LOOKBACK" \
    --lookahead-days "$LOOKAHEAD" \
    --wide-sweep \
    --json >> "$LOG" 2>&1 9>&-
EC=$?
if [ "$EC" -eq 124 ] || [ "$EC" -eq 137 ]; then
  echo "[$(date -Iseconds)] aborted: tick exceeded ${MAX_SEC}s or was killed" >> "$LOG"
fi
echo "[$(date -Iseconds)] python_exit=$EC" >> "$LOG"
exit "$EC"
