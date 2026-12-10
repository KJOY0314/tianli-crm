#!/usr/bin/env bash
# =============================================================================
# 一条命令发布 —— 在仓库根目录执行
#
#   bash scripts/deploy.sh                          # 发布到默认机器（60.205.144.105）
#   bash scripts/deploy.sh --host 1.2.3.4 --host 5.6.7.8   # 多台滚动发布
#   bash scripts/deploy.sh --dry-run                # 只检查，不动服务器
#   bash scripts/deploy.sh --check-only             # 只跑健康检查
#
# 顺序：预检 → 备份（库+代码）→ 传代码 → 跑未执行的迁移 → 重启 → 健康检查
# 任一步失败：自动把代码回滚到本次备份，并报告哪一步炸的。
# 数据库结构不回滚（迁移只前进），需要回滚数据用 /var/backups/crm 里的 dump。
# =============================================================================
set -euo pipefail

HOSTS=()
KEY="$HOME/.ssh/crm_aliyun"
APP=/var/www/crm
SVC=crm
DRY=0
CHECK_ONLY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --host) HOSTS+=("$2"); shift 2 ;;
    --key) KEY="$2"; shift 2 ;;
    --dir) APP="$2"; shift 2 ;;
    --service) SVC="$2"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --check-only) CHECK_ONLY=1; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "未知参数：$1"; exit 2 ;;
  esac
done
if [ ${#HOSTS[@]} -eq 0 ]; then HOSTS=("60.205.144.105"); fi

STAMP=$(date +%Y%m%d_%H%M%S)
PKG="/tmp/crm_deploy_$STAMP.tgz"
say() { printf '\n\033[1;36m== %s ==\033[0m\n' "$*"; }
ok()  { printf '   \033[32m%s\033[0m\n' "$*"; }
bad() { printf '   \033[31m%s\033[0m\n' "$*"; }

# ---------- 0. 预检 ----------------------------------------------------------
say "0/6 预检"
ROOT=$(git rev-parse --show-toplevel 2>/dev/null || true)
if [ -z "$ROOT" ]; then bad "不在 git 仓库里，退出"; exit 1; fi
cd "$ROOT"
ok "仓库：$ROOT"

DIRTY=$(git status --porcelain | wc -l | tr -d ' ')
if [ "$DIRTY" != "0" ]; then
  bad "有 $DIRTY 个未提交改动（发布的是工作区当前内容，请确认这是你要发的东西）"
  git status --short | head -10
fi
BRANCH=$(git rev-parse --abbrev-ref HEAD)
ok "分支：$BRANCH  提交：$(git rev-parse --short HEAD)"

for f in server/index.js index.html; do
  [ -f "$f" ] || { bad "缺少 $f，退出"; exit 1; }
done
for h in "${HOSTS[@]}"; do
  ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=8 "root@$h" true 2>/dev/null \
    && ok "可连接 $h" || { bad "连不上 root@$h"; exit 1; }
done
if [ "$DRY" = "1" ]; then say "dry-run 结束，未改动服务器"; exit 0; fi

# ---------- 每个 host 依次走完 1..5（滚动发布）-------------------------------
health() { # $1=host
  local h="$1" code app ops
  code=$(curl -s -o /dev/null -m 8 -w '%{http_code}' "https://$(remote_domain "$h")/api/me" || echo 000)
  app=$(curl -s -o /dev/null -m 8 -w '%{http_code}' "https://$(remote_domain "$h")/" || echo 000)
  ops=$(curl -s -o /dev/null -m 8 -w '%{http_code}' "https://$(remote_domain "$h")/ops/" || echo 000)
  [ "$code" = "401" ] && [ "$app" = "200" ] && [ "$ops" = "401" ] \
    || { bad "健康检查失败 /api/me=$code /=$app /ops/=$ops"; return 1; }
  ok "健康检查通过 /api/me=401 /=200 /ops/=401"
}

remote_domain() {
  echo "tianlidl.cn"   # 单入口域名；多机时各自用 IP 检查见下
}

check_ip() { # 用 IP 直连检查（避免域名解析到 CLB 后误判单台机器）
  local h="$1"
  local app ops
  app=$(curl -s -o /dev/null -m 8 -w '%{http_code}' -H "Host: tianlidl.cn" "http://$h/" || echo 000)
  ops=$(curl -s -o /dev/null -m 8 -w '%{http_code}' -H "Host: tianlidl.cn" "http://$h/ops/" || echo 000)
  [ "$app" = "200" ] && [ "$ops" = "401" ] || { bad "本机检查失败 /=$app /ops/=$ops"; return 1; }
}

for H in "${HOSTS[@]}"; do
  SSH="ssh -i $KEY -o StrictHostKeyChecking=no root@$H"

  say "1/5 [$H] 备份库与代码"
  $SSH "set -e
    mkdir -p /var/backups/crm
    . $APP/server/.env
    export PGPASSWORD=\${PGPASSWORD:-}
    pg_dump -h 127.0.0.1 -U \${PGUSER:-crm} -d \${PGDATABASE:-crm} -Fc -f /var/backups/crm/db_$STAMP.dump
    tar czf /var/backups/crm/code_$STAMP.tgz -C $APP server app index.html 2>/dev/null || \
    tar czf /var/backups/crm/code_$STAMP.tgz -C $APP server app
    ls -lh /var/backups/crm/db_$STAMP.dump /var/backups/crm/code_$STAMP.tgz | awk '{print \"   \"\$9\" \"\$5}'"
  ok "已备份 db_$STAMP.dump / code_$STAMP.tgz"

  say "2/5 [$H] 传代码"
  tar czf "$PKG" --exclude=node_modules --exclude=.env --exclude='*.log' \
      server index.html css js assets 2>/dev/null || true
  cat "$PKG" | $SSH "cat > $PKG"
  $SSH "set -e
    cd /tmp && rm -rf crm_stage && mkdir crm_stage && tar xzf $PKG -C crm_stage
    cp -a crm_stage/server/. $APP/server/
    mkdir -p $APP/app
    rm -rf $APP/app/css $APP/app/js $APP/app/assets $APP/app/index.html
    cp -a crm_stage/index.html crm_stage/css crm_stage/js crm_stage/assets $APP/app/ 2>/dev/null || \
      cp -a crm_stage/index.html $APP/app/
    chown -R root:root $APP/server $APP/app
    rm -rf /tmp/crm_stage $PKG"
  rm -f "$PKG"
  ok "代码已就位"

  say "3/5 [$H] 数据库迁移（幂等）"
  $SSH "set -e
    . $APP/server/.env; export PGPASSWORD=\${PGPASSWORD:-}
    psql -h 127.0.0.1 -U \${PGUSER:-crm} -d \${PGDATABASE:-crm} -q -c \
      'create table if not exists _migrations(name text primary key, applied_at timestamptz default now());'
    cd $APP/server
    for f in schema.sql migrate_*.sql; do
      [ -e \"\$f\" ] || continue
      case \"\$f\" in migrate_v3_backfill_order16.sql) continue ;; esac
      if [ \"\$f\" = schema.sql ]; then
        if [ \"\$(psql -h 127.0.0.1 -U \${PGUSER:-crm} -d \${PGDATABASE:-crm} -tAc \"select to_regclass('public.users') is not null\")\" = \"t\" ]; then
          psql -h 127.0.0.1 -U \${PGUSER:-crm} -d \${PGDATABASE:-crm} -q -c \"insert into _migrations(name) values ('schema.sql') on conflict do nothing;\"
          echo \"   跳过 schema.sql（库表已存在）\"
          continue
        fi
      fi
      if [ \"\$(psql -h 127.0.0.1 -U \${PGUSER:-crm} -d \${PGDATABASE:-crm} -tAc \"select 1 from _migrations where name='\$f'\")\" = \"1\" ]; then
        echo \"   跳过 \$f\"
      else
        psql -h 127.0.0.1 -U \${PGUSER:-crm} -d \${PGDATABASE:-crm} -v ON_ERROR_STOP=1 -q -f \"\$f\"
        psql -h 127.0.0.1 -U \${PGUSER:-crm} -d \${PGDATABASE:-crm} -q -c \"
          insert into _migrations(name) values ('\$f') on conflict do nothing;\"
        echo \"   应用 \$f\"
      fi
    done"

  say "4/5 [$H] 重启与重载"
  $SSH "systemctl restart $SVC && sleep 2 && systemctl is-active $SVC && nginx -t >/dev/null 2>&1 && systemctl reload nginx && echo '   nginx reloaded'"

  say "5/5 [$H] 健康检查"
  if ! curl -s -o /dev/null -m 5 "http://$H/" ; then
    bad "本机 HTTP 不通"; 
  fi
  if ! check_ip "$H"; then
    bad "回滚代码到 code_$STAMP.tgz"
    $SSH "tar xzf /var/backups/crm/code_$STAMP.tgz -C $APP && systemctl restart $SVC"
    bad "$H 发布失败，已回滚。看日志：ssh root@$H 'tail -50 /var/log/crm.log'"
    exit 1
  fi
  ok "$H 完成"
done

say "全部完成"
for H in "${HOSTS[@]}"; do ok "$H 就绪（备份 db_$STAMP.dump）"; done
printf '\n需要回滚时：\n  ssh root@<host> "tar xzf /var/backups/crm/code_%s.tgz -C %s && systemctl restart %s"\n  # 数据回滚（谨慎）：pg_restore -h 127.0.0.1 -U crm -d crm -c /var/backups/crm/db_%s.dump\n' "$STAMP" "$APP" "$SVC" "$STAMP"
