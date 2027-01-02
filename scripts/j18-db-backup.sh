#!/bin/bash
# 每日備份 J18 資料庫，只保留最近 KEEP 份。
# 異地備份（可選）：在 /etc/default/j18-backup 設 J18_BACKUP_REMOTE=<rclone remote:path>
set -euo pipefail
[ -f /etc/default/j18-backup ] && . /etc/default/j18-backup
DIR="${J18_BACKUP_DIR:-/var/backups/j18db}"
KEEP="${J18_BACKUP_KEEP:-7}"
REMOTE="${J18_BACKUP_REMOTE:-}"
REMOTE_DAYS="${J18_BACKUP_REMOTE_DAYS:-30}"
umask 077
mkdir -p "$DIR"
exec 9>"$DIR/.lock"
flock -n 9 || { echo "backup already running"; exit 0; }

log() { echo "[$(date -Iseconds)] $*"; }
free_mb=$(df -Pm "$DIR" | awk 'NR==2{print $4}')
if [ "$free_mb" -lt 1024 ]; then
  log "ERROR: only ${free_mb}MB free, backup skipped"
  exit 1
fi

file="$DIR/j18db-$(date +%Y%m%d-%H%M%S).dump"
trap 'rm -f "$file.part"' EXIT
docker exec j18-postgres pg_dump -U j18 -d j18db -Fc > "$file.part"
docker exec -i j18-postgres pg_restore -l < "$file.part" > /dev/null
mv "$file.part" "$file"
log "saved $file ($(du -h "$file" | cut -f1))"

# 新備份驗證成功後才刪舊檔
find "$DIR" -maxdepth 1 -name 'j18db-*.dump' | sort -r | tail -n +$((KEEP + 1)) | while read -r old; do
  rm -f -- "$old"
  log "removed $old"
done

if [ -n "$REMOTE" ]; then
  rclone copy "$file" "$REMOTE"
  rclone delete --min-age "${REMOTE_DAYS}d" --include 'j18db-*.dump' "$REMOTE"
  log "uploaded to remote"
fi
