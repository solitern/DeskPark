#!/usr/bin/env bash
# 把 journald 里的闲亭日志按月导出成 logs/deskpark-YYYY-MM.log。
# 日志先落在宿主机的 journald（见 docker-compose.yml 的 logging 配置），
# 所以重建容器不会丢；这个脚本只是定期把某个月导成便于 grep / 备份的纯文本。
#
#   ./deploy/archive-logs.sh              # 归档上个月（每月 1 号跑一次即可）
#   ./deploy/archive-logs.sh 2026-11      # 归档指定月份
#   ./deploy/archive-logs.sh --all        # 把最近 KEEP_MONTHS 个月都重新导一遍
#
# 环境变量：KEEP_MONTHS（默认 24，导出时顺带删除更早的月度文件）
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p logs

TAG=${LOG_TAG:-deskpark}
KEEP_MONTHS=${KEEP_MONTHS:-24}

command -v journalctl >/dev/null || {
  echo "找不到 journalctl：日志驱动 journald 需要 systemd 宿主机" >&2
  exit 1
}

# 导出某个月（YYYY-MM），已存在则整月重写，因此重复执行是安全的
export_month() {
  local ym=$1 start end out tmp
  [[ $ym =~ ^[0-9]{4}-(0[1-9]|1[0-2])$ ]] || {
    echo "月份格式应为 YYYY-MM：$ym" >&2
    return 1
  }
  start="$ym-01"
  # 下月 1 号 00:00:00 的前一秒，避免和相邻月份重复
  end=$(date -d "$start +1 month -1 second" '+%Y-%m-%d %H:%M:%S')
  out="logs/deskpark-$ym.log"
  tmp="$out.tmp"

  journalctl CONTAINER_TAG="$TAG" --since "$start 00:00:00" --until "$end" \
    -o cat --no-pager >"$tmp" 2>/dev/null || true

  if [ -s "$tmp" ]; then
    mv "$tmp" "$out"
    echo "已导出 $out（$(wc -l <"$out") 行）"
  else
    rm -f "$tmp"
    echo "该月在 journald 中没有日志：$ym"
  fi
}

prune() {
  local cutoff f ym
  cutoff=$(date -d "$(date +%Y-%m-01) -$KEEP_MONTHS month" +%Y-%m)
  for f in logs/deskpark-*.log; do
    [ -e "$f" ] || continue
    ym=${f#logs/deskpark-}
    ym=${ym%.log}
    [[ $ym =~ ^[0-9]{4}-[0-9]{2}$ ]] || continue
    if [[ $ym < $cutoff ]]; then
      rm -f "$f"
      echo "已删除超过 $KEEP_MONTHS 个月的日志：$f"
    fi
  done
}

case ${1:-} in
  --all)
    for i in $(seq 0 "$KEEP_MONTHS"); do
      export_month "$(date -d "$(date +%Y-%m-01) -$i month" +%Y-%m)"
    done
    ;;
  '')
    export_month "$(date -d "$(date +%Y-%m-01) -1 month" +%Y-%m)"
    ;;
  *)
    export_month "$1"
    ;;
esac

prune
