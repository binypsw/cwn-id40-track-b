#!/usr/bin/env bash
# สร้าง nginx.conf / nginx_c1.conf / nginx_c2.conf จากแม่แบบ serve/nginx.conf โดยแทนค่าด้วย sed (ไม่ฝัง API key)
#   ค่าจริงบนเครื่องเช่า (ค่าเริ่มต้น):  ./render_nginx.sh ~/hw/results/serving
#   ซ้อมใน Docker:  UP1=host.docker.internal:18001 UP2=host.docker.internal:18002 LOGDIR=/var/log/hw \
#                    KEYFILE=/etc/nginx/hw_key.conf ./render_nginx.sh <โฟลเดอร์ผลลัพธ์>
#   WRITE_KEYFILE=<พาธ>  เขียนไฟล์ include ที่มี map ของ Bearer จาก env AI_API_KEY (chmod 600 · ไม่พิมพ์ค่า key)
# c1 / c2 = เหมือน nginx.conf แต่เหลือ upstream ตัวแรกตัวเดียว (ถึงแม้เนื้อหาเหมือนกัน โจทย์ให้ส่งแยก 2 ไฟล์)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-$HERE}"
UP1="${UP1:-127.0.0.1:8001}"; UP2="${UP2:-127.0.0.1:8002}"; LISTEN="${LISTEN:-8080}"
LOGDIR="${LOGDIR:-/root/hw/results/serving}"; KEYFILE="${KEYFILE:-/etc/nginx/hw_key.conf}"
mkdir -p "$OUT"
sub() {
  sed -e "s#127\.0\.0\.1:8001#${UP1}#g" -e "s#127\.0\.0\.1:8002#${UP2}#g" -e "s#listen 8080;#listen ${LISTEN};#" \
      -e "s#/root/hw/results/serving#${LOGDIR}#g" -e "s#/etc/nginx/hw_key\.conf#${KEYFILE}#" "$HERE/nginx.conf"
}
sub > "$OUT/nginx.conf"
for c in c1 c2; do sub | grep -v -F "server ${UP2} " > "$OUT/nginx_${c}.conf"; done
echo "wrote $OUT/nginx.conf nginx_c1.conf nginx_c2.conf (upstream ${UP1} ${UP2} · listen ${LISTEN} · logs ${LOGDIR})"
if [ -n "${WRITE_KEYFILE:-}" ]; then
  : "${AI_API_KEY:?ต้องตั้ง env AI_API_KEY ก่อน}"
  umask 077
  # bucket 128: a 48-hex key + "Bearer " overflows the default map hash bucket (nginx: could not build map_hash)
  printf 'map_hash_bucket_size 128;\nmap $http_authorization $hw_key_ok { default 0; "Bearer %s" 1; }\n' "$AI_API_KEY" > "$WRITE_KEYFILE"
  echo "wrote key include $WRITE_KEYFILE (ไม่ commit ไฟล์นี้)"
fi
