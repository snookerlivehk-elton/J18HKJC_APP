#!/bin/bash
# 把阿里雲上三個重複的 tick 排程合併成一個 cron（每 30 分鐘）。
# 預設只顯示將執行的步驟；加 --apply 才會修改。須在新版 j18-web 映像上線後執行。
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
TARGET=/usr/local/sbin/j18-meeting-tick.sh
CRON_LINE="*/30 * * * * $TARGET"
STAMP=$(date +%Y%m%d_%H%M%S)

if ! docker exec -w /app j18-web python meeting_tick.py --help 2>/dev/null | grep -q -- --wide-sweep; then
  echo "j18-web 內的 meeting_tick.py 尚未支援 --wide-sweep，請先部署新版。" >&2
  exit 1
fi

CURRENT=$(crontab -l 2>/dev/null || true)
NEW=$(printf '%s\n' "$CURRENT" | grep -vE '^[^#]*(j18-meeting-tick|j18-mirror-sync)\.sh' || true)
NEW=$(printf '%s\n%s\n' "$NEW" "$CRON_LINE" | sed '/./,$!d')

echo "將安裝 $TARGET、停用 j18-meeting-tick.timer，並把 crontab 改為："
printf '%s\n' "$NEW"
if [ "${1:-}" != "--apply" ]; then
  echo "（預覽模式，未作任何修改；加 --apply 執行）"
  exit 0
fi

printf '%s\n' "$CURRENT" > "/var/backups/crontab.j18.$STAMP"
[ -f "$TARGET" ] && cp -p "$TARGET" "/var/backups/j18-meeting-tick.sh.$STAMP"
install -m 755 "$HERE/j18-meeting-tick.sh" "$TARGET"
printf '%s\n' "$NEW" | crontab -
systemctl disable --now j18-meeting-tick.timer || true
echo "完成。還原：crontab /var/backups/crontab.j18.$STAMP && cp /var/backups/j18-meeting-tick.sh.$STAMP $TARGET && systemctl enable --now j18-meeting-tick.timer"
