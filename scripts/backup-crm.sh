#!/bin/bash
# 醋业销售 CRM —— 每日数据库 + 上传文件备份
# 手动执行：bash /root/backup-crm.sh
# cron：0 3 * * * /root/backup-crm.sh >> /var/backups/crm/cron.log 2>&1
set -u

D=/var/backups/crm
mkdir -p "$D"
TS=$(date +%Y%m%d_%H%M%S)
export PGPASSWORD=crm123456
LOG="$D/backup.log"

log() { echo "$(date '+%F %T') $*" >> "$LOG"; }

# 1) 数据库：先写临时文件，成功后再改名，避免半截备份
DB="$D/crm_$TS.sql.gz"
if pg_dump -h 127.0.0.1 -U crm -d crm --no-owner --no-privileges 2>>"$LOG" | gzip > "$DB.tmp"; then
  if gzip -t "$DB.tmp" 2>>"$LOG"; then
    mv "$DB.tmp" "$DB"
    sha256sum "$DB" > "$DB.sha256"
    log "数据库备份成功 -> $DB ($(du -h "$DB" | cut -f1))"
  else
    rm -f "$DB.tmp"
    log "数据库备份失败：gzip 校验不通过"
  fi
else
  rm -f "$DB.tmp"
  log "数据库备份失败：pg_dump 出错"
fi

# 2) 上传文件（付款凭证等）
UP="$D/uploads_$TS.tgz"
if [ -d /var/www/crm/uploads ]; then
  if tar -czf "$UP.tmp" -C /var/www/crm uploads 2>>"$LOG"; then
    mv "$UP.tmp" "$UP"
    sha256sum "$UP" > "$UP.sha256"
    log "上传文件备份成功 -> $UP ($(du -h "$UP" | cut -f1))"
  else
    rm -f "$UP.tmp"
    log "上传文件备份失败：tar 出错"
  fi
else
  log "上传文件备份跳过：/var/www/crm/uploads 不存在"
fi

# 3) 仅保留最近 14 天（数据库和上传文件都按天清理）
find "$D" -name 'crm_*.sql.gz' -mtime +14 -delete
find "$D" -name 'crm_*.sql.gz.sha256' -mtime +14 -delete
find "$D" -name 'uploads_*.tgz' -mtime +14 -delete
find "$D" -name 'uploads_*.tgz.sha256' -mtime +14 -delete

# 4) 备份目录自身占用，写进日志便于观察
log "备份目录占用：$(du -sh "$D" | cut -f1)"
