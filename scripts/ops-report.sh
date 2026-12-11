#!/bin/bash
# 天立 CRM 运维控制台：概览 / 月报 / 日志 / 备份
# 产物：/var/www/crm/ops/index.html（含标签页与下载链接）、/var/www/crm/ops/dl/*（可下载文件）、月报 md
# cron: */10 * * * * /root/ops-report.sh
set -u
umask 022

ENVF=/var/www/crm/server/.env
export PGPASSWORD="$(grep -m1 '^PGPASSWORD=' "$ENVF" | cut -d= -f2-)"
q() { psql -h 127.0.0.1 -U crm -d crm -tA -c "$1" 2>/dev/null | head -1; }

OPS=/var/www/crm/ops
DL="$OPS/dl"
BKDIR=/var/backups/crm
TS=$(date '+%Y-%m-%d %H:%M')
TODAY=$(date '+%Y%m%d')
YM=$(date '+%Y-%m')
mkdir -p "$DL"

esc() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

# ---------- 业务数据 ----------
n_cust=$(q "select count(*) from customers")
n_cust_new=$(q "select count(*) from customers where created_at > now() - interval '30 days'")
n_prod=$(q "select count(*) from products")
n_ord=$(q "select count(*) from orders")
n_ord_new=$(q "select count(*) from orders where created_at > now() - interval '30 days'")
n_items=$(q "select count(*) from order_items")
n_stock=$(q "select count(*) from stock")
n_pay=$(q "select count(*) from payments")
n_login=$(q "select count(*) from login_logs where created_at > now() - interval '30 days'")
n_audit=$(q "select count(*) from audit_logs where created_at > now() - interval '30 days'")
dbsize=$(q "select pg_size_pretty(pg_database_size('crm'))")
rows_all=$(q "select sum(n_live_tup) from pg_stat_user_tables")
amt_30d=$(q "select coalesce(to_char(sum(total_amount),'FM999,999,990.00'),'0') from orders where created_at > now() - interval '30 days' and status <> '已取消'")

m_cust=$(q "select count(*) from customers where created_at >= date_trunc('month',now())")
m_ord=$(q "select count(*) from orders where created_at >= date_trunc('month',now())")
m_amt=$(q "select coalesce(to_char(sum(total_amount),'FM999,999,990.00'),'0') from orders where created_at >= date_trunc('month',now()) and status <> '已取消'")
m_items=$(q "select count(*) from order_items i join orders o on o.id = i.order_id where o.created_at >= date_trunc('month',now())")
# ---------- 数据库压力（pg_stat_statements） ----------
CPU_CORES=$(nproc 2>/dev/null || echo 1)
LOAD1=$(cut -d' ' -f1 /proc/loadavg 2>/dev/null || echo 0)
CPU_PCT=$(awk -v l="$LOAD1" -v c="$CPU_CORES" 'BEGIN{printf "%.0f", (l/c)*100}')
db_conn_active=$(q "select count(*) from pg_stat_activity where datname='crm' and state='active'")
db_conn_total=$(q "select count(*) from pg_stat_activity where datname='crm'")
db_maxconn=$(q "show max_connections")
db_cache=$(q "select round(100.0*sum(blks_hit)/nullif(sum(blks_hit)+sum(blks_read),0),1) from pg_stat_database where datname='crm'")
db_slow=$(q "select count(*) from pg_stat_statements where mean_exec_time > 500 and calls > 0")
db_calls=$(q "select sum(calls) from pg_stat_statements")
db_top=$(psql -h 127.0.0.1 -U crm -d crm -tA -c "select left(regexp_replace(query, '[[:space:]]+', ' ', 'g'), 90) || '|' || calls || '|' || round(mean_exec_time::numeric, 1) || '|' || round(total_exec_time::numeric) from pg_stat_statements where calls > 0 and query !~* '(pg_stat_statements|pg_size_pretty|n_live_tup|pg_database_size|pg_stat_activity)' order by total_exec_time desc limit 5" 2>/dev/null \
  | while IFS='|' read -r sql_text c_calls c_mean c_total; do
      printf '<tr><td class="sql">%s</td><td class="num">%s</td><td class="num">%s ms</td><td class="num">%s ms</td></tr>' \
        "$(printf '%s' "$sql_text" | esc)" "$c_calls" "$c_mean" "$c_total"
    done)
cpu_cls=$([ "${CPU_PCT:-0}" -gt 60 ] && echo "warn" || echo "")
conn_cls=$([ "${db_conn_total:-0}" -gt 20 ] && echo "warn" || echo "")
slow_cls=$([ "${db_slow:-0}" -gt 0 ] && echo "warn" || echo "")
m_login=$(q "select count(*) from login_logs where created_at >= date_trunc('month',now())")

# ---------- 备份 ----------
bk_days=$(find "$BKDIR" -maxdepth 1 -name 'crm_*.sql.gz' -mtime -14 | wc -l)
bk_last=$(ls -1t "$BKDIR"/crm_*.sql.gz 2>/dev/null | head -1)
if [ -n "${bk_last:-}" ]; then
  bk_last_name=$(basename "$bk_last"); bk_last_size=$(du -h "$bk_last" | cut -f1)
  bk_last_time=$(date -r "$bk_last" '+%m-%d %H:%M')
else
  bk_last_name="无"; bk_last_size="-"; bk_last_time="-"
fi
sha_bad=0; sha_ok=0
for f in "$BKDIR"/crm_*.sql.gz; do
  [ -e "$f" ] || continue
  [ -f "$f.sha256" ] || continue
  if (cd "$BKDIR" && sha256sum -c --status "$(basename "$f").sha256" 2>/dev/null); then
    sha_ok=$((sha_ok+1)); else sha_bad=$((sha_bad+1)); fi
done
site_last=$(basename "$(ls -1t "$BKDIR"/site_*.tgz 2>/dev/null | head -1)" 2>/dev/null); [ -z "${site_last:-}" ] && site_last="无"
monthly_last=$(basename "$(ls -1t "$BKDIR"/monthly/crm_*.sql.gz 2>/dev/null | head -1)" 2>/dev/null); [ -z "${monthly_last:-}" ] && monthly_last="无"
monthly_cnt=$(find "$BKDIR/monthly" -name 'crm_*.sql.gz' 2>/dev/null | wc -l)
drill=$(tail -3 "$BKDIR/restore-test.log" 2>/dev/null | grep -v '^\s*$' | tail -1); [ -z "${drill:-}" ] && drill="暂无演练记录"

# ---------- 服务器 ----------
disk=$(df -h / | awk 'NR==2{print $3" / "$2" ("$5")"}')
memline=$(free -m | awk 'NR==2{print $3" / "$2" MB (可用 "$7" MB)"}')
swapline=$(free -m | awk 'NR==3{print $2" MB"}')
load=$(awk '{print $1", "$2", "$3}' /proc/loadavg)
uptime_d=$(awk '{printf "%d", $1/86400}' /proc/uptime)
cert_end=$(echo | openssl s_client -servername tianlidl.cn -connect 127.0.0.1:443 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
if [ -n "${cert_end:-}" ]; then cert_left=$(( ( $(date -d "$cert_end" +%s) - $(date +%s) ) / 86400 )); else cert_left="?"; fi
err30=$(journalctl -u crm -p err --since "30 days ago" --no-pager 2>/dev/null | grep -c . )
uploads=$(du -sh /var/www/crm/uploads 2>/dev/null | cut -f1)
svc=$(systemctl is-active crm)

# ---------- 判定 ----------
issues=""
[ "$svc" != "active" ] && issues="$issues<li>服务未运行（$svc）</li>"
[ "${bk_days:-0}" -lt 10 ] && issues="$issues<li>近 14 天备份只有 $bk_days 份（应接近 14）</li>"
[ "${sha_bad:-0}" -gt 0 ] && issues="$issues<li>有 $sha_bad 份备份校验未通过</li>"
[ "$(df --output=pcent / | tail -1 | tr -dc 0-9)" -ge 70 ] && issues="$issues<li>磁盘占用超过 70%</li>"
[ "${cert_left:-999}" != "?" ] && [ "${cert_left:-999}" -lt 20 ] && issues="$issues<li>证书 $cert_left 天后到期</li>"
[ -z "$issues" ] && issues="<li class='ok'>未发现异常</li>"
verdict="正常"; ok=1
echo "$issues" | grep -qv ">未发现异常<" && { verdict="需要注意"; ok=0; }


# ---------- 异地同步（OSS）最近一次成功 ----------
oss_line=$(journalctl -u crm-oss-backup.service --no-pager 2>/dev/null | grep "结束：" | tail -1)
if [ -n "$oss_line" ]; then
  oss_ts=$(echo "$oss_line" | cut -c1-15)
  oss_sec=$(( ( $(date +%s) - $(date -d "$oss_ts" +%s) ) / 3600 ))
  oss_state="正常（${oss_sec} 小时前）"
  [ "$oss_sec" -ge 36 ] && oss_state="异常（${oss_sec} 小时未成功）"
else
  oss_state="没有记录"
fi
if [ "${oss_sec:-0}" -ge 36 ]; then
  issues="$issues<li>异地备份 ${oss_sec} 小时没有成功（上次：${oss_ts:-无}）</li>"
  verdict="需要注意"; ok=0
fi

# ---------- 备库状态（走 SSH 读从库，连不上就标未知） ----------
SB_HOST=39.107.100.193
sb_info=$(timeout 8 ssh -o BatchMode=yes -o ConnectTimeout=5 -i /root/.ssh/id_ed25519 root@$SB_HOST \
  "su postgres -c \"psql -tAc \\\"select coalesce(status,'none'), greatest(coalesce(pg_wal_lsn_diff(pg_last_wal_receive_lsn(),pg_last_wal_replay_lsn()),0),0)::bigint, pg_is_in_recovery() from pg_stat_wal_receiver\\\"\"" 2>/dev/null | tail -1)
if [ -n "$sb_info" ]; then
  sb_state=$(echo "$sb_info" | cut -d'|' -f1)
  sb_gap=$(echo "$sb_info" | cut -d'|' -f2)
  sb_rec=$(echo "$sb_info" | cut -d'|' -f3)
  if [ "$sb_state" = "streaming" ]; then
    sb_text="同步中（差额 ${sb_gap:-0} 字节）"
  else
    sb_text="异常（接收器 ${sb_state:-无}）"
    issues="$issues<li>备库同步异常：接收器 $sb_state</li>"; verdict="需要注意"; ok=0
  fi
else
  sb_text="连不上"
  issues="$issues<li>备库连不上（SSH 不通或服务未运行）</li>"; verdict="需要注意"; ok=0
fi

# ---------- 日程：近 90 天到期项 ----------
calrows=""
add_cal(){
  local d="$1" what="$2" who="$3" left cls when
  left=$(( ( $(date -d "$d" +%s) - $(date -d "$(date +%F)" +%s) ) / 86400 ))
  [ "$left" -lt -14 ] && return 0
  cls=""; [ "$left" -le 30 ] && cls=" class=\"warn\""
  if [ "$left" -ge 0 ]; then when="$left 天后"; else when="已过期 $((0-left)) 天"; fi
  calrows="$calrows<tr$cls><td>$what</td><td>$d</td><td>$when</td><td>$who</td></tr>"
}
add_cal 2026-12-17 "旧机观察期满，可退订" "你"
add_cal 2027-01-05 "合同年度续签、尾款结算" "你"
add_cal 2027-03-02 "SSL 证书到期（certbot 自动续，看是否报错）" "自动"
add_cal 2027-06-30 "半年一次备份介质核对" "远程处理"
add_cal 2027-09-13 "旧云资源到期" "你"
add_cal 2027-11-13 "域名 tianlidl.cn 到期" "你"
add_cal 2027-12-09 "主库 ECS 到期（99 档每年只能续 1 次）" "你"
add_cal 2027-12-10 "备库 ECS 到期" "你"
[ -z "$calrows" ] && calrows="<tr><td colspan='4' class='muted'>90 天内没有到期项</td></tr>"

# ---------- 月报 ----------
cat > "$OPS/report-$TODAY.md" <<MD
# 天立 CRM 月报 $YM

生成时间：$TS
总体状态：$verdict

## 数据
- 客户 $n_cust（近 30 天新增 $n_cust_new）
- 商品 $n_prod，库存记录 $n_stock
- 订单 $n_ord（近 30 天 $n_ord_new 张，金额 $amt_30d），明细 $n_items
- 收款登记 $n_pay
- 数据库 $dbsize，全表 $rows_all 行

## 备份
- 近 14 天备份 $bk_days 份；最新 $bk_last_name（$bk_last_size，$bk_last_time）
- 校验通过 $sha_ok，失败 $sha_bad
- 站点程序备份最新：$site_last
- 月度快照 $monthly_cnt 份，最新 $monthly_last
- 最近演练：$drill

## 服务器
- 服务 $svc；磁盘 $disk；内存 $memline；swap $swapline
- 负载 $load；连续运行 $uptime_d 天；证书剩余 $cert_left 天；上传 $uploads

## 近 30 天
- 错误日志 $err30 条；登录 $n_login 次；审计 $n_audit 条

## 发现的问题
$(echo "$issues" | sed 's/<li[^>]*>/- /g; s|</li>||g')
MD

cat > "$OPS/report-$YM.md" <<MD
# 天立 CRM 月报 ${YM%%-*}年${YM#*-}月

统计区间：${YM}-01 至 $TS
总体状态：$verdict

## 本月业务
- 新增客户 $m_cust 家（累计 $n_cust 家）
- 订单 $m_ord 张，金额 $m_amt，明细 $m_items 行
- 登录 $m_login 次
- 收款登记 $n_pay 笔（收款功能未启用）

## 本月系统运行
- 服务 $svc；错误日志 $err30 条
- 数据库备份 $bk_days 份（近 14 天），校验通过 $sha_ok，失败 $sha_bad
- 最近恢复演练：$drill
- 磁盘 $disk；内存 $memline；证书剩余 $cert_left 天

## 需要关注
$(echo "$issues" | sed 's/<li[^>]*>/- /g; s|</li>||g')
MD

# ---------- 季度巡检报告（每季度首日 05:00 由 cron 调 --quarterly 生成） ----------
QM=$(date +%-m); QN=$(( (QM - 1) / 3 + 1 )); YQ="$(date +%Y)Q$QN"
if [ "${1:-}" = "--quarterly" ]; then
  qs=$(( (QN - 1) * 3 + 1 )); qe=$(( QN * 3 ))
  cat > "$OPS/report-$YQ.md" <<MD
# 天立 CRM 季度巡检 · $YQ

生成于 $TS　覆盖 $(date +%Y) 年 $qs–$qe 月

## 一、业务数据
- 客户累计 $n_cust 户，近 30 天新增 $n_cust_new 户
- 商品 $n_prod 个，库存记录 $n_stock 条
- 订单累计 $n_ord 张；近 30 天 $n_ord_new 张、金额 $amt_30d
- 本月新增客户 $m_cust 家、订单 $m_ord 张、明细 $m_items 行
- 数据库 $dbsize，全表 $rows_all 行

## 二、备份与恢复
- 近 14 天数据库备份 $bk_days 份；校验通过 $sha_ok，失败 $sha_bad
- 最近一次恢复演练：$drill
- 月度快照 $monthly_cnt 份，最新 $monthly_last

## 三、运行状况
- 服务 $svc；近 30 天错误日志 $err30 条
- 磁盘 $disk；内存 $memline；证书剩余 $cert_left 天
- 近 30 天登录 $n_login 次、审计操作 $n_audit 条
- 数据库缓存命中 ${db_cache}%，近 30 天活跃连接 $db_conn_active

## 四、本季需要处理
$(echo "$issues" | sed 's/<li[^>]*>/- /g; s|</li>||g')
MD
  cp -f "$OPS/report-$YQ.md" "$DL/report-$YQ.md" 2>/dev/null
  echo "quarterly report -> $OPS/report-$YQ.md"
fi

# ---------- 可下载文件 ----------
cp -f "$OPS/report-$TODAY.md" "$DL/report-$TODAY.md" 2>/dev/null
cp -f "$OPS/report-$YM.md" "$DL/report-$YM.md" 2>/dev/null
cp -f "$BKDIR/backup.log" "$DL/backup.log" 2>/dev/null
cp -f "$BKDIR/restore-test.log" "$DL/restore-drill.log" 2>/dev/null
tail -n 300 "$BKDIR/cron.log" > "$DL/cron.log" 2>/dev/null
journalctl -u crm -p err --since "30 days ago" --no-pager > "$DL/service-errors.log" 2>/dev/null
{
  echo "备份清单  生成于 $TS"
  echo "----------------------------------------"
  for f in $(ls -1t "$BKDIR"/crm_*.sql.gz 2>/dev/null | head -40); do
    printf '%s  %8s  %s\n' "$(date -r "$f" '+%Y-%m-%d %H:%M')" "$(du -h "$f" | cut -f1)" "$(basename "$f")"
  done
  echo "----------------------------------------"
  echo "站点程序备份："
  for f in $(ls -1t "$BKDIR"/site_*.tgz 2>/dev/null | head -20); do
    printf '%s  %8s  %s\n' "$(date -r "$f" '+%Y-%m-%d %H:%M')" "$(du -h "$f" | cut -f1)" "$(basename "$f")"
  done
  echo "----------------------------------------"
  echo "月度快照："
  for f in $(ls -1t "$BKDIR"/monthly/crm_*.sql.gz 2>/dev/null); do
    printf '%s  %8s  %s\n' "$(date -r "$f" '+%Y-%m-%d %H:%M')" "$(du -h "$f" | cut -f1)" "$(basename "$f")"
  done
} > "$DL/backup-list.txt"
chmod 644 "$OPS"/*.md "$DL"/* 2>/dev/null

# 用户信息表（内勤台账，与小程序同源）
export PGPASSWORD="$(grep -o "^PGPASSWORD=.*" /var/www/crm/server/.env | cut -d= -f2-)"
cat > /tmp/ops_userinfo.sql <<'SQL'
select u.username                 as "登录账号",
       u.name                     as "商户名称",
       coalesce(string_agg(c.name, ' / ' order by c.id), '')    as "关联公司",
       coalesce(string_agg(c.code, ' / ' order by c.id), '')    as "客商编码",
       coalesce(string_agg(coalesce(c.contact,''), ' / ' order by c.id), '') as "联系人",
       coalesce(string_agg(coalesce(c.phone,''), ' / ' order by c.id), '')   as "手机",
       case when u.must_change_password then '是' else '否' end as "首次改密待完成",
       to_char(u.created_at,'YYYY-MM-DD') as "开通日期"
from users u
left join customer_companies cc on cc.user_id = u.id
left join customers c on c.id = cc.customer_id
where u.role = '客户'
group by u.id
order by u.username
SQL
psql -h 127.0.0.1 -U crm -d crm --csv -f /tmp/ops_userinfo.sql > "$DL/user-info.csv" 2>>/tmp/ops_userinfo.err
if [ -s "$DL/user-info.csv" ]; then
  cp "$DL/user-info.csv" "$DL/user-info-$YM.csv"
fi

# 月报列表行
report_rows=""
for qf in $(ls -1t "$OPS"/report-20??Q?.md 2>/dev/null | head -8); do
  qb=$(basename "$qf")
  report_rows="$report_rows<tr><td>$qb<span class='tag'>季度巡检</span></td><td>$(date -r "$qf" '+%Y-%m-%d %H:%M')</td><td>$(du -h "$qf" | cut -f1)</td><td class='ops'><a href='dl/$qb' target='_blank'>查看</a><a href='dl/$qb' download>下载</a></td></tr>"
done
if [ -f "$OPS/report-$YM.md" ]; then
  report_rows="$report_rows<tr><td>report-$YM.md<span class='tag'>本月月报</span></td><td>$(date -r "$OPS/report-$YM.md" '+%Y-%m-%d %H:%M')</td><td>$(du -h "$OPS/report-$YM.md" | cut -f1)</td><td class='ops'><a href='dl/report-$YM.md' target='_blank'>查看</a><a href='dl/report-$YM.md' download>下载</a></td></tr>"
fi
for f in $(ls -1t "$OPS"/report-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].md 2>/dev/null | head -40); do
  b=$(basename "$f")
  report_rows="$report_rows<tr><td>$b</td><td>$(date -r "$f" '+%Y-%m-%d %H:%M')</td><td>$(du -h "$f" | cut -f1)</td><td class='ops'><a href='dl/$b' target='_blank'>查看</a><a href='dl/$b' download>下载</a></td></tr>"
done
[ -z "$report_rows" ] && report_rows="<tr><td colspan='4' class='empty'>暂无月报</td></tr>"

log_defs="backup.log|备份日志|dl/backup.log
cron.log|定时任务日志|dl/cron.log
restore-drill.log|恢复演练日志|dl/restore-drill.log
service-errors.log|服务错误日志（近 30 天）|dl/service-errors.log
backup-list.txt|备份清单|dl/backup-list.txt"
log_tabs=""; log_panes=""
i=0
while IFS='|' read -r fn label path; do
  i=$((i+1))
  cnt=$(wc -l < "$DL/$fn" 2>/dev/null || echo 0)
  log_tabs="$log_tabs<button class='lg' data-i='$i'$([ $i -eq 1 ] && echo " class-active")>$label</button>"
  case "$fn" in
    *.log) body=$(tail -n 200 "$DL/$fn" 2>/dev/null | tac | esc) ;;
    *)     body=$(tail -n 200 "$DL/$fn" 2>/dev/null | esc) ;;
  esac
  log_panes="$log_panes<div class='pane' id='pane-$i'><div class='pbar'><span>$label ｜ 共 $cnt 行，最新的 200 行，自上而下</span><a href='$path' download>下载全文</a></div><pre>$body</pre></div>"
done <<< "$log_defs"

cat > "$OPS/index.html" <<HTML
<!DOCTYPE html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>天立 CRM · 运维</title>
<style>
:root{--ink:#1d1d1f;--gray:#6e6e73;--bg:#f5f5f7;--line:#d2d2d7;--blue:#0071e3}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
.wrap{max-width:1000px;margin:0 auto;padding:44px 24px 72px}
h1{font-size:26px;font-weight:600;letter-spacing:-.02em;margin:0 0 6px}
.sub{color:var(--gray);font-size:13px;margin-bottom:24px}
.tabs{display:flex;gap:4px;background:#e8e8ed;padding:4px;border-radius:12px;margin-bottom:28px;overflow-x:auto}
.tabs button{flex:1;min-width:88px;border:0;background:transparent;padding:9px 14px;border-radius:9px;font:inherit;color:var(--ink);cursor:pointer;transition:all .3s cubic-bezier(.25,.1,.25,1)}
.tabs button:hover{background:#f0f0f4}
.tabs button.on{background:#fff;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.tabs button:active{transform:scale(.98)}
.view{display:none}.view.on{display:block}
h2{font-size:17px;font-weight:600;margin:30px 0 12px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(136px,1fr));gap:12px}
.card{background:#fff;border-radius:14px;padding:16px 18px}
.card .k{color:var(--gray);font-size:12px;margin-bottom:6px}
.card .v.warn{color:#c2410c}
.sql{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;color:#4b4b52;word-break:break-all}
.card .v{font-size:22px;font-weight:600;letter-spacing:-.01em}
.card .n{color:var(--gray);font-size:12px;margin-top:4px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden;font-size:14px}
th,td{text-align:left;padding:11px 16px;border-bottom:1px solid #f0f0f2;vertical-align:top}
th{color:var(--gray);font-weight:500;font-size:12px;background:#fafafa}
tr:last-child td{border-bottom:0}
td:first-child{width:30%}
tr.warn td{background:#fff8e6}
a{color:var(--blue);text-decoration:none}
a:hover{text-decoration:underline}
td.ops a{display:inline-block;margin-right:14px;font-size:13px;min-height:24px}
ul{margin:0;padding-left:20px}li{margin:4px 0}li.ok{color:var(--gray)}
.verdict{font-size:20px;font-weight:600}
.v-ok{color:var(--ink)}.v-warn{color:#c77700}
.logtabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.logtabs button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 15px;font:inherit;font-size:13px;cursor:pointer;transition:all .3s cubic-bezier(.25,.1,.25,1)}
.logtabs button:active{transform:scale(.97)}
.logtabs button.class-active{background:var(--ink);color:#fff;border-color:var(--ink)}
.pane{display:none}.pane.on{display:block}
.pbar{display:flex;justify-content:space-between;align-items:center;color:var(--gray);font-size:12px;background:#fff;border-radius:12px 12px 0 0;padding:10px 16px;border-bottom:1px solid #f0f0f2}
pre{margin:0;background:#fff;border-radius:0 0 12px 12px;padding:16px;font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-all;max-height:520px;overflow:auto;color:#333}
.empty{color:var(--gray);text-align:center;padding:26px}
.tag{display:inline-block;margin-left:8px;background:#e8f0fb;color:#0056b3;font-size:12px;padding:1px 8px;border-radius:999px;vertical-align:1px}
.foot{margin-top:36px;color:var(--gray);font-size:12px}
.refresh{border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 16px;font:inherit;font-size:13px;cursor:pointer;transition:all .3s cubic-bezier(.25,.1,.25,1)}
.refresh:hover{background:#fafafa}.refresh:active{transform:scale(.97)}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}
@media(max-width:560px){h1{font-size:22px}.wrap{padding:30px 16px 56px}td:first-child{width:auto}}
</style></head><body><div class="wrap">

<div class="head"><div>
<h1>天立 CRM · 运维</h1>
<div class="sub">数据更新于 $TS ｜ 每 10 分钟自动刷新</div>
</div><button class="refresh" onclick="location.reload()">刷新</button></div>

<div class="tabs">
  <button class="on" data-v="v1">概览</button>
  <button data-v="v2">月报</button>
  <button data-v="v3">日志</button>
  <button data-v="v4">备份</button>
</div>

<div class="view on" id="v1">
<p class="verdict $([ $ok -eq 1 ] && echo v-ok || echo v-warn)">$verdict</p>
<ul>$issues</ul>

<h2>近 90 天</h2>
<table><thead><tr><th>事项</th><th>日期</th><th>还剩</th><th>谁来做</th></tr></thead><tbody>$calrows</tbody></table>
<p class="muted">每日备份、每月 1 日恢复演练、每季巡检报告都由服务器自己跑，不在这张表里。</p>

<h2>双机</h2>
<table><thead><tr><th>项目</th><th>状态</th></tr></thead><tbody>
<tr><td>主库 60.205.144.105</td><td>本机，对外服务</td></tr>
<tr><td>备库 39.107.100.193</td><td>$sb_text</td></tr>
<tr><td>同步方式</td><td>PostgreSQL 流复制，经加密隧道，数据库端口不对公网开放</td></tr>
</tbody></table>

<h2>业务数据</h2>
<div class="cards">
  <div class="card"><div class="k">客户</div><div class="v">$n_cust</div><div class="n">近 30 天新增 $n_cust_new</div></div>
  <div class="card"><div class="k">商品</div><div class="v">$n_prod</div><div class="n">库存记录 $n_stock</div></div>
  <div class="card"><div class="k">订单</div><div class="v">$n_ord</div><div class="n">近 30 天 $n_ord_new 张</div></div>
  <div class="card"><div class="k">订单明细</div><div class="v">$n_items</div><div class="n">近 30 天金额 $amt_30d</div></div>
  <div class="card"><div class="k">收款登记</div><div class="v">$n_pay</div><div class="n">未启用时为 0</div></div>
  <div class="card"><div class="k">数据库</div><div class="v">$dbsize</div><div class="n">全表 $rows_all 行</div></div>
</div>

<h2>数据库压力</h2>
<div class="cards">
  <div class="card"><div class="k">主库 CPU</div><div class="v ${cpu_cls}">${CPU_PCT}%</div><div class="n">负载 ${LOAD1} / ${CPU_CORES} 核 · 超 60% 需关注</div></div>
  <div class="card"><div class="k">活跃连接</div><div class="v ${conn_cls}">${db_conn_active}</div><div class="n">当前 ${db_conn_total} / 上限 ${db_maxconn} · 超 20 需关注</div></div>
  <div class="card"><div class="k">慢查询</div><div class="v ${slow_cls}">${db_slow}</div><div class="n">平均耗时超 500ms 的语句数</div></div>
  <div class="card"><div class="k">缓存命中</div><div class="v">${db_cache}%</div><div class="n">低于 95% 说明内存不够</div></div>
  <div class="card"><div class="k">累计调用</div><div class="v">${db_calls}</div><div class="n">统计自上次重启</div></div>
</div>
<table>
<tr><th>最耗时的 5 条 SQL</th><th class="num">调用</th><th class="num">平均</th><th class="num">总耗时</th></tr>
${db_top}
</table>

<h2>服务器</h2>
<table>
<tr><th>项目</th><th>当前</th></tr>
<tr><td>服务状态</td><td>$svc</td></tr>
<tr><td>磁盘</td><td>$disk</td></tr>
<tr><td>内存</td><td>$memline</td></tr>
<tr><td>交换分区</td><td>$swapline</td></tr>
<tr><td>负载（1/5/15 分钟）</td><td>$load</td></tr>
<tr><td>已连续运行</td><td>$uptime_d 天</td></tr>
<tr><td>HTTPS 证书剩余</td><td>$cert_left 天</td></tr>
<tr><td>上传文件</td><td>$uploads</td></tr>
<tr><td>近 30 天错误日志</td><td>$err30 条</td></tr>
<tr><td>近 30 天登录 / 审计</td><td>$n_login 次 / $n_audit 条</td></tr>
</table>
</div>

<div class="view" id="v2">
<h2>月报</h2>
<table>
<tr><th>文件</th><th>生成时间</th><th>大小</th><th>操作</th></tr>
$report_rows
</table>
<p class="foot">「本月月报」按月累计，月底定稿；下面每天一份当日快照，保留 40 天。点「下载」得到 Markdown 文本，可直接粘进 Word 或微信。</p>
</div>

<div class="view" id="v3">
<h2>日志</h2>
<div class="logtabs">$log_tabs</div>
$log_panes
<p class="foot">页面只显示每个文件最后 200 行；要完整内容点「下载全文」。日志里含用户名、文件路径，不含密码。</p>
</div>

<div class="view" id="v4">
<h2>备份</h2>
<table>
<tr><th>项目</th><th>状态</th></tr>
<tr><td>近 14 天数据库备份</td><td>$bk_days 份</td></tr>
<tr><td>最新一份</td><td>$bk_last_name ｜ $bk_last_size ｜ $bk_last_time</td></tr>
<tr><td>校验结果</td><td>通过 $sha_ok ｜ 失败 $sha_bad</td></tr>
<tr><td>最新站点程序备份</td><td>$site_last</td></tr>
<tr><td>异地同步（阿里云 OSS）</td><td>$oss_state</td></tr>
<tr><td>月度快照</td><td>$monthly_cnt 份，最新 $monthly_last</td></tr>
<tr><td>最近一次恢复演练</td><td>$drill</td></tr>
</table>
<h2>清单</h2>
<div class="pbar"><span>最近 40 份数据库备份、20 份站点备份、全部月度快照</span><a href="dl/backup-list.txt" download>下载清单</a></div>
<div class="pbar"><span>用户信息表（客户账号台账，与小程序同源，每 10 分钟刷新）</span><a href="dl/user-info.csv" download>下载 user-info.csv</a></div>
<pre>$(cat "$DL/backup-list.txt" | esc)</pre>
<p class="foot">备份文件本身不提供下载：里面是全部客户与订单数据，只在服务器与阿里云各存一份。需要恢复时由服务方操作，走每月演练验证过的流程。</p>
</div>

<div class="foot">本页每 10 分钟由服务器重新生成。所有数据只统计，不含客户明细。</div>
</div>
<script>
document.querySelectorAll('.tabs button').forEach(function(b){
  b.addEventListener('click',function(){
    document.querySelectorAll('.tabs button').forEach(function(x){x.classList.remove('on')});
    document.querySelectorAll('.view').forEach(function(x){x.classList.remove('on')});
    b.classList.add('on');
    document.getElementById(b.dataset.v).classList.add('on');
    window.scrollTo({top:0,behavior:'smooth'});
  });
});
document.querySelectorAll('.logtabs button').forEach(function(b){
  b.addEventListener('click',function(){
    document.querySelectorAll('.logtabs button').forEach(function(x){x.classList.remove('class-active')});
    document.querySelectorAll('.pane').forEach(function(x){x.classList.remove('on')});
    b.classList.add('class-active');
    document.getElementById('pane-'+b.dataset.i).classList.add('on');
  });
});
var first=document.querySelector('.pane'); if(first) first.classList.add('on');
var lb=document.querySelector('.logtabs button'); if(lb) lb.classList.add('class-active');
</script>
</body></html>
HTML

chmod 644 "$OPS/index.html"
find "$OPS" -maxdepth 1 -name 'report-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].md' -mtime +60 -delete
find "$DL" -maxdepth 1 -name 'report-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].md' -mtime +60 -delete
find "$OPS" -maxdepth 1 -name 'report-20??-??.md' -mtime +400 -delete
find "$DL" -maxdepth 1 -name 'report-20??-??.md' -mtime +400 -delete
find "$OPS" -maxdepth 1 -name 'report-20??Q?.md' -mtime +760 -delete
find "$DL" -maxdepth 1 -name 'report-20??Q?.md' -mtime +760 -delete
echo "ok $TS status=$verdict"
