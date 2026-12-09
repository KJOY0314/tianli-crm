#!/usr/bin/env bash
# 服务能力验证：证明「新环境能对外提供服务」，不只是「进程起来了」
#   bash scripts/verify-migration.sh --base http://127.0.0.1:3000
#   bash scripts/verify-migration.sh --base https://tianlidl.cn --manifest MANIFEST.txt --user boss
# 分四段：L1 进程与端口 → L2 接口契约（未登录必须 401、静态必须 200）→ L3 依赖连通 → L4 数据比对
set -uo pipefail

BASE="http://127.0.0.1:3000"; MANIFEST=""; USER_NAME=""; USER_PASS=""; FAIL=0; NODE_ONLY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="$2"; shift 2 ;;
    --manifest) MANIFEST="$2"; shift 2 ;;
    --user) USER_NAME="$2"; shift 2 ;;
    --pass) USER_PASS="$2"; shift 2 ;;
    --node-only) NODE_ONLY=1; shift ;;   # 只测 node 进程（静态文件与 /ops/ 由 nginx 提供，此时跳过）
    *) echo "未知参数：$1"; exit 1 ;;
  esac
done

ok()   { printf '  ✓ %s\n' "$*"; }
bad()  { printf '  ✗ %s\n' "$*"; FAIL=$((FAIL+1)); }
say()  { printf '\n== %s\n' "$*"; }
code() { curl -s -o /dev/null -w '%{http_code}' --max-time 8 "$1" || echo 000; }
# 期望状态码；000 表示连不上
expect() {
  local path="$1" want="$2" got; got="$(code "$BASE$path")"
  if [ "$got" = "$want" ]; then ok "GET $path → $got"; else bad "GET $path → $got（期望 $want）"; fi
}

say "L1 端口与静态资源（能打开，不等于能用）"
if [ "$NODE_ONLY" = "1" ]; then
  echo "  （--node-only）跳过静态与 /ops/：这两块由 nginx 提供，不在 node 进程里"
else
  expect "/"            200
  expect "/app/"        200
  expect "/app/index.html" 200
  for f in /app/js/app.js /app/css/style.css; do
    c="$(code "$BASE$f")"; [ "$c" = "200" ] && ok "GET $f → 200" || bad "GET $f → $c"
  done
fi

say "L2 接口契约（未登录必须是 401，不是 500/连接失败）"
expect "/api/me"        401
expect "/api/customers" 401
expect "/api/accounts"  401
expect "/api/products"  401
expect "/api/orders"    401
expect "/api/stock"     401
expect "/api/reports/summary" 401
expect "/api/accounts/export.csv" 401
expect "/api/auth/sms/capability" 200
[ "$NODE_ONLY" = "1" ] || expect "/ops/" 401
# 401 只证明路由和鉴权中间件活着；伪造密码登录必须被拒（证明 DB 可读）
lc="$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -X POST "$BASE/api/login" \
      -H 'Content-Type: application/json' -d '{"username":"__probe__","password":"__wrong__"}')"
[ "$lc" = "401" ] || [ "$lc" = "400" ] && ok "POST /api/login 错误凭证 → $lc（数据库可读）" || bad "POST /api/login → $lc（数据库可能连不上）"

say "L3 真实登录与带权接口（给了账号才跑）"
if [ -n "$USER_NAME" ] && [ -n "$USER_PASS" ]; then
  tok="$(curl -s --max-time 10 -X POST "$BASE/api/login" -H 'Content-Type: application/json' \
        -d "{\"username\":\"$USER_NAME\",\"password\":\"$USER_PASS\"}" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')"
  if [ -n "$tok" ]; then
    ok "登录拿到 token（${#tok} 字符）"
    for p in /api/me /api/customers /api/products /api/orders /api/stock /api/accounts; do
      c="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "Authorization: Bearer $tok" "$BASE$p")"
      [ "$c" = "200" ] && ok "带权 GET $p → 200" || bad "带权 GET $p → $c"
    done
    n="$(curl -s --max-time 10 -H "Authorization: Bearer $tok" "$BASE/api/customers" | grep -o '"id"' | wc -l)"
    [ "$n" -gt 0 ] && ok "客户接口返回 $n 条（数据真的读得到）" || bad "客户接口返回 0 条"
  else
    bad "登录失败：拿不到 token"
  fi
else
  echo "  （跳过：未给 --user/--pass，属于只读探测）"
fi

say "L4 依赖连通"
for host in tianlidl.cn api.weixin.qq.com; do
  if getent hosts "$host" >/dev/null 2>&1; then ok "DNS 解析 $host"; else bad "DNS 解析失败 $host"; fi
done
curl -s -o /dev/null --max-time 8 http://127.0.0.1:3000/api/me 2>/dev/null || true
if command -v ossutil64 >/dev/null && [ -f /root/crm_oss.env ]; then
  set -a; . /root/crm_oss.env; set +a
  if ossutil64 -e "$OSS_ENDPOINT" -i "$OSS_AK_ID" -k "$OSS_AK_SECRET" ls "oss://$OSS_BUCKET/crm/" >/dev/null 2>&1; then
    n="$(ossutil64 -e "$OSS_ENDPOINT" -i "$OSS_AK_ID" -k "$OSS_AK_SECRET" ls "oss://$OSS_BUCKET/crm/" 2>/dev/null | grep -c 'crm_')"
    ok "OSS 备份桶可访问（云端 $n 个对象）"
  else
    bad "OSS 不可访问（备份会失败）"
  fi
else
  echo "  （跳过 OSS：未安装 ossutil64 或无凭据文件）"
fi
[ -f /var/www/crm/server/.env ] && ok "server/.env 存在" || bad "server/.env 缺失"
[ -d /var/www/crm/uploads ] && ok "uploads 目录存在（$(du -sh /var/www/crm/uploads 2>/dev/null | cut -f1)）" || bad "uploads 缺失"

say "L5 数据比对（对照旧机 MANIFEST）"
if [ -n "$MANIFEST" ] && [ -f "$MANIFEST" ]; then
  set -a; . /var/www/crm/server/.env; set +a
  Q() { PGPASSWORD="$PGPASSWORD" psql -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" -tAc "$1" | tr -d ' '; }
  old() { grep "^$1：" "$MANIFEST" | head -1 | cut -d： -f2-; }
  cmp() { local a; a="$(Q "$2")"; [ "$(old "$1")" = "$a" ] && ok "$1 = $a" || bad "$1 旧机 $(old "$1") / 新机 $a"; }
  cmp 客户     'select count(*) from customers'
  cmp 产品     'select count(*) from products'
  cmp 订单     'select count(*) from orders'
  cmp 订单明细 'select count(*) from order_items'
  cmp 客户账号 "select count(*) from users where role='客户'"
else
  echo "  （跳过：未给 --manifest）"
fi

echo
if [ "$FAIL" = "0" ]; then
  echo "结论：全部通过——这个环境可以对外提供服务，不只是能启动。"
else
  echo "结论：$FAIL 项未通过，按上面 ✗ 行逐条处理后重跑本脚本。"
fi
exit $([ "$FAIL" = "0" ] && echo 0 || echo 2)
