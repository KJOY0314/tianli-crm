#!/usr/bin/env bash
# ============================================================================
# standby-sync.sh —— 主库 → 备用机 的定时热备同步（建议每小时跑一次）
#
# 在主服务器用 root 执行（或交给 cron）：
#   bash scripts/standby-sync.sh --standby-host 备用IP --ssh-key /root/mig_key \
#        --standby-dir /var/www/crm --standby-db crm
#
# 本机自测（不连外部主机，同步到演练实例）：
#   bash scripts/standby-sync.sh --local --standby-dir /tmp/mig-new --standby-db crm_mig_test
#
# 做的事：
#   1 主库 pg_dump（一致快照，不锁业务）
#   2 传到备用机 /root/standby
#   3 备用机 pg_restore --clean 到自己的库（备用不接流量，短暂不一致无害）
#   4 rsync 增量同步 uploads / photo-inbox
#   5 比对客户/产品/订单条数，写日志 /var/log/crm-standby.log
#
# 接管（备用转正）只有两步：域名 A 记录指向备用机；备用机 systemctl start crm
# ============================================================================
set -euo pipefail

STANDBY_HOST=""; SSH_KEY=""; SSH_PASS=""; SSH_PORT=22
STANDBY_DIR=""; STANDBY_DB=""
LOCAL=0
MAIN_ENV="/var/www/crm/server/.env"
KEEP=48          # 备用机保留最近 48 份 dump（约两天）

die() { echo "✗ $*" >&2; exit 1; }
say() { echo "  $*"; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --standby-host) STANDBY_HOST="$2"; shift 2 ;;
    --ssh-key) SSH_KEY="$2"; shift 2 ;;
    --ssh-pass) SSH_PASS="$2"; shift 2 ;;
    --ssh-port) SSH_PORT="$2"; shift 2 ;;
    --standby-dir) STANDBY_DIR="$2"; shift 2 ;;
    --standby-db) STANDBY_DB="$2"; shift 2 ;;
    --standby-user) STANDBY_USER="$2"; shift 2 ;;
    --local) LOCAL=1; shift ;;
    -h|--help) sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "未知参数：$1" ;;
  esac
done

[[ $(id -u) -eq 0 ]] || die "需要 root"
[[ -f "$MAIN_ENV" ]] || die "找不到主库配置 $MAIN_ENV"
[[ -n "$STANDBY_DIR" && -n "$STANDBY_DB" ]] || die "缺少 --standby-dir / --standby-db"
[[ $LOCAL -eq 1 || -n "$STANDBY_HOST" ]] || die "缺少 --standby-host（或用 --local 自测）"

MAIN_DB=$(grep -m1 '^PGDATABASE=' "$MAIN_ENV" | cut -d= -f2-)
MAIN_USER=$(grep -m1 '^PGUSER=' "$MAIN_ENV" | cut -d= -f2-)
MAIN_PW=$(grep -m1 '^PGPASSWORD=' "$MAIN_ENV" | cut -d= -f2-)
STANDBY_USER="${STANDBY_USER:-$MAIN_USER}"   # 可用 --standby-user 或环境变量覆盖
TS=$(date +%Y%m%d_%H%M)
DUMP="/root/standby/crm-$TS.dump"
LOG="/var/log/crm-standby.log"

rrun() {
  if [[ $LOCAL -eq 1 ]]; then bash -c "$1"
  elif [[ -n "$SSH_KEY" ]]; then ssh -i "$SSH_KEY" -p "$SSH_PORT" -o StrictHostKeyChecking=no "root@$STANDBY_HOST" "$1"
  else sshpass -p "$SSH_PASS" ssh -p "$SSH_PORT" -o StrictHostKeyChecking=no -o PreferredAuthentications=password -o PubkeyAuthentication=no "root@$STANDBY_HOST" "$1"
  fi
}
rput() {
  if [[ $LOCAL -eq 1 ]]; then
    [[ "$1" == "$2" ]] || cp "$1" "$2"   # 本机自测时主备同路径，不用复制
  elif [[ -n "$SSH_KEY" ]]; then cat "$1" | ssh -i "$SSH_KEY" -p "$SSH_PORT" -o StrictHostKeyChecking=no "root@$STANDBY_HOST" "cat > '$2'"
  else cat "$1" | sshpass -p "$SSH_PASS" ssh -p "$SSH_PORT" -o StrictHostKeyChecking=no -o PreferredAuthentications=password -o PubkeyAuthentication=no "root@$STANDBY_HOST" "cat > '$2'"
  fi
}

echo "== 1/5 主库快照"
mkdir -p /root/standby
PGPASSWORD="$MAIN_PW" pg_dump -h 127.0.0.1 -U "$MAIN_USER" -d "$MAIN_DB" -Fc -f "$DUMP"
say "$(du -h "$DUMP" | cut -f1)  $DUMP"

echo "== 2/5 传送到备用机"
rrun "mkdir -p /root/standby"
rput "$DUMP" "/root/standby/$(basename "$DUMP")"
say "已送达"

echo "== 3/5 备用机还原（--clean，备用不接流量）"
STANDBY_PW=$(rrun "grep -m1 '^PGPASSWORD=' $STANDBY_DIR/server/.env | cut -d= -f2-")
rrun "PGPASSWORD='$STANDBY_PW' pg_restore -h 127.0.0.1 -U '$STANDBY_USER' -d '$STANDBY_DB' --clean --if-exists --no-owner /root/standby/$(basename "$DUMP") 2>&1 | tail -3 || true"
say "还原完成"

echo "== 4/5 文件增量同步"
for d in uploads photo-inbox; do
  if [[ -d "/var/www/crm/$d" ]]; then
    tar czf - -C /var/www/crm "$d" 2>/dev/null | rrun "tar xzf - -C '$STANDBY_DIR'" || say "$d 同步失败（不影响数据库）"
  fi
done
say "文件同步完成"

echo "== 5/5 条数比对"
Q="select (select count(*) from customers)||'/'||(select count(*) from products)||'/'||(select count(*) from orders)"
M=$(PGPASSWORD="$MAIN_PW" psql -h 127.0.0.1 -U "$MAIN_USER" -d "$MAIN_DB" -tAc "$Q")
S=$(rrun "PGPASSWORD='$STANDBY_PW' psql -h 127.0.0.1 -U '$STANDBY_USER' -d '$STANDBY_DB' -tAc \"$Q\"")
echo "  主 $M   备 $S    （客户/产品/订单）"
if [[ "$M" == "$S" ]]; then
  RES="一致"
else
  RES="不一致"
fi
echo "$(date '+%F %T') $RES 主=$M 备=$S dump=$(basename "$DUMP")" >> "$LOG"

# 备用机只留最近 $KEEP 份
rrun "ls -1t /root/standby/crm-*.dump 2>/dev/null | tail -n +$((KEEP+1)) | xargs -r rm -f"

[[ "$RES" == "一致" ]] && echo "✓ 热备同步完成，备用机可接管" || { echo "✗ 条数不一致，看 $LOG"; exit 1; }
