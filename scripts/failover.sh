#!/bin/bash
# 从库升主：在备机 39.107.100.193 上执行。
# 跑完只剩 DNS 切换和 80/443 放行两步手动操作。
set -e

OLD_PRIMARY=60.205.144.105

INREC=$(su postgres -c "psql -tAc 'select pg_is_in_recovery()'")
if [ "$INREC" != "t" ]; then
  echo "这台已经是主库，无需切换"
  exit 0
fi

echo "== 1. 停掉旧主库的应用，避免双写 =="
ssh -o StrictHostKeyChecking=accept-new "root@$OLD_PRIMARY" "systemctl stop crm; echo 旧主库应用已停" \
  || echo "警告：连不上旧主库，请手动确认 $OLD_PRIMARY 上的 crm 服务已停"

echo "== 2. 升主 =="
su postgres -c "pg_ctlcluster 18 main promote"
for i in $(seq 1 30); do
  R=$(su postgres -c "psql -tAc 'select pg_is_in_recovery()'")
  [ "$R" = "f" ] && break
  sleep 1
done
echo "状态: $(su postgres -c "psql -tAc \"select case when pg_is_in_recovery() then 'readonly' else 'writable' end\"")"

echo "== 3. 起应用 =="
systemctl enable --now crm
sleep 3
curl -s -o /dev/null -w "本机 API 状态码: %{http_code}\n" http://127.0.0.1:3000/api/me || true

echo
echo "== 4. 还需要手动两步 =="
echo "  DNS: tianlidl.cn 和 www 的 A 记录改成 39.107.100.193"
echo "  安全组: 放行 80 和 443"
