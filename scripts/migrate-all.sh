#!/usr/bin/env bash
# ============================================================================
# migrate-all.sh —— 一条命令把天立 CRM 搬到新服务器
#
# 在【旧服务器】用 root 执行：
#   bash scripts/migrate-all.sh --new-host 1.2.3.4 --ssh-pass '新机root口令'
#   bash scripts/migrate-all.sh --new-host 1.2.3.4 --ssh-key /root/mig_key
#
# 它做的事（新机从干净系统开始，不需要人工登录新机）：
#   1 体检      旧机备份/磁盘/工具，新机系统版本/磁盘/端口
#   2 打包      数据库 + 上传文件 + 配置 + 代码 → 一个 tar.gz，带 sha256 校验
#   3 传输      打包件和代码送到新机
#   4 装环境    新机装 node/pg/nginx，建库、跑迁移、建管理员（deploy/setup.sh）
#   5 还原      数据、上传文件、nginx/systemd/cron 全部就位（restore-from-bundle.sh）
#   6 验证      五级验证：静态 → 接口契约 → 真实登录调业务接口 → 依赖 → 数据条数
#   7 报告      全绿才算成功；打印切换四步（域名 A 记录、证书、小程序后台、观察）
#
# 它【绝不】做的事：不停旧机服务、不改域名解析、不删旧机数据。切换是最后人为一步。
#
# 演练（不碰任何生产资源，在本机另起一套）：
#   bash scripts/migrate-all.sh --drill
# ============================================================================
set -euo pipefail

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SELF_DIR/.." && pwd)"

NEW_HOST=""; SSH_KEY=""; SSH_PASS=""; SSH_PORT=22
DOMAIN=""; ADMIN_PASS=""; BUNDLE_OUT="/root/migration"
DRILL=0; DRY_RUN=0; SKIP_BUNDLE=0; DRILL_CLEAN=0
VERIFY_USER=""; VERIFY_PASS=""

die() { echo "✗ $*" >&2; exit 1; }
step() { echo; echo "=== [$1/7] $2 ==="; }
ok()   { echo "  ✓ $*"; }
warn() { echo "  ! $*"; }

usage() {
  sed -n '2,25p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 0
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --new-host) NEW_HOST="$2"; shift 2 ;;
    --ssh-key)  SSH_KEY="$2"; shift 2 ;;
    --ssh-pass) SSH_PASS="$2"; shift 2 ;;
    --ssh-port) SSH_PORT="$2"; shift 2 ;;
    --domain)   DOMAIN="$2"; shift 2 ;;
    --admin-pass) ADMIN_PASS="$2"; shift 2 ;;
    --bundle-out) BUNDLE_OUT="$2"; shift 2 ;;
    --user) VERIFY_USER="$2"; shift 2 ;;
    --pass) VERIFY_PASS="$2"; shift 2 ;;
    --skip-bundle) SKIP_BUNDLE=1; shift ;;
    --drill) DRILL=1; shift ;;
    --drill-clean) DRILL=1; DRILL_CLEAN=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage ;;
    *) die "未知参数：$1（用 --help 看用法）" ;;
  esac
done

# ---------------------------------------------------------------- 演练模式参数
if [[ $DRILL -eq 1 ]]; then
  NEW_HOST="127.0.0.1"
  DOMAIN=""
  ADMIN_PASS="${ADMIN_PASS:-Drill@123456}"
  NEW_DIR="/tmp/mig-new"; NEW_PORT=3003; NEW_DB="crm_mig_test"; NEW_USER="crm_mig_test"
  SERVICE="crm-mig"
  echo "演练模式：本机另起一套（$NEW_DIR, 端口 $NEW_PORT, 库 $NEW_DB），不碰生产。"
else
  NEW_DIR="/var/www/crm"; NEW_PORT=3000; NEW_DB="crm"; NEW_USER="crm"
  SERVICE="crm"
fi

# 演练前的清场：上一轮演练会留下服务 / 库 / 目录，不清掉会撞端口
if [[ $DRILL_CLEAN -eq 1 ]]; then
  echo "清场上一轮演练：停服务 $SERVICE、删库 $NEW_DB、清目录 $NEW_DIR"
  systemctl stop "$SERVICE" 2>/dev/null || true
  systemctl disable "$SERVICE" 2>/dev/null || true
  rm -f "/etc/systemd/system/$SERVICE.service"
  systemctl daemon-reload 2>/dev/null || true
  OLD_PW=$(grep -m1 '^PGPASSWORD=' /var/www/crm/server/.env | cut -d= -f2-)
  PGPASSWORD="$OLD_PW" dropdb -h 127.0.0.1 -U crm --if-exists "$NEW_DB" 2>/dev/null || true
  PGPASSWORD="$OLD_PW" psql -h 127.0.0.1 -U crm -d postgres -qc "DROP ROLE IF EXISTS $NEW_USER" 2>/dev/null || true
  find "$NEW_DIR" -mindepth 1 -delete 2>/dev/null || true
  rmdir "$NEW_DIR" 2>/dev/null || true
fi

SHIP_DIR="/root/mig-ship"
BASE_URL="http://127.0.0.1:${NEW_PORT}"
[[ -n "$DOMAIN" ]] && BASE_URL="https://${DOMAIN}"

# ---------------------------------------------------------------- 远端执行封装
remote() {  # remote "<命令>"
  if [[ $DRILL -eq 1 ]]; then
    bash -c "$1"
  else
    if [[ -n "$SSH_KEY" ]]; then
      ssh -i "$SSH_KEY" -p "$SSH_PORT" -o StrictHostKeyChecking=no -o ConnectTimeout=10 "root@$NEW_HOST" "$1"
    else
      sshpass -p "$SSH_PASS" ssh -p "$SSH_PORT" -o StrictHostKeyChecking=no -o ConnectTimeout=10 \
        -o PreferredAuthentications=password -o PubkeyAuthentication=no "root@$NEW_HOST" "$1"
    fi
  fi
}

put() {  # put <本地文件> <远端路径>  —— 走 ssh 管道，大文件比 scp 稳（scp 传 70M 会被中途重置）
  if [[ $DRILL -eq 1 ]]; then
    cp "$1" "$2"
  else
    if [[ -n "$SSH_KEY" ]]; then
      cat "$1" | ssh -i "$SSH_KEY" -p "$SSH_PORT" -o StrictHostKeyChecking=no "root@$NEW_HOST" "cat > '$2'"
    else
      cat "$1" | sshpass -p "$SSH_PASS" ssh -p "$SSH_PORT" -o StrictHostKeyChecking=no \
        -o PreferredAuthentications=password -o PubkeyAuthentication=no "root@$NEW_HOST" "cat > '$2'"
    fi
  fi
}

# ============================================================ 1 体检
step 1 "体检（旧机与新机）"
[[ $(id -u) -eq 0 ]] || die "必须用 root 执行"
[[ -f /var/www/crm/server/.env ]] || die "找不到 /var/www/crm/server/.env —— 请在旧服务器上运行"
command -v pg_dump >/dev/null || die "缺少 pg_dump（postgresql-client）"
if [[ $DRILL -eq 0 ]]; then
  [[ -n "$NEW_HOST" ]] || die "缺少 --new-host（新服务器 IP）"
  command -v sshpass >/dev/null || { [[ -n "$SSH_KEY" ]] || die "用口令登录需要 sshpass：apt install -y sshpass"; }
fi
ok "旧机：$(lsb_release -ds 2>/dev/null || echo unknown)，$(df -h / | awk 'NR==2{print $4}') 可用磁盘"

NEED_MB=$(( $(du -sm /var/www/crm/uploads /var/www/crm/photo-inbox /var/backups/crm 2>/dev/null | awk '{s+=$1} END{print s+0}') * 2 ))
FREE_MB=$(df -m / | awk 'NR==2{print $4}')
(( FREE_MB > NEED_MB )) || die "旧机磁盘不足：需要约 ${NEED_MB}MB，可用 ${FREE_MB}MB"
ok "磁盘够用：打包预计 ${NEED_MB}MB，可用 ${FREE_MB}MB"

if ! pg_isready -h 127.0.0.1 -q; then die "本机 PostgreSQL 没在跑"; fi
ok "数据库在跑"

remote "true" >/dev/null 2>&1 || die "连不上新机 root@$NEW_HOST（检查 IP/口令/安全组 22 端口）"
ok "新机可连接"

REMOTE_OS=$(remote "lsb_release -ds 2>/dev/null || cat /etc/os-release | grep PRETTY_NAME | cut -d= -f2" || echo unknown)
REMOTE_FREE=$(remote "df -m / | awk 'NR==2{print \$4}'")
REMOTE_MEM=$(remote "free -m | awk '/Mem:/{print \$2}'")
ok "新机：$REMOTE_OS，内存 ${REMOTE_MEM}MB，磁盘可用 ${REMOTE_FREE}MB"
(( REMOTE_FREE > 4096 )) || die "新机磁盘不足 4G，请先扩容"

if remote "ss -lnt | grep -q ':${NEW_PORT} '"; then
  die "新机 ${NEW_PORT} 端口已被占用，请先确认上面跑的是什么"
fi
ok "新机 ${NEW_PORT} 端口空闲"

[[ $DRY_RUN -eq 1 ]] && { echo; echo "dry-run：体检全过，未做任何改动。"; exit 0; }

# ============================================================ 2 打包
step 2 "打包（数据库 + 文件 + 配置 + 代码）"
if [[ $SKIP_BUNDLE -eq 1 ]]; then
  BUNDLE=$(ls -1t "$BUNDLE_OUT"/crm-migration-*.tar.gz 2>/dev/null | head -1)
  [[ -n "$BUNDLE" ]] || die "--skip-bundle 但 $BUNDLE_OUT 下没有包"
  ok "复用现有包：$BUNDLE"
else
  bash "$REPO_DIR/scripts/make-migration-bundle.sh" --out "$BUNDLE_OUT" | tail -5
  BUNDLE=$(ls -1t "$BUNDLE_OUT"/crm-migration-*.tar.gz | head -1)
  ok "新包：$BUNDLE（$(du -h "$BUNDLE" | cut -f1)）"
fi
MANIFEST_SRC="$(dirname "$BUNDLE")/MANIFEST.txt"
[[ -f "$MANIFEST_SRC" ]] || MANIFEST_SRC="$(ls -1td "$BUNDLE_OUT"/bundle_* 2>/dev/null | head -1)/MANIFEST.txt"
[[ -f "$MANIFEST_SRC" ]] || die "找不到 MANIFEST.txt"

CODE_TGZ="$SHIP_DIR/crm-code.tar.gz"
mkdir -p "$SHIP_DIR"
tar czf "$CODE_TGZ" -C "$REPO_DIR" --exclude='./server/node_modules' --exclude='./docs/*.zip' --exclude='./.git' .
ok "代码包：$(du -h "$CODE_TGZ" | cut -f1)"

# ============================================================ 3 传输
step 3 "传输到新机"
remote "mkdir -p /root/mig-in"
put "$BUNDLE" "/root/mig-in/$(basename "$BUNDLE")"
put "$CODE_TGZ" "/root/mig-in/crm-code.tar.gz"
put "$MANIFEST_SRC" "/root/mig-in/MANIFEST.txt"
ok "已送达 /root/mig-in（$(du -sh "$SHIP_DIR" | cut -f1) 本地）"

# ============================================================ 4 装环境
step 4 "新机装环境（node / PostgreSQL / nginx / 建库 / 迁移）"
SETUP_ARGS="--dir $NEW_DIR --port $NEW_PORT --db $NEW_DB --db-user $NEW_USER --service-name $SERVICE --admin-pass '$ADMIN_PASS'"
if [[ $DRILL -eq 1 ]]; then
  SETUP_ARGS="$SETUP_ARGS --no-nginx --no-tls"
elif [[ -n "$DOMAIN" ]]; then
  SETUP_ARGS="$SETUP_ARGS --domain $DOMAIN"
else
  SETUP_ARGS="$SETUP_ARGS --no-nginx --no-tls"
  warn "没给 --domain：只装 node+pg，不配 nginx/证书（切换前需补域名）"
fi
remote "set -e; rm -rf /root/mig-in/src; mkdir -p /root/mig-in/src; tar xzf /root/mig-in/crm-code.tar.gz -C /root/mig-in/src; cd /root/mig-in/src; bash deploy/setup.sh $SETUP_ARGS" | tail -25
remote "systemctl is-active $SERVICE" | grep -q active || die "新机服务没起来：journalctl -u $SERVICE -n 50"
ok "服务 $SERVICE 在新机 active"

# ============================================================ 5 还原
step 5 "还原数据与配置"
RESTORE_ARGS="--bundle /root/mig-in/$(basename "$BUNDLE") --dir $NEW_DIR"
if [[ $DRILL -eq 1 ]]; then
  RESTORE_ARGS="$RESTORE_ARGS --skip-config --no-service"
fi
remote "set -e; cd /root/mig-in/src; bash scripts/restore-from-bundle.sh $RESTORE_ARGS" | tail -20

# ============================================================ 6 验证
step 6 "五级验证"
# 还原会把旧库的账号一起带过来，所以 L3 要用生产里的真实账号，不能用新环境刚建的管理员
VUSER="$VERIFY_USER"; VPASS="$VERIFY_PASS"
VFLAGS=""
[[ $DRILL -eq 1 ]] && VFLAGS="--node-only"
if [[ -z "$VPASS" ]]; then
  warn "没给 --user/--pass：跳过 L3（真实登录调业务接口）。还原后请用生产账号复跑一次："
  warn "  bash scripts/verify-migration.sh --base $BASE_URL --manifest MANIFEST.txt --user <账号> --pass <口令> $VFLAGS"
fi
VLOGIN=""
[[ -n "$VPASS" ]] && VLOGIN="--user '$VUSER' --pass '$VPASS'"
set +e
remote "cd /root/mig-in/src; bash scripts/verify-migration.sh --base $BASE_URL --manifest /root/mig-in/MANIFEST.txt $VLOGIN $VFLAGS" | tail -40
VERIFY_RC=$?
set -e

# ============================================================ 7 报告
step 7 "结果"
if [[ $VERIFY_RC -ne 0 ]]; then
  echo
  echo "✗ 验证没全过（退出码 $VERIFY_RC）。旧机没有被动过，生产仍在跑。"
  echo "  下一步：看上面标 ✗ 的那一行；日志 ssh root@$NEW_HOST 'journalctl -u $SERVICE -n 80'"
  exit 1
fi

echo
echo "✓ 新环境已就绪并验证通过：$BASE_URL"
echo
if [[ -z "$DOMAIN" ]]; then
  echo "注意：这次没给 --domain，新机的 nginx 与证书没配。切换前补一次："
  echo "  bash scripts/migrate-all.sh --new-host $NEW_HOST --domain 你的域名 --skip-bundle --admin-pass '<口令>' --user <账号> --pass <口令>"
  echo
fi
cat <<EOF
接下来只剩切换（10 分钟，旧机不动，随时可回滚）：

  1. 域名 A 记录从旧 IP 改到 $NEW_HOST（TTL 提前调成 300 秒）
  2. 新机签证书：   ssh root@$NEW_HOST 'certbot --nginx -d $DOMAIN'
  3. 小程序后台 → 开发管理 → 服务器域名：确认 request 合法域名（域名没变则跳过）
  4. 观察 30 分钟： curl -I https://$DOMAIN  →  200；打开 https://$DOMAIN/ops/ 看概览
  5. 确认无异常后，旧机停服：systemctl stop crm（保留 7 天只读，别删）

回滚：域名 A 记录改回旧 IP + 旧机 systemctl start crm，2 分钟内恢复。
EOF
