#!/usr/bin/env bash
# =============================================================================
# 上线脚本（v2 架构）—— 在仓库根目录执行：bash scripts/deploy_v2.sh
#   bash scripts/deploy_v2.sh          # 完整上线（备份 → 迁移 → 发布 → 重启 → 验证）
#   bash scripts/deploy_v2.sh files    # 只发文件（不跑迁移）
#   bash scripts/deploy_v2.sh migrate  # 只跑迁移
#   bash scripts/deploy_v2.sh check    # 只做接口验证
# 前置：本机已能 `ssh -i ~/.ssh/crm_aliyun root@47.94.5.75` 免密登录
# =============================================================================
set -euo pipefail

HOST="root@47.94.5.75"
KEY="$HOME/.ssh/crm_aliyun"
SSH="ssh -i $KEY -o StrictHostKeyChecking=no $HOST"
SCP="scp -i $KEY -o StrictHostKeyChecking=no"
DB="crm"                 # 生产库名
DBUSER="crm"
DBPASS="crm123456"
APP=/var/www/crm          # 线上目录：app/(前端) server/(后端) uploads/
SVC=crm                   # systemd 服务名
STAMP=$(date +%Y%m%d_%H%M)
PKG="/tmp/crm_v2_$STAMP.tgz"

say() { printf '\n\033[1;36m== %s ==\033[0m\n' "$*"; }

do_backup() {
  say "1/5 备份数据库与线上代码"
  $SSH "mkdir -p /var/backups/crm && PGPASSWORD=$DBPASS pg_dump -h 127.0.0.1 -U $DBUSER -d $DB -Fc -f /var/backups/crm/db_$STAMP.dump && ls -lh /var/backups/crm/db_$STAMP.dump"
  $SSH "tar czf /var/backups/crm/code_$STAMP.tgz -C $APP app server 2>/dev/null; ls -lh /var/backups/crm/code_$STAMP.tgz"
  echo "备份位置：/var/backups/crm/db_$STAMP.dump、code_$STAMP.tgz"
}

do_migrate() {
  say "2/5 执行数据库迁移（幂等，可重复跑）"
  $SCP server/migrate_v2_arch.sql $HOST:$PKG.sql
  $SSH "PGPASSWORD=$DBPASS psql -h 127.0.0.1 -U $DBUSER -d $DB -v ON_ERROR_STOP=1 -f $PKG.sql" | tail -30
  # v3：订单收货地址快照（幂等）
  $SCP server/migrate_v3_order_address_snapshot.sql $HOST:$PKG.v3.sql
  $SSH "PGPASSWORD=$DBPASS psql -h 127.0.0.1 -U $DBUSER -d $DB -v ON_ERROR_STOP=1 -f $PKG.v3.sql" | tail -10
  $SSH "PGPASSWORD=$DBPASS psql -h 127.0.0.1 -U $DBUSER -d $DB -tAc \"select count(*) from information_schema.tables where table_schema='public'\""
}

do_files() {
  say "3/5 打包并上传代码"
  # 后端：server 全量（不含 node_modules / .env / 日志）
  tar czf "$PKG" \
    --exclude=node_modules --exclude=.env --exclude='*.log' \
    server index.html css js assets
  $SCP "$PKG" $HOST:$PKG
  $SSH "set -e; cd /tmp && rm -rf crm_v2_stage && mkdir crm_v2_stage && tar xzf $PKG -C crm_v2_stage
        cp -r /tmp/crm_v2_stage/server/. $APP/server/
        # 只替换前端三件套，保留 app/ 下其它可能的静态文件
        rm -rf $APP/app/css $APP/app/js $APP/app/assets $APP/app/index.html
        mkdir -p $APP/app && cp -r /tmp/crm_v2_stage/index.html /tmp/crm_v2_stage/css /tmp/crm_v2_stage/js /tmp/crm_v2_stage/assets $APP/app/
        ls $APP/app"
  rm -f "$PKG"
}

do_restart() {
  say "4/5 重启服务"
  $SSH "systemctl restart $SVC && sleep 2 && systemctl is-active $SVC && tail -5 /var/log/crm.log"
}

do_check() {
  say "5/5 接口验证"
  local base="http://127.0.0.1:3000/api"
  local tk
  tk=$($SSH "curl -s -X POST $base/login -H 'Content-Type: application/json' -d '{\"username\":\"boss\",\"password\":\"123456\"}'" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).token||'')}catch(e){}})")
  if [ -z "${tk:-}" ]; then echo "!! 登录失败，跳过鉴权接口验证"; fi
  for p in /settings /products /orders /customers /pricing/tiers /statements /rebates/policies /aftersales /announcements /notifications /stock/alerts /reports/sales-by-product; do
    code=$($SSH "curl -s -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer $tk' $base$p")
    printf '  %-28s %s\n' "$p" "$code"
  done
  $SSH "curl -s -o /dev/null -w '  前端首页 %{http_code}\n' http://127.0.0.1/app/"
}

case "${1:-all}" in
  files)   do_files; do_restart;;
  migrate) do_migrate;;
  check)   do_check;;
  all)     do_backup; do_migrate; do_files; do_restart; do_check;;
  *) echo "用法: bash scripts/deploy_v2.sh [all|files|migrate|check]"; exit 1;;
esac
say "完成"
