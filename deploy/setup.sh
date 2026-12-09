#!/usr/bin/env bash
# 天立 CRM 一键部署（零参数可用）
#   sudo bash deploy/setup.sh                      # 用本机公网 IP 直接跑起来，http 访问
#   sudo bash deploy/setup.sh --domain crm.xx.com   # 换域名并自动申请证书
# 其他可选：--dir /opt/crm  --port 3001  --db crm  --db-user crm  --service-name crm
#            --admin-pass 初始密码  --no-tls  --no-nginx  --with-demo
#            （--db / --db-user / --service-name / --no-nginx 用于在已有环境的机器上做演练）
set -euo pipefail

DOMAIN=""
APP_DIR="/var/www/crm"
PORT="3000"
DB_NAME="crm"
DB_USER="crm"
SVC="crm"
ADMIN_PASS=""
TLS=1
NGINX=1
DEMO=0

while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --dir) APP_DIR="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --db) DB_NAME="$2"; shift 2 ;;
    --db-user) DB_USER="$2"; shift 2 ;;
    --service-name) SVC="$2"; shift 2 ;;
    --admin-pass) ADMIN_PASS="$2"; shift 2 ;;
    --no-tls) TLS=0; shift ;;
    --no-nginx) NGINX=0; shift ;;
    --with-demo) DEMO=1; shift ;;
    *) echo "未知参数：$1"; exit 1 ;;
  esac
done

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[31m✗ %s\033[0m\n' "$*"; exit 1; }

[ "$(id -u)" = "0" ] || die "请用 root 运行：sudo bash deploy/setup.sh"
command -v apt-get >/dev/null || die "本脚本只支持 Debian/Ubuntu；其他系统见 docs/部署-从零启动.md"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$SRC_DIR/server/index.js" ] || die "没找到 server/index.js，请在项目根目录执行"

# ---------- 1 ----------
say "1/8 检查系统依赖"
export DEBIAN_FRONTEND=noninteractive
need=()
command -v node >/dev/null || need+=(nodejs npm)
command -v psql >/dev/null || need+=(postgresql)
[ "$NGINX" = "1" ] && { command -v nginx >/dev/null || need+=(nginx); }
if [ ${#need[@]} -gt 0 ]; then
  apt-get update -qq
  apt-get install -y -qq curl ca-certificates "${need[@]}" >/dev/null
  if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' 2>/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null
    apt-get install -y -qq nodejs >/dev/null
  fi
fi
echo "node $(node -v) / psql $(psql --version | awk '{print $3}') 就绪"
systemctl enable --now postgresql >/dev/null 2>&1 || true

# ---------- 2 ----------
say "2/8 安装代码到 $APP_DIR"
mkdir -p "$APP_DIR"
if [ "$SRC_DIR" != "$APP_DIR" ]; then
  command -v rsync >/dev/null || apt-get install -y -qq rsync >/dev/null
  rsync -a --delete --exclude node_modules --exclude .git --exclude .env "$SRC_DIR"/ "$APP_DIR"/
fi
mkdir -p "$APP_DIR/uploads" "$APP_DIR/photo-inbox" "$APP_DIR/ops"

# ---------- 3 ----------
say "3/8 准备数据库 $DB_NAME"
DB_PASS="$(openssl rand -hex 16)"
if su - postgres -c "psql -tAc \"select 1 from pg_roles where rolname='$DB_USER'\"" | grep -q 1; then
  su - postgres -c "psql -q -c \"alter user \\\"$DB_USER\\\" with password '$DB_PASS'\""
else
  su - postgres -c "psql -q -c \"create user \\\"$DB_USER\\\" with password '$DB_PASS'\""
fi
su - postgres -c "psql -tAc \"select 1 from pg_database where datname='$DB_NAME'\"" | grep -q 1 \
  || su - postgres -c "psql -q -c \"create database \\\"$DB_NAME\\\" owner \\\"$DB_USER\\\"\""
echo "库 $DB_NAME、账号 $DB_USER 就绪"

# ---------- 4 ----------
say "4/8 生成配置 $APP_DIR/server/.env"
ENV_FILE="$APP_DIR/server/.env"
if [ -f "$ENV_FILE" ] && grep -q "^PGPASSWORD=" "$ENV_FILE"; then
  DB_PASS="$(grep -m1 '^PGPASSWORD=' "$ENV_FILE" | cut -d= -f2-)"
  su - postgres -c "psql -q -c \"alter user \\\"$DB_USER\\\" with password '$DB_PASS'\"" >/dev/null
  echo "沿用已有 .env 的口令"
else
  JWT="$(openssl rand -hex 32)"; FTK="$(openssl rand -hex 32)"
  cat > "$ENV_FILE" <<EOF
PORT=$PORT
CORS_ORIGINS=${DOMAIN:+https://$DOMAIN}
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=$DB_NAME
PGUSER=$DB_USER
PGPASSWORD=$DB_PASS
JWT_SECRET=$JWT
FILE_TOKEN_SECRET=$FTK
UPLOAD_DIR=$APP_DIR/uploads
PHOTO_DIR=$APP_DIR/photo-inbox
SMS_DEV_LOG=/var/log/crm-sms.log
EOF
  chmod 600 "$ENV_FILE"
fi
export PGPASSWORD="$DB_PASS"

# ---------- 5 ----------
say "5/8 安装依赖并迁移数据库"
cd "$APP_DIR/server"
npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 || npm install --omit=dev --no-audit --no-fund >/dev/null
psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -q -v ON_ERROR_STOP=1 -c \
  "create table if not exists _migrations(name text primary key, applied_at timestamptz default now());" >/dev/null
# migrate_v3_backfill_order16.sql 是生产库的一次性数据修复（回填订单 16 的地址快照），
# 新库没有这张单，跑它会报错；需要时单独手工执行，不放进自动序列。
for f in schema.sql migrate_v2_arch.sql \
         migrate_v3_order_address_snapshot.sql migrate_v5_erp_import.sql \
         migrate_v6_p0_identity.sql migrate_v7_orgs.sql migrate_v8_archive.sql \
         migrate_v9_events.sql migrate_v10_sms.sql migrate_accounts.sql; do
  [ -f "$f" ] || continue
  if [ "$(psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -tAc "select 1 from _migrations where name='$f'")" = "1" ]; then
    echo "  跳过 $f（已执行）"; continue
  fi
  echo "  执行 $f"
  # 部分迁移文件自带 BEGIN/COMMIT，不再外套事务，成功后再记账
  psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null
  psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -q -c \
    "insert into _migrations(name) values ('$f')" >/dev/null
done

# 可选：演示数据（含 8 个 123456 演示账号，只在培训/演示环境用）
if [ "$DEMO" = "1" ] && [ -f seed_demo.sql ]; then
  echo "  写入演示数据 seed_demo.sql"
  psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -q -v ON_ERROR_STOP=1 -f seed_demo.sql >/dev/null
fi

# ---------- 6 ----------
say "6/8 准备管理员账号"
if [ "$(psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -tAc 'select count(*) from users')" = "0" ]; then
  [ -n "$ADMIN_PASS" ] || ADMIN_PASS="$(openssl rand -base64 9 | tr -d '/+=' )"
  HASH="$(node -e "console.log(require('bcryptjs').hashSync(process.argv[1],10))" "$ADMIN_PASS")"
  psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -q -c \
    "insert into users(username,password_hash,name,role,must_change_password) values('boss','$HASH','老板','老板',true)" >/dev/null
  echo "已创建 boss，初始密码：$ADMIN_PASS（首次登录须改密）"
else
  echo "已有用户，未改动"
fi

# ---------- 7 ----------
say "7/8 注册服务 $SVC"
cat > "/etc/systemd/system/$SVC.service" <<EOF
[Unit]
Description=Tianli CRM ($SVC)
After=network.target postgresql.service

[Service]
WorkingDirectory=$APP_DIR/server
ExecStart=$(command -v node) index.js
EnvironmentFile=$APP_DIR/server/.env
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable "$SVC" >/dev/null 2>&1
systemctl restart "$SVC"
sleep 2
systemctl is-active --quiet "$SVC" || die "服务没起来：journalctl -u $SVC -n 50"

# ---------- 8 ----------
say "8/8 配置访问入口"
IP="$(curl -s --max-time 5 https://api.ipify.org || echo '')"
if [ "$NGINX" = "1" ]; then
  SRV_NAME="${DOMAIN:-_}"
  cat > "/etc/nginx/sites-available/$SVC" <<EOF
server {
  listen 80;
  server_name $SRV_NAME;
  root $APP_DIR/app;
  index index.html;
  client_max_body_size 20m;

  location /api/ { proxy_pass http://127.0.0.1:$PORT; proxy_set_header Host \$host; proxy_set_header X-Real-IP \$remote_addr; }
  location ^~ /ops/ { auth_basic "Tianli Ops"; auth_basic_user_file /etc/nginx/.htpasswd_ops; root $APP_DIR; index index.html; }
  location / { try_files \$uri \$uri/ /index.html; }
}
EOF
  ln -sf "/etc/nginx/sites-available/$SVC" "/etc/nginx/sites-enabled/$SVC"
  if [ ! -f /etc/nginx/.htpasswd_ops ]; then
    OPS_PASS="$(openssl rand -base64 9 | tr -d '/+=')"
    command -v htpasswd >/dev/null || apt-get install -y -qq apache2-utils >/dev/null
    htpasswd -bc /etc/nginx/.htpasswd_ops tianli "$OPS_PASS" >/dev/null
    chown root:www-data /etc/nginx/.htpasswd_ops; chmod 640 /etc/nginx/.htpasswd_ops
    echo "运维页账号 tianli / $OPS_PASS"
  fi
  nginx -t >/dev/null && systemctl reload nginx
  if [ -n "$DOMAIN" ] && [ "$TLS" = "1" ]; then
    command -v certbot >/dev/null || apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "admin@$DOMAIN" --redirect >/dev/null 2>&1 \
      && echo "证书已申请（自动续期）" \
      || echo "证书未申请成功（域名可能还没解析到本机），解析生效后重跑：certbot --nginx -d $DOMAIN"
  fi
else
  echo "跳过 nginx（--no-nginx）"
fi

# ---------- 自检 ----------
say "自检"
code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/me" || true)"
[ "$code" = "401" ] && echo "✓ 接口正常（未登录返回 401）" || { echo "✗ 接口返回 $code"; journalctl -u "$SVC" -n 20 --no-pager || true; exit 1; }

cat <<EOF

部署完成
  代码：$APP_DIR
  服务：systemctl status $SVC　日志：journalctl -u $SVC -f
  访问：${DOMAIN:+https://$DOMAIN/app/}${DOMAIN:-http://${IP:-本机IP}:$PORT/app/}
  管理员：boss（首次登录必须改密）

接下来只有两件事（都不需要改配置文件）：
  1) ${DOMAIN:+确认域名解析到 ${IP:-本机IP} 后重跑 certbot --nginx -d $DOMAIN}${DOMAIN:-把域名解析到 ${IP:-本机IP} 后可加 --domain 重跑本脚本申请证书}
  2) 配每日备份：cp scripts/backup-crm.sh /root/ && chmod 750 /root/backup-crm.sh && (crontab -l; echo "0 3 * * * /root/backup-crm.sh") | crontab -
EOF
