#!/bin/bash
# 在 60 上跑：切换演练后的全量核对
KEY=/root/.ssh/id_ed25519
SB=39.107.100.193
echo "==== 60.205.144.105（应为：主库 + 应用 active）===="
echo "crm: $(systemctl is-active crm)  postgres: $(systemctl is-active postgresql)"
echo "只读? $(su postgres -c "psql -tAc 'select pg_is_in_recovery()'")"
echo "客户数: $(su postgres -c "psql -d crm -tAc 'select count(*) from customers'")"
echo "订单数: $(su postgres -c "psql -d crm -tAc 'select count(*) from orders'")"
curl -s -o /dev/null -w "现网 /app/ : %{http_code}\n" https://tianlidl.cn/app/
echo
echo "==== $SB（应为：从库 + streaming）===="
ssh -o BatchMode=yes -i $KEY root@$SB 'bash -s' <<'EOS'
echo "postgres: $(systemctl is-active postgresql)"
echo "只读? $(su postgres -c "psql -tAc 'select pg_is_in_recovery()'")"
echo "接收器: $(su postgres -c "psql -tAc 'select status from pg_stat_wal_receiver'")"
echo "差额: $(su postgres -c "psql -tAc 'select greatest(coalesce(pg_wal_lsn_diff(pg_last_wal_receive_lsn(),pg_last_wal_replay_lsn()),0),0)'") 字节"
echo "客户数: $(su postgres -c "psql -d crm -tAc 'select count(*) from customers'")"
echo "隧道: $(ss -lntp 2>/dev/null | grep -c 15499) 个监听"
EOS
