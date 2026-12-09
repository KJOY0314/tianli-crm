#!/usr/bin/env bash
# 天立 CRM 一键部署：装依赖、建库、生成配置、迁库、起服务、配 nginx、自检
# 用法（在解压后的 crm-project 目录或仓库根执行）：
#   sudo bash deploy/setup.sh --domain crm.example.com
# 可选：
#   --domain <域名>      对外访问域名（不填则只装本机 3000 端口）
#   --dir <路径>         安装目录，默认 /var/www/crm
#   --port <端口>        后端端口，默认 3000
#   --admin-pass <密码>  老板账号初始密码（不填则随机生成并打印）
#   --no-tls             不申请证书（先用 http 跑起来）
set -euo pipefail

DOMAIN=""
APP_DIR="/var/www/crm"
PORT="3000"
ADMIN_PASS=""
TLS=1

while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --dir) APP_DIR="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --admin-pass) ADMIN_PASS="$2"; shift 2 ;;
    --no-tls) TLS=0; shift ;;
    *) echo "未知参数：$1"; exit 1 ;;
  esac
done

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[31m✗ %s\033[0m\n' "$*"; exit 1; }

[ "$(id -u)" = "0" ] || die "请用 root 运行：sudo bash deploy/setup.sh"
command -v apt-get >/dev/null || die "本脚本只支持 Debian/Ubuntu；其他系统请按 docs/部署-从零启动.md 手工执行"

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$SRC_DIR/server/index.js" ] || die "没找到 server/index.js，请在项目根目录执行"

# ---------- 1. 系统依赖 ----------
say "1/8 检查系统依赖"
export DEBIAN_FRONTEND=noninteractive
need=()
command -v node >/dev/null || need+=(nodejs npm)
command -v psql >/dev/null || need+=(postgresql)
command -v nginx >/dev/null || need+=(nginx)
if [ ${#need[@]} -gt 0 ]; then
  apt-get update -qq
  apt-get install -y -qq curl ca-certificates "${need[@]}" >/dev/null
  # Ubuntu 自带 nodejs 版本偏低，低于 18 就装 NodeSource 20
  if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' 2>/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null
    apt-get install -y -qq nodejs >/dev/null
  fi
fi
echo "node $(node -v) / psql $(psql --version | awk '{print $3}') 就绪"

systemctl enable --now postgresql >/dev/null 2>&1 || true

# ---------- 2. 目录 ----------
say "2/8 安装代码到 $APP_DIR"
mkdir -p "$APP_DIR"
if [ "$SRC_DIR" != "$APP_DIR" ]; then
  command -v rsync >/dev/null || apt-get install -y -qq rsync >/dev/null
  rsync -a --delete \
    --exclude node_modules --exclude .git --exclude .env \
    "$SRC_DIR"/ "$APP_DIR"/
fi
mkdir -p "$APP_DIR/uploads" "$APP_DIR/photo-inbox" "$APP_DIR/ops"

# ---------- 3. 数据库 ----------
say "3/8 建库与数据库账号"
DB_PASS="$(openssl rand -hex 16)"
su - postgres -c "psql -tAc \"select 1 from pg_roles where rolname='crm'\"" | grep -q 1 \
  && su - postgres -c "psql -q -c \"alter user crm with password '$DB_PASS'\"" \
  || su - postgres -c "psql -q -c \"create user crm with password '$DB_PASS'\""
su - postgres -c "psql -tAc \"select 1 from pg_database where datname='crm'\"" | grep -q 1 \
  || su - postgres -c "psql -q -c \"create database crm owner crm\""
echo "库 crm 就绪"

# ---------- 4. .env ----------
say "4/8 生成配置 server/.env"
ENV_FILE="$APP_DIR/server/.env"
if [ -f "$ENV_FILE" ]; then
  DB_PASS="$(grep -m1 '^PGPASSWORD=' "$ENV_FILE" | cut -d= -f2-)"
  echo "已存在 .env，沿用其中的口令"
else
  JWT="$(openssl rand -hex 32)"
  FTK="$(openssl rand -hex 32)"
  cat > "$ENV_FILE" <<EOF
PORT=$PORT
CORS_ORIGINS=${DOMAIN:+https://$DOMAIN}
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=crm
PGUSER=crm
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

# ---------- 5. 依赖与迁移 ----------
say "5/8 安装依赖并执行数据库迁移"
cd "$APP_DIR/server"
npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 || npm install --omit=dev --no-audit --no-fund >/dev/null

psql -h 127.0.0.1 -U crm -d crm -q -v ON_ERROR_STOP=1 -c \
  "create table if not exists _migrations(name text primary key, applied_at timestamptz default now());" >/dev/null

for f in schema.sql migrate_v2_arch.sql migrate_v3_backfill_order16.sql \
         migrate_v3_order_address_snapshot.sql migrate_v5_erp_import.sql \
         migrate_v6_p0_identity.sql migrate_v7_orgs.sql migrate_v8_archive.sql \
         migrate_v9_events.sql migrate_v10_sms.sql migrate_accounts.sql; do
  [ -f "$f" ] || continue
  done_flag="$(psql -h 127.0.0.1 -U crm -d crm -tAc "select 1 from _migrations where name='$f'")"
  if [ "$done_flag" = "1" ]; then echo "  跳过 $f（已执行）"; continue; fi
  echo "  执行 $f"
  psql -h 127.0.0.1 -U crm -d crm -q -v ON_ERROR_STOP=1 -1 \
    -c "begin" -f "$f" -c "insert into _migrations(name) values ('$f')" -c "commit" >/dev/null
done

# ---------- 6. 管理员 ----------
say "6/8 准备管理员账号"
HAS_USER="$(psql -h 127.0.0.1 -U crm -d crm -tAc "select count(*) from users")"
if [ "$HAS_USER" = "0" ]; then
  [ -n "$ADMIN_PASS" ] || ADMIN_PASS="$(openssl rand -base64 9 | tr -d '/+=' )"
  HASH="$(node -e "console.log(require('bcryptjs').hashSync(process.argv[1],10))" "$ADMIN_PASS")"
  psql -h 127.0.0.1 -U crm -d crm -q -c \
    "insert into users(username,password_hash,name,role,must_change_password) values('boss','$HASH','老板','老板',true)" >/dev/null
  echo "已创建 boss，初始密码：$ADMIN_PASS（首次登录须改密）"
else
  echo "已有 $HAS_USER 个用户，未改动"
fi

# ---------- 7. systemd ----------
say "7/8 注册服务 crm"
cat > /etc/systemd/system/crm.service <<EOF
[Unit]
Description=Tianli CRM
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
systemctl enable crm >/dev/null 2>&1
systemctl restart crm
sleep 2
systemctl is-active --quiet crm || die "服务没起来，看日志：journalctl -u crm -n 50"

# ---------- 8. nginx ----------
say "8/8 配置访问入口"
if [ -n "$DOMAIN" ]; then
  cat > /etc/nginx/sites-available/crm <<EOF
server {
  listen 80;
  server_name $DOMAIN;
  root $APP_DIR/app;
  index index.html;
  client_max_body_size 20m;

  location /api/ { proxy_pass http://127.0.0.1:$PORT; proxy_set_header Host \$host; proxy_set_header X-Real-IP \$remote_addr; }
  location ^~ /ops/ { auth_basic "Tianli Ops"; auth_basic_user_file /etc/nginx/.htpasswd_ops; root $APP_DIR; index index.html; }
  location / { try_files \$uri \$uri/ /index.html; }
}
EOF
  ln -sf /etc/nginx/sites-available/crm /etc/nginx/sites-enabled/crm
  if [ ! -f /etc/nginx/.htpasswd_ops ]; then
    OPS_PASS="$(openssl rand -base64 9 | tr -d '/+=')"
    command -v htpasswd >/dev/null || apt-get install -y -qq apache2-utils >/dev/null
    htpasswd -bc /etc/nginx/.htpasswd_ops tianli "$OPS_PASS" >/dev/null
    chown root:www-data /etc/nginx/.htpasswd_ops; chmod 640 /etc/nginx/.htpasswd_ops
    echo "运维页账号 tianli / $OPS_PASS（首次访问 https://$DOMAIN/ops/）"
  fi
  nginx -t >/dev/null && systemctl reload nginx
  if [ "$TLS" = "1" ]; then
    command -v certbot >/dev/null || apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "admin@$DOMAIN" --redirect >/dev/null 2>&1 \
      && echo "证书已申请（自动续期）" || echo "证书没申请成功（多半是域名还没解析到本机），稍后重跑：certbot --nginx -d $DOMAIN"
  fi
else
  echo "没给 --domain，只在本机 $PORT 端口提供服务"
fi

# ---------- 自检 ----------
say "自检"
code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/me" || true)"
[ "$code" = "401" ] && echo "✓ 接口正常（未登录返回 401）" || echo "✗ 接口返回 $code，看 journalctl -u crm -n 50"

IP="$(curl -s --max-time 5 https://api.ipify.org || echo 本机IP)"
cat <<EOF

部署完成
  代码目录：$APP_DIR
  服务：systemctl status crm
  日志：journalctl -u crm -f
  访问：${DOMAIN:+https://$DOMAIN/app/}${DOMAIN:-http://$IP:$PORT/app/}
  管理员：boss（首次登录必须改密）

只剩一件事需要你：把 ${DOMAIN:-域名} 的 DNS A 记录指向 $IP，解析生效后再跑一次证书申请。
备份：把 scripts/backup-crm.sh 放到 /root 并加 cron "0 3 * * * /root/backup-crm.sh"（README 里有说明）。
EOF
