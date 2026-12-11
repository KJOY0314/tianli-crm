#!/bin/bash
# 在从库上跑：检查 WAL 接收与重放的差额（字节），不看"距上次事务多久"——系统空闲时那个数字天然很大。
LOG=/var/log/repl-lag.log
STATUS=$(su postgres -c "psql -tAc \"select status from pg_stat_wal_receiver\"" 2>/dev/null)
INREC=$(su postgres -c "psql -tAc 'select pg_is_in_recovery()'" 2>/dev/null)

if [ "$INREC" != "t" ]; then
  echo "$(date '+%F %T') 本机已是主库（promote 过），停止检查" >> "$LOG"
  exit 0
fi

if [ "$STATUS" != "streaming" ]; then
  echo "$(date '+%F %T') WAL 接收器状态=${STATUS:-空}，隧道或主库可能断了" >> "$LOG"
  exit 0
fi

GAP=$(su postgres -c "psql -tAc \"select greatest(coalesce(pg_wal_lsn_diff(pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn()),0),0)::bigint\"" 2>/dev/null)
if [ -n "$GAP" ] && [ "$GAP" -gt 67108864 ]; then
  echo "$(date '+%F %T') 重放落后 ${GAP} 字节（超 64MB）" >> "$LOG"
fi

# 每小时头 10 分钟写一条心跳，用来区分"没运行"和"运行正常"
MIN=$((10#$(date +%M)))
if [ "$MIN" -lt 10 ]; then
  echo "$(date '+%F %T') 正常，接收器 streaming，WAL 差额 ${GAP:-0} 字节" >> "$LOG"
fi
