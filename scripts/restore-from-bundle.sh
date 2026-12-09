#!/usr/bin/env bash
# 在【新服务器】上还原搬迁包（先跑过 deploy/setup.sh 装好环境）
#   sudo bash scripts/restore-from-bundle.sh --bundle /root/crm-migration-XXXX.tar.gz
# 做的事：校验包完整性 → 还原数据库 → 还原上传文件 → 同步配置与定时任务 → 重启 → 与旧机条数比对
set -euo pipefail

BUNDLE=""; APP_DIR="/var/www/crm"; KEEP_CONFIG=1; SKIP_CONFIG=0; NO_SERVICE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --bundle) BUNDLE="$2"; shift 2 ;;
    --dir) APP_DIR="$2"; shift 2 ;;
    --fresh-config) KEEP_CONFIG=0; shift ;;
    --skip-config) SKIP_CONFIG=1; shift ;;   # 演练用：不动 nginx/root 脚本/crontab
    --no-service) NO_SERVICE=1; shift ;;     # 演练用：不重启生产服务
    *) echo "未知参数：$1"; exit 1 ;;
  esac
done
[ "$(id -u)" = "0" ] || { echo "请用 root 运行"; exit 1; }
[ -f "$BUNDLE" ] || { echo "找不到搬迁包：$BUNDLE"; exit 1; }

ENVF="$APP_DIR/server/.env"
[ -f "$ENVF" ] || { echo "没找到 $ENVF —— 请先执行 sudo bash deploy/setup.sh"; exit 1; }
set -a; . "$ENVF"; set +a

say() { printf '\n== %s\n' "$*"; }
WORK="$(mktemp -d /tmp/restore.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT

say "1/7 解开搬迁包"
tar xzf "$BUNDLE" -C "$WORK"
cd "$WORK"
sha256sum -c checksums.sha256 --quiet && echo "✓ 包完整性校验通过"
echo; cat MANIFEST.txt

say "2/7 备份新机现有数据（防手滑）"
PGPASSWORD="$PGPASSWORD" pg_dump -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" -Fc \
  -f "/root/pre-restore-$(date +%Y%m%d_%H%M).dump" && echo "已存一份还原前快照到 /root"

say "3/7 还原数据库"
PGPASSWORD="$PGPASSWORD" psql -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" -q -c \
  "drop schema public cascade; create schema public; grant all on schema public to \"$PGUSER\";" >/dev/null
PGPASSWORD="$PGPASSWORD" pg_restore -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" --no-owner --no-privileges db.dump
echo "数据库已还原"

say "4/7 还原上传文件"
if [ -f uploads.tar.gz ]; then
  mkdir -p "$APP_DIR"
  tar xzf uploads.tar.gz -C "$APP_DIR"
  echo "uploads 已还原（$(du -sh "$APP_DIR/uploads" | cut -f1)）"
fi
[ -f photo-inbox.tar.gz ] && tar xzf photo-inbox.tar.gz -C "$APP_DIR" && echo "photo-inbox 已还原"

say "5/7 同步配置与定时任务"
if [ "$SKIP_CONFIG" = "1" ]; then
  echo "（--skip-config）跳过配置与定时任务同步，仅演练数据还原"
elif [ "$KEEP_CONFIG" = "1" ]; then
  echo "保留新机 server/.env（数据库口令按新机为准，避免连不上）"
else
  cp config/server.env "$ENVF" && chmod 600 "$ENVF" && echo "已用旧机 .env 覆盖（数据库口令需与旧机一致）"
fi
[ -f config/htpasswd_ops ] && cp config/htpasswd_ops /etc/nginx/.htpasswd_ops && chown root:www-data /etc/nginx/.htpasswd_ops && chmod 640 /etc/nginx/.htpasswd_ops && echo "运维页口令已同步"
for f in config/backup-crm.sh config/ops-report.sh config/restore-test.sh config/oss-backup.sh config/oss-monthly.sh; do
  [ -f "$f" ] && install -m 750 "$f" "/root/$(basename "$f")" && echo "已放 $(basename "$f")"
done
[ -f config/crm_oss.env ] && install -m 600 config/crm_oss.env /root/crm_oss.env && echo "已放 crm_oss.env"
if [ -f config/crontab.txt ]; then
  crontab config/crontab.txt && echo "定时任务已恢复：$(crontab -l | wc -l) 行"
fi

say "6/7 重启服务并自检"
if [ "$NO_SERVICE" = "1" ]; then
  echo "（--no-service）跳过重启与接口自检，直接进入数据比对"
  PORT_CHECK_ONLY=1
fi
[ "${PORT_CHECK_ONLY:-0}" = "1" ] || systemctl restart crm
[ "${PORT_CHECK_ONLY:-0}" = "1" ] || { sleep 2; systemctl is-active --quiet crm && echo "✓ 服务 active" || { echo "✗ 服务没起来：journalctl -u crm -n 40"; exit 1; }
code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:${PORT:-3000}/api/me || true)"
[ "$code" = "401" ] && echo "✓ 接口正常（401）" || echo "✗ 接口返回 $code"; }

say "7/7 与旧机数据比对"
Q() { PGPASSWORD="$PGPASSWORD" psql -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" -tAc "$1" | tr -d ' '; }
ok=1
check() {
  local name="$1" old="$2" new="$3"
  if [ "$old" = "$new" ]; then printf '  ✓ %-10s %s\n' "$name" "$new"; else printf '  ✗ %-10s 旧机 %s / 新机 %s\n' "$name" "$old" "$new"; ok=0; fi
}
old_val() { grep "^$1：" MANIFEST.txt | head -1 | cut -d： -f2-; }
check "客户" "$(old_val 客户)" "$(Q 'select count(*) from customers')"
check "产品" "$(old_val 产品)" "$(Q 'select count(*) from products')"
check "订单" "$(old_val 订单)" "$(Q 'select count(*) from orders')"
check "订单明细" "$(old_val 订单明细)" "$(Q 'select count(*) from order_items')"
check "员工账号" "$(old_val 员工账号)" "$(Q "select count(*) from users where role<>'客户'")"
check "客户账号" "$(old_val 客户账号)" "$(Q "select count(*) from users where role='客户'")"

echo
if [ "$ok" = "1" ]; then
  echo "还原完成，与旧机数据一致。"
else
  echo "有项目不一致：如果旧机在打包后又产生过新数据，属正常；否则回看上面的差异项。"
fi
cat <<EOF

接下来（都属于切换动作）：
  1. 把域名 A 记录改到本机 IP，然后在 1-3 分钟后验证：curl -I https://域名
  2. 证书重新签发：certbot --nginx -d 域名（旧机证书不能直接搬，域名验证要指向新机）
  3. 小程序后台 → 开发管理 → 服务器域名，确认 request 合法域名包含新域名
  4. 旧机保持运行 3-7 天只读观察，确认无遗漏后再停
EOF
