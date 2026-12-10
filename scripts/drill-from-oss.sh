#!/usr/bin/env bash
# 演练：从 OSS 拉最新数据库备份，恢复到临时库，核对条数，然后删掉临时库。
# 用法：bash drill-from-oss.sh          （自动取 OSS 上最新的 crm_*.sql.gz）
#       bash drill-from-oss.sh <对象名>  （指定某一份）
set -uo pipefail

LOG=/var/backups/crm/drill.log
log() { echo "$(date '+%F %T') [drill] $*" | tee -a "$LOG"; }

[ -f /root/crm_oss.env ] || { log "缺少 /root/crm_oss.env"; exit 1; }
set -a; . /root/crm_oss.env; set +a
O="ossutil64 -e $OSS_ENDPOINT -i $OSS_AK_ID -k $OSS_AK_SECRET"
PREFIX="oss://$OSS_BUCKET/crm/"

WORK=/var/backups/crm/drill
mkdir -p "$WORK"

# 1) 选最新对象
if [ $# -ge 1 ]; then
  OBJ=$1
else
  OBJ=$($O ls "$PREFIX" 2>/dev/null | awk '{print $NF}' | grep -E 'crm_[0-9]{8}_[0-9]{6}\.sql\.gz$' | sort | tail -1)
fi
[ -n "${OBJ:-}" ] || { log "OSS 上没有找到备份对象"; exit 1; }
NAME=$(basename "$OBJ")
log "对象：$NAME"

# 2) 下载
T0=$(date +%s)
$O cp "$OBJ" "$WORK/$NAME" >/dev/null 2>&1 || { log "下载失败"; exit 1; }
gunzip -t "$WORK/$NAME" 2>/dev/null || { log "gzip 校验失败"; exit 1; }
log "下载+校验完成：$(stat -c%s "$WORK/$NAME") 字节"

# 3) 恢复进临时库
DBTEST="crm_drill_$(date +%Y%m%d%H%M%S)"
su postgres -c "createdb $DBTEST" || { log "建临时库失败"; exit 1; }
T1=$(date +%s)
ERRLOG=$(gunzip -c "$WORK/$NAME" | su postgres -c "psql -q -o /dev/null $DBTEST" 2>&1); RC=$?
[ -n "$ERRLOG" ] && log "恢复输出：$(printf '%s' "$ERRLOG" | head -3 | tr '\n' ' ')"
T2=$(date +%s)
log "恢复到临时库耗时 $((T2 - T1)) 秒，psql 退出码 $RC"

# 4) 核对条数（恢复库 vs 现网库）
q() { su postgres -c "psql -tAq -d $1 -c \"select count(*) from $2\"" 2>/dev/null; }
log "表                恢复库      现网   一致"
for t in users customers products orders order_items payments; do
  a=$(q "$DBTEST" "$t"); b=$(q crm "$t")
  [ "$a" = "$b" ] && flag="✓" || flag="✗ 差异"
  log "$(printf '%-16s %8s %8s   %s' "$t" "${a:-?}" "${b:-?}" "$flag")"
done

# 5) 清理临时库
su postgres -c "dropdb $DBTEST" && log "临时库已删除：$DBTEST"
log "演练结束，总耗时 $(( $(date +%s) - T0 )) 秒"
