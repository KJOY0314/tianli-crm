#!/bin/bash
# 一次性演练脚本：在本机起第二个 PG 实例(5433)作从库，验证流复制与 promote
set -e
BASE=/var/lib/postgresql/18/repl_a
cat > "$BASE/pg_hba.conf" <<EOF
local all all trust
host  all all 127.0.0.1/32 trust
EOF
cat > "$BASE/postgresql.conf" <<EOF
port = 5433
data_directory = '$BASE'
hba_file = '$BASE/pg_hba.conf'
unix_socket_directories = '/tmp'
listen_addresses = '127.0.0.1'
wal_level = replica
max_wal_senders = 10
hot_standby = on
EOF
chown postgres:postgres "$BASE/postgresql.conf" "$BASE/pg_hba.conf"
su - postgres -c "/usr/lib/postgresql/18/bin/pg_ctl -D $BASE -l /tmp/replica.log -w start" >/dev/null 2>&1 || true
sleep 3
echo "只读备库: $(su - postgres -c "psql -p 5433 -tAc \"select pg_is_in_recovery()\"")"
echo "复制状态: $(su - postgres -c "psql -p 5433 -tAc \"select status||' from '||sender_host from pg_stat_wal_receiver\"")"

su - postgres -c "psql -d crm -tAc \"create table if not exists _repl_probe(k text, t timestamptz default now())\"" >/dev/null
su - postgres -c "psql -d crm -tAc \"insert into _repl_probe(k) values ('probe')\"" >/dev/null
sleep 2
echo "从库收到行数: $(su - postgres -c "psql -p 5433 -d crm -tAc \"select count(*) from _repl_probe\"")"

echo "--- 演练 promote ---"
su - postgres -c "/usr/lib/postgresql/18/bin/pg_ctl -D $BASE promote" 2>&1 | tail -1
sleep 2
echo "切换后是不是备库: $(su - postgres -c "psql -p 5433 -tAc \"select pg_is_in_recovery()\"")"
su - postgres -c "psql -p 5433 -d crm -tAc \"insert into _repl_probe(k) values ('after_promote')\"" >/dev/null
echo "新主可写，行数: $(su - postgres -c "psql -p 5433 -d crm -tAc \"select count(*) from _repl_probe\"")"
