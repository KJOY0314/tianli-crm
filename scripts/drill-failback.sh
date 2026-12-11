#!/bin/bash
# 在【主库 60.205.144.105】上执行：驱动一次「切换 → 回切」演练
# 用法：bash drill-failback.sh A|B|C|D
set -e
SB=39.107.100.193
KEY=/root/.ssh/id_ed25519
r39() { ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new -i $KEY root@$SB "$@"; }

case "$1" in
A)
  echo "== A1 跑 failover（备库升主）=="
  r39 'bash /root/failover.sh'
  echo "== A2 核对 =="
  r39 'su postgres -c "psql -tAc \"select pg_is_in_recovery()\""; systemctl is-active crm; curl -sk -o /dev/null -w "39 本机 %{http_code}\n" -H "Host: tianlidl.cn" https://127.0.0.1/app/'
  echo "--- 60 侧（应已停应用）---"
  systemctl is-active crm || true
  ;;
B)
  echo "== B1 跑 failback（原主库重做从库）=="
  r39 'bash /root/failback.sh'
  echo "== B2 核对 60 是否变从库 =="
  su postgres -c "psql -tAc \"select pg_is_in_recovery()\"" || true
  su postgres -c "psql -tAc \"select status from pg_stat_wal_receiver\"" || true
  ;;
C)
  echo "== C1 把 60 升回主库并起应用 =="
  su postgres -c "pg_ctlcluster 18 main promote"
  sleep 2
  echo "60 是否只读: $(su postgres -c "psql -tAc 'select pg_is_in_recovery()'")"
  systemctl enable --now crm
  sleep 3
  systemctl is-active crm
  curl -s -o /dev/null -w "60 本机 %{http_code}\n" -H "Host: tianlidl.cn" https://127.0.0.1/app/ -k
  curl -s -o /dev/null -w "现网 %{http_code}\n" https://tianlidl.cn/app/
  ;;
D)
  echo "== D1 让 39 重新做 60 的从库 =="
  r39 'systemctl stop crm; systemctl disable crm >/dev/null 2>&1 || true; systemctl stop postgresql'
  r39 '[ -d /var/lib/postgresql/18/main ] && mv /var/lib/postgresql/18/main /root/pgmain-before-back-$(date +%s)'
  r39 'install -d -o postgres -g postgres -m 700 /var/lib/postgresql/18/main'
  r39 'cat > /etc/systemd/system/pg-tunnel.service <<UNIT
[Unit]
Description=SSH tunnel back to primary 60
After=network-online.target
Wants=network-online.target
[Service]
ExecStart=/usr/bin/ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new -L 15499:127.0.0.1:5432 root@60.205.144.105
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable --now pg-tunnel; sleep 3; ss -lntp | grep -q 15499 && echo 隧道通 || echo 隧道没起来'
  echo "== D2 全量重建 =="
  r39 'su postgres -c "PGPASSWORD=Repl@Tianli2026crm pg_basebackup -h 127.0.0.1 -p 15499 -U replicator -D /var/lib/postgresql/18/main -R -X stream" 2>&1 | tail -2'
  r39 'systemctl start postgresql; sleep 5; su postgres -c "psql -tAc \"select pg_is_in_recovery()\""; su postgres -c "psql -tAc \"select status||\" | \"||coalesce(pg_wal_lsn_diff(pg_last_wal_receive_lsn(),pg_last_wal_replay_lsn())::text,\"0\") from pg_stat_wal_receiver\"" 2>/dev/null || su postgres -c "psql -tAc \"select status from pg_stat_wal_receiver\""'
  ;;
*)
  echo "用法: bash drill-failback.sh A|B|C|D"; exit 1;;
esac
