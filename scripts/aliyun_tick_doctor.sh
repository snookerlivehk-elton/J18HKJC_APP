#!/usr/bin/env bash
# 阿里雲賽日自動鏈診斷（在 ECS 上執行）
#   bash scripts/aliyun_tick_doctor.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "=== tick 排程 ==="
crontab -l 2>/dev/null | grep -E 'j18-(meeting-tick|mirror-sync)' || echo "WARN: crontab 沒有 tick 排程"
systemctl list-timers j18-meeting-tick.timer --all --no-pager 2>/dev/null || true

echo
echo "=== 最近 tick 執行紀錄 ==="
if [ -f /var/log/j18/meeting-tick.log ]; then
  tail -n 20000 /var/log/j18/meeting-tick.log | grep -E '^\[20' | tail -n 10 || true
else
  echo "WARN: 找不到 /var/log/j18/meeting-tick.log"
fi

echo
echo "=== 環境變數（只顯示是否已設，不印值）==="
for k in DATABASE_URL DATABASE_URL_SYNC JJJC_API_BASE OPENAI_API_KEY OPENAI_BASE_URL OPENAI_MODEL; do
  if [ -n "${!k:-}" ]; then
    echo "  $k=set"
  else
    # 嘗試從 .env 讀
    if [ -f .env ] && grep -qE "^${k}=" .env; then
      echo "  $k=set(.env)"
    else
      echo "  $k=MISSING"
    fi
  fi
done

echo
echo "=== 建議 ==="
echo "1) 沒有排程或仍有重複排程 → bash scripts/install-aliyun-tick.sh"
echo "2) 合併 harden PR 後 → cd 本倉 && git pull && 下一次 timer 會自動帶新 SG/FG auto-fetch"
echo "3) 今日若 Form AI 仍停 → 作戰室勾「只補缺」再「後台啟動 Form AI」一次即可由 tick 續跑"
