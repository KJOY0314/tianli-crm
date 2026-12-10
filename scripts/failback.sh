#!/bin/bash
# 回切：把原来的主库重新变回从库。
# 前提：已在 39.107.100.193 上跑过 failover.sh，DNS 已指向它。
# 在【当前主库 39.107.100.193】上执行本脚本。
# 未实测：只有真正切过一次之后才用得上，演练里没跑过这条路径。
set -e

TARGET=60.205.144.105      # 要变回从库的那台
REPL_PASS='Repl@Tianli2026crm'

echo "== 0. 确认本机是主库 =="
INREC=$(su postgres -c "psql -tAc 'select pg_is_in_recovery()'")
[ "$INREC" = "f" ] || { echo "本机是从库，回切要在当前主库上执行"; exit 1; }

echo "== 1. 给对端开一条回连隧道：对端 15499 -> 本机 5432 =="
# 前提：本机 /root/.ssh/authorized_keys 里已有对端的公钥（failover 时已互加）
if ! grep -q "$(ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new root@$TARGET 'cat /root/.ssh/id_ed25519.pub' 2>/dev/null)" /root/.ssh/authorized_keys 2>/dev/null; then
  echo "对端公钥不在本机 authorized_keys，请先互加公钥（见文档）"
  exit 1
fi

echo "== 2. 对端：停应用、停库、旧目录改名、建隧道配置 =="
ssh -o StrictHostKeyChecking=accept-new "root@$TARGET" '
  systemctl stop crm 2>/dev/null || true
  systemctl disable crm >/dev/null 2>&1 || true
  systemctl stop postgresql
  [ -d /var/lib/postgresql/18/main ] && mv /var/lib/postgresql/18/main /root/pgmain-before-failback-$(date +%s)
  install -d -o postgres -g postgres -m 700 /var/lib/postgresql/18/main
  cat > /etc/systemd/system/pg-tunnel.service <<UNIT
[Unit]
Description=SSH tunnel back to current primary
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new -L 15499:127.0.0.1:5432 root@39.107.100.193
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable --now pg-tunnel
  sleep 3
  ss -lntp | grep 15499 || echo "隧道没起来"
'

echo "== 3. 对端重新做一次全量 =="
ssh "root@$TARGET" "su postgres -c \"PGPASSWORD='$REPL_PASS' pg_basebackup -h 127.0.0.1 -p 15499 -U replicator -D /var/lib/postgresql/18/main -R -X stream\" 2>&1 | tail -2"

echo "== 4. 对端起库，确认变成从库 =="
ssh "root@$TARGET" '
  systemctl start postgresql
  sleep 4
  echo "从库状态: $(su postgres -c "psql -tAc "select pg_is_in_recovery()"")"
  echo "接收器: $(su postgres -c "psql -tAc "select status from pg_stat_wal_receiver"")"
'

echo
echo "完成。DNS 仍指向 39.107.100.193。若要把流量交回 60.205.144.105，"
echo "请把两条 A 记录改回去，并在本机执行：systemctl stop crm"
