#!/usr/bin/env bash
# 在【旧服务器】上打包整套业务，供新服务器还原
#   sudo bash scripts/make-migration-bundle.sh                 # 输出到 /root/migration
#   sudo bash scripts/make-migration-bundle.sh --out /data/mig
# 产物：crm-migration-<时间>.tar.gz 内含数据库、上传文件、代码标识、配置、校验清单
set -euo pipefail

OUT="/root/migration"
while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT="$2"; shift 2 ;;
    *) echo "未知参数：$1"; exit 1 ;;
  esac
done
[ "$(id -u)" = "0" ] || { echo "请用 root 运行"; exit 1; }

APP_DIR="/var/www/crm"
ENVF="$APP_DIR/server/.env"
[ -f "$ENVF" ] || { echo "找不到 $ENVF，请在旧服务器上运行"; exit 1; }
set -a; . "$ENVF"; set +a

TS="$(date +%Y%m%d_%H%M)"
WORK="$OUT/work_$TS"
DEST="$OUT/bundle_$TS"
mkdir -p "$WORK" "$DEST"

say() { printf '\n== %s\n' "$*"; }

say "1/6 导出数据库"
PGPASSWORD="$PGPASSWORD" pg_dump -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" -Fc -f "$DEST/db.dump"
echo "db.dump $(du -h "$DEST/db.dump" | cut -f1)"

say "2/6 打包上传文件"
tar czf "$DEST/uploads.tar.gz" -C "$APP_DIR" uploads 2>/dev/null || echo "（没有 uploads 目录，跳过）"
[ -d "$APP_DIR/photo-inbox" ] && tar czf "$DEST/photo-inbox.tar.gz" -C "$APP_DIR" photo-inbox || true

say "3/6 收集配置与脚本"
mkdir -p "$DEST/config"
cp "$ENVF" "$DEST/config/server.env"
cp -r /etc/nginx/sites-available "$DEST/config/nginx-sites-available" 2>/dev/null || true
cp /etc/nginx/.htpasswd_ops "$DEST/config/htpasswd_ops" 2>/dev/null || true
cp /etc/systemd/system/crm.service "$DEST/config/crm.service" 2>/dev/null || true
crontab -l > "$DEST/config/crontab.txt" 2>/dev/null || true
for s in /root/backup-crm.sh /root/ops-report.sh /root/restore-test.sh /root/oss-backup.sh /root/oss-monthly.sh /root/crm_oss.env; do
  [ -f "$s" ] && cp "$s" "$DEST/config/" || true
done
chmod 600 "$DEST/config/server.env" "$DEST/config/crm_oss.env" 2>/dev/null || true

say "4/6 记录代码版本"
if command -v git >/dev/null && [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" rev-parse HEAD > "$DEST/config/git-head.txt" 2>/dev/null || true
  git -C "$APP_DIR" describe --tags > "$DEST/config/git-tag.txt" 2>/dev/null || true
else
  echo "未使用 git 部署（代码从交付包还原）" > "$DEST/config/git-head.txt"
fi
tar czf "$DEST/app.tar.gz" -C "$APP_DIR" app index.html 2>/dev/null || true

say "5/6 统计与校验"
Q() { PGPASSWORD="$PGPASSWORD" psql -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" -tAc "$1"; }
{
  echo "打包时间：$(date '+%F %T')"
  echo "来源主机：$(hostname) $(curl -s --max-time 5 https://api.ipify.org || true)"
  echo "数据库：$PGDATABASE"
  echo "代码版本：$(cat "$DEST/config/git-tag.txt" 2>/dev/null || echo unknown) / $(cat "$DEST/config/git-head.txt" 2>/dev/null || echo unknown)"
  echo "客户：$(Q 'select count(*) from customers')"
  echo "客户账号：$(Q "select count(*) from users where role='客户'")"
  echo "员工账号：$(Q "select count(*) from users where role<>'客户'")"
  echo "产品：$(Q 'select count(*) from products')"
  echo "订单：$(Q 'select count(*) from orders')"
  echo "订单明细：$(Q 'select count(*) from order_items')"
  echo "库存记录：$(Q 'select count(*) from stock')"
  echo "上传文件：$(du -sh "$APP_DIR/uploads" 2>/dev/null | cut -f1 || echo 0)"
  echo "数据库大小：$(Q "select pg_size_pretty(pg_database_size('$PGDATABASE'))")"
} > "$DEST/MANIFEST.txt"

( cd "$DEST" && find . -type f ! -name checksums.sha256 -print0 | sort -z | xargs -0 sha256sum > checksums.sha256 )
cat "$DEST/MANIFEST.txt"

say "6/6 生成搬迁包"
BUNDLE="$OUT/crm-migration-$TS.tar.gz"
tar czf "$BUNDLE" -C "$DEST" .
chmod 600 "$BUNDLE"
rm -rf "$WORK"
echo
echo "搬迁包：$BUNDLE （$(du -h "$BUNDLE" | cut -f1)）"
echo "拷贝到新服务器：scp $BUNDLE root@新服务器IP:/root/"
echo "新服务器上还原：sudo bash scripts/restore-from-bundle.sh --bundle /root/$(basename "$BUNDLE")"
