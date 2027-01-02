#!/bin/bash
# 安裝每日資料庫備份與日誌自動清理。預設只預覽；加 --apply 執行。
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
JOURNAL_MAX="${J18_JOURNAL_MAX:-500M}"

echo "1) 每日 03:40 備份資料庫到 /var/backups/j18db，保留 7 份"
echo "2) 排程與備份日誌每日輪替、壓縮，保留 14 天"
echo "3) 系統日誌上限 ${JOURNAL_MAX}、最長 30 天（目前：$(journalctl --disk-usage)）"
echo "4) 每週清除 7 天前的 Docker 建置快取"
if [ "${1:-}" != "--apply" ]; then
  echo "（預覽模式，未作任何修改；加 --apply 執行）"
  exit 0
fi

mkdir -p /var/log/j18
install -m 755 "$HERE/j18-db-backup.sh" /usr/local/sbin/j18-db-backup.sh

CURRENT=$(crontab -l 2>/dev/null || true)
{
  if [ -n "$CURRENT" ]; then printf '%s\n' "$CURRENT" | grep -v '# j18-maintenance$' || true; fi
  echo '40 3 * * * /usr/local/sbin/j18-db-backup.sh >> /var/log/j18/db-backup.log 2>&1 # j18-maintenance'
  echo "20 5 * * 1 $(command -v docker) builder prune -af --filter until=168h > /dev/null 2>&1 # j18-maintenance"
} | crontab -

cat > /etc/logrotate.d/j18-maintenance <<'ROT'
/var/log/j18/*.log {
    daily
    rotate 14
    maxage 14
    maxsize 50M
    compress
    missingok
    notifempty
    copytruncate
}
ROT
logrotate -d /etc/logrotate.d/j18-maintenance > /dev/null 2>&1

mkdir -p /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/90-j18-retention.conf <<CONF
[Journal]
SystemMaxUse=${JOURNAL_MAX}
MaxRetentionSec=30day
CONF
systemctl restart systemd-journald
journalctl --rotate
journalctl --vacuum-size="$JOURNAL_MAX" --vacuum-time=30d 2>&1 | tail -n 1

/usr/local/sbin/j18-db-backup.sh | tee -a /var/log/j18/db-backup.log
