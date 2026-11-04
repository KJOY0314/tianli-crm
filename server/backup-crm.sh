#!/bin/bash
# 醋业销售 CRM —— 数据库每日自动备份
# 用法：手动执行  bash /root/backup-crm.sh ；已由 cron 每日 03:00 自动运行
D=/var/backups/crm
mkdir -p "$D"
TS=$(date +%Y%m%d_%H%M%S)
export PGPASSWORD=crm123456

if pg_dump -h 127.0.0.1 -U crm -d crm --no-owner --no-privileges -f "$D/crm_$TS.sql" 2>>"$D/backup.log"; then
  gzip -f "$D/crm_$TS.sql"
  echo "$(date '+%F %T') 备份成功 -> $D/crm_$TS.sql.gz" >> "$D/backup.log"
else
  echo "$(date '+%F %T') 备份失败！请检查数据库连接" >> "$D/backup.log"
fi

# 仅保留最近 14 天
find "$D" -name 'crm_*.sql.gz' -mtime +14 -delete
