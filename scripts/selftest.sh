#!/bin/bash
# 在 60（主库）上跑：交付前自测，把所有能自动查的隐患一次扫出来
# 输出每行：等级 | 检查项 | 结论
set -u
SB=39.107.100.193
KEY=/root/.ssh/id_ed25519
P() { printf '%s | %s | %s\n' "$1" "$2" "$3"; }
Q() { su postgres -c "psql -d crm -tAc \"$1\"" 2>/dev/null | tr -d ' '; }

echo "### 一、服务与端口"
P 信息 应用 "$(systemctl is-active crm)"
P 信息 数据库 "$(systemctl is-active postgresql)"
P 信息 nginx "$(systemctl is-active nginx)"
P 信息 "监听端口" "$(ss -lntp 2>/dev/null | awk 'NR>1{print $4}' | grep -oE '[0-9]+$' | sort -un | tr '\n' ' ')"
P 严重 "数据库对外暴露" "$(ss -lntn | awk '$4 ~ /:5432$/ {split($4,a,":"); if (a[1]=="0.0.0.0" || a[1]=="[::]" || a[1]=="*") c++} END{print c+0}') 个通配监听"
P 中等 "应用监听" "$(ss -lntn | grep ':3000' | head -2 | tr '\n' ' ')"

echo "### 二、定时任务与失败单元"
P 严重 失败单元 "$(systemctl --failed --no-legend | awk '{print $1}' | tr '\n' ' ')"
P 信息 "定时器" "$(systemctl list-timers --all --no-legend 2>/dev/null | awk 'NF{print $NF}' | tr '\n' ' ')"
P 严重 "cron任务数" "$(crontab -l 2>/dev/null | grep -vc '^#')"

echo "### 三、备份与恢复"
P 严重 "近14天备份份数" "$(find /var/backups/crm -name 'crm_*.sql.gz' -mtime -14 | wc -l)"
P 严重 最新备份时间 "$(ls -t /var/backups/crm/crm_*.sql.gz 2>/dev/null | head -1 | xargs -r stat -c %y | cut -d. -f1)"
P 严重 最新备份校验 "$(ls -t /var/backups/crm/*.sha256 2>/dev/null | head -1 | xargs -r -I{} sh -c 'cd /var/backups/crm && sha256sum -c {} 2>&1 | tail -1')"
P 中等 "月度快照份数" "$(ls /var/backups/crm/monthly/crm_*.sql.gz 2>/dev/null | wc -l)"
P 严重 "恢复演练结论" "$(tail -1 /var/backups/crm/restore-test.log 2>/dev/null | cut -c1-90)"
P 严重 "异地备份最后成功" "$(grep '完成：' /var/log/crm-oss-backup.log 2>/dev/null | tail -1 | cut -c1-80)"

echo "### 四、双机与告警"
P 严重 "备库SSH" "$(timeout 8 ssh -o BatchMode=yes -o ConnectTimeout=5 -i $KEY root@$SB 'echo ok' 2>&1 | tail -1)"
P 严重 备库同步（心跳） "$(timeout 8 ssh -o BatchMode=yes -i $KEY root@$SB 'tail -1 /var/log/repl-lag.log' 2>&1 | tail -1)"
P 中等 "备库心跳" "$(timeout 8 ssh -o BatchMode=yes -i $KEY root@$SB 'tail -1 /var/log/repl-lag.log' 2>&1 | tail -1)"
P 中等 "备库告警日志字节" "$(timeout 8 ssh -o BatchMode=yes -i $KEY root@$SB 'wc -c < /root/alert.log' 2>&1 | tail -1)"

echo "### 五、证书与磁盘"
P 严重 "证书截止" "$(openssl x509 -in /etc/letsencrypt/live/tianlidl.cn/fullchain.pem -noout -enddate 2>/dev/null | cut -d= -f2)"
P 中等 "续期定时器" "$(systemctl list-timers 'certbot*' --all --no-legend 2>/dev/null | head -1 | awk '{print $1,$2,$3}')"
P 中等 "磁盘" "$(df -h / | awk 'NR==2{print $3" / "$2" ("$5")"}')"
P 中等 "内存" "$(free -m | awk 'NR==2{print $3"MB / "$2"MB"}')"
P 中等 "交换分区" "$(free -m | awk 'NR==3{print $2"MB"}')"

echo "### 六、数据质量"
P 严重 "客户数/订单数" "$(Q 'select count(*) from customers')/$(Q 'select count(*) from orders')"
P 严重 "订单金额与明细不一致" "$(Q 'select count(*) from (select o.id,o.total_amount,(select coalesce(sum(amount),0) from order_items i where i.order_id=o.id) s from orders o) t where abs(total_amount-s)>0.01')"
P 严重 "客户编码空或重复" "$(Q 'select count(*) from (select code from customers where code is null or code=chr(39)||chr(39) union all select code from customers group by code having count(*)>1) x')"
P 中等 "负数库存" "$(Q 'select count(*) from stock where quantity<0')"
P 中等 "孤儿订单明细" "$(Q 'select count(*) from order_items i left join orders o on o.id=i.order_id where o.id is null')"
P 中等 "客户账号数" "$(Q "select count(*) from users where role='客户'")"
P 中等 "账号未绑定客户" "$(Q 'select count(*) from users where role=chr(39)||chr(39)')"

echo "### 七、账号与权限"
P 信息 "内部账号数" "$(Q "select count(*) from users where role<>'客户'")"
P 中等 "待改密账号数" "$(Q "select count(*) from users where must_change_password")"

echo "### 八、日志里的异常"
P 中等 "应用错误条数(3天)" "$(grep -c 'level.*error' /root/.pm2/logs/*error.log 2>/dev/null | awk -F: '{s+=$2} END{print s+0}')"
P 中等 "nginx 5xx" "$(awk '$9 ~ /^5/ {c++} END{print c+0}' /var/log/nginx/access.log 2>/dev/null)"
P 信息 "日志占用" "$(du -sh /var/log 2>/dev/null | cut -f1)"
