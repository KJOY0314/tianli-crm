#!/bin/bash
# 越权自查：临时把 kh000001 的密码换成测试值，验证客户账号能否读到别人的数据，结束后原样恢复哈希。
set -u
PSQL() { su postgres -c "psql -d crm -tAc \"$1\""; }
ORIG=$(PSQL "select password_hash from users where username='kh000001'")
[ -z "$ORIG" ] && { echo "找不到 kh000001"; exit 1; }
NEW=$(cd /var/www/crm/server && node -e "console.log(require('bcryptjs').hashSync('QaTest@20261211',10))")
PSQL "update users set password_hash='$NEW', must_change_password=false where username='kh000001'" >/dev/null
echo "已临时改密，开始测"

TOK=$(curl -s -X POST https://tianlidl.cn/api/login -H 'Content-Type: application/json' \
  -d '{"username":"kh000001","password":"QaTest@20261211"}' | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
echo "登录 token 长度: ${#TOK}"
if [ -z "$TOK" ]; then echo "登录失败，直接恢复"; PSQL "update users set password_hash='$ORIG' where username='kh000001'" >/dev/null; exit 1; fi

H="Authorization: Bearer $TOK"
for U in "/api/orders" "/api/customers" "/api/statements" "/api/rebates" "/api/accounts" "/api/reports/summary"; do
  CODE=$(curl -s -o /tmp/x.json -w '%{http_code}' -H "$H" "https://tianlidl.cn$U")
  N=$(grep -o '"id"' /tmp/x.json | wc -l)
  echo "GET $U -> $CODE  记录数≈$N"
done
echo "--- 带他人条件 ---"
for U in "/api/orders?customer_id=1" "/api/customers?keyword=%E5%A4%A9%E6%B4%A5" "/api/statements?customer_id=1"; do
  CODE=$(curl -s -o /tmp/x.json -w '%{http_code}' -H "$H" "https://tianlidl.cn$U")
  N=$(grep -o '"id"' /tmp/x.json | wc -l)
  echo "GET $U -> $CODE  记录数≈$N"
done

PSQL "update users set password_hash='$ORIG' where username='kh000001'" >/dev/null
NOW=$(PSQL "select password_hash from users where username='kh000001'")
[ "$NOW" = "$ORIG" ] && echo "哈希已恢复：一致" || echo "警告：哈希未恢复"
