#!/usr/bin/env bash
# 给现有网站配 HTTPS（微信小程序要求 https + 已备案域名）
#
# 用法：
#   bash scripts/setup_https.sh --dry-run                      # 只检查并打印将执行的命令
#   bash scripts/setup_https.sh crm.example.com you@mail.com    # 真实执行（需域名已解析到本机）
#
# 前置条件：
#   1) 域名已 ICP 备案（微信硬性要求，未备案的域名即使配好证书，小程序也无法添加）
#   2) 域名 A 记录已指向本服务器公网 IP
#   3) 80 端口可访问（Let's Encrypt 用 HTTP-01 校验）
#   4) 以 root 运行（本机默认 root）
set -euo pipefail

DRY=0
ARGS=()
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    *) ARGS+=("$a") ;;
  esac
done

DOMAIN="${ARGS[0]:-}"
EMAIL="${ARGS[1]:-}"
SSH_HOST="${SSH_HOST:-root@47.94.5.75}"
NGINX_SITE="/etc/nginx/sites-enabled/crm"
PUBLIC_IP="${PUBLIC_IP:-47.94.5.75}"

info()  { printf '\033[36m%s\033[0m\n' "$*"; }
warn()  { printf '\033[33m%s\033[0m\n' "$*"; }
fail()  { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
run()   { if [ "$DRY" = "1" ]; then printf '  [dry] %s\n' "$*"; else eval "$@"; fi; }

info "== 0. 环境检查 =="
[ "$(id -u)" = "0" ] || warn "提示：真实执行需要 root（当前 uid=$(id -u)）"

if [ -z "$DOMAIN" ]; then
  warn "未提供域名，仅做现状检查。"
  warn "（本机执行时请加 SSH 前缀：ssh $SSH_HOST bash -s -- <域名> <邮箱> < scripts/setup_https.sh）"
fi

info "-- nginx 站点：$NGINX_SITE"
if [ -f "$NGINX_SITE" ]; then
  grep -E 'listen|server_name|proxy_pass' "$NGINX_SITE" | sed 's/^/  /'
else
  warn "  未找到 $NGINX_SITE（可能不在服务器上执行）"
fi

info "-- 当前监听端口"
if command -v ss >/dev/null 2>&1; then ss -lntp 2>/dev/null | grep -E ':80|:443' | sed 's/^/  /' || true; fi

info "-- certbot"
if command -v certbot >/dev/null 2>&1; then
  echo "  已安装：$(certbot --version 2>&1 | head -1)"
else
  warn "  未安装（脚本会用 snap 安装）"
fi

info "-- 已有证书"
if [ -d /etc/letsencrypt/live ]; then ls /etc/letsencrypt/live | sed 's/^/  /'; else echo "  无"; fi

if [ -z "$DOMAIN" ]; then
  info "== 检查结束（未提供域名，不做任何修改）=="
  exit 0
fi

[ -n "$EMAIL" ] || fail "缺少邮箱参数（Let's Encrypt 需要，用于到期提醒）"

info "== 1. 校验域名解析 =="
RESOLVED=""
if command -v dig >/dev/null 2>&1; then
  RESOLVED="$(dig +short A "$DOMAIN" 2>/dev/null | grep -E '^[0-9.]+$' | tail -1)"
elif command -v getent >/dev/null 2>&1; then
  RESOLVED="$(getent hosts "$DOMAIN" 2>/dev/null | awk '{print $1}' | head -1)"
elif command -v nslookup >/dev/null 2>&1; then
  RESOLVED="$(nslookup "$DOMAIN" 2>/dev/null | awk '/^Address: /{print $2}' | tail -1)"
fi
info "  $DOMAIN → ${RESOLVED:-<未解析>}"
if [ "$RESOLVED" != "$PUBLIC_IP" ]; then
  warn "  ⚠ 解析结果与服务器 IP（$PUBLIC_IP）不一致：证书签发会失败。"
  warn "    请先在云厂商控制台把 $DOMAIN 的 A 记录指向 $PUBLIC_IP，生效后再执行。"
  [ "$DRY" = "1" ] || fail "解析未就绪，已中止（先解析好再跑；排查可加 --dry-run）"
fi

info "== 2. 安装 certbot（如缺） =="
run "command -v certbot >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y certbot python3-certbot-nginx; }"

info "== 3. 申请证书并改写 nginx（自动加 443 + 80 跳转） =="
run "certbot --nginx -d '$DOMAIN' --redirect --agree-tos -m '$EMAIL' -n"

info "== 4. 校验并重载 nginx =="
run "nginx -t"
run "systemctl reload nginx"

info "== 5. 验证 =="
run "curl -sS -o /dev/null -w 'https 状态=%{http_code}\\n' https://$DOMAIN/app/"
run "curl -sS -o /dev/null -w 'api 状态=%{http_code}\\n' https://$DOMAIN/api/settings"

info "== 完成 =="
cat <<'TIP'

接下来：
  1) 小程序后台 → 开发管理 → 开发设置 → 服务器域名 → request 合法域名填 https 域名
  2) miniprogram/app.js 里 baseUrl 改成 https 域名，重新编译
  3) 证书 90 天自动续期由 certbot.timer 负责，检查：systemctl list-timers | grep certbot
TIP
