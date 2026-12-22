#!/bin/bash
# one-command runner · ทั้งชุด: เปิดระบบ (พอร์ต 3450) → Playwright ใน docker → GIF → TEST-REPORT.md → ปิดระบบ
#   bash hw/test/e2e/run.sh                 # โหมดปกติ BUG_MODE=0 → hw/evidence/gif + hw/test/TEST-REPORT.md
#   BUG_MODE=1 bash hw/test/e2e/run.sh      # โหมดหาบั๊ก (D5) → hw/test/evidence/bughunt (ไม่ทับ GIF/รายงานหลัก)
#   KEEP_UP=1 ...                           # ไม่ปิดระบบตอนจบ
# ต้องมี Docker Desktop (host.docker.internal) · ไม่แตะพอร์ตอื่นนอกจาก 3450
set -u
export MSYS_NO_PATHCONV=1   # Git Bash บน Windows ห้ามแปลง path /out/... ที่ส่งเข้า container
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HW="$(cd "$HERE/../.." && pwd)"; APP="$HW/app"
export WEB_PORT=3450 BUG_MODE="${BUG_MODE:-0}" MOCK_DELAY_MS="${MOCK_DELAY_MS:-200}"
P=voc40b
DC="docker compose -p $P -f docker-compose.yml -f docker-compose.e2e.yml"
cd "$APP" || exit 2
[ -f .env ] || { cp .env.example .env; COPIED_ENV=1; }
if [ "$BUG_MODE" = "1" ]; then
  export E2E_OUT_HOST="$HW/test/evidence/bughunt"; export GIF_HOST="$HW/test/evidence/bughunt/gif"; MODE="BUG_MODE=1 (D5 bug hunt)"; REPORT=0
else
  export E2E_OUT_HOST="$HW/test/e2e/.out"; export GIF_HOST="$HW/evidence/gif"; MODE="AI_MODE=mock BUG_MODE=0"; REPORT=1
fi
mkdir -p "$E2E_OUT_HOST" "$GIF_HOST"; rm -rf "$E2E_OUT_HOST"/test-results* "$E2E_OUT_HOST"/results-*.json
cleanup() { [ "${KEEP_UP:-0}" = "1" ] || { $DC down -v >/dev/null 2>&1; docker compose -p $P down -v >/dev/null 2>&1; }; [ "${COPIED_ENV:-0}" = "1" ] && rm -f "$APP/.env"; }
trap cleanup EXIT
docker compose -p $P down -v >/dev/null 2>&1
echo "== เปิดระบบ ($MODE)"; docker compose -p $P up -d --build || exit 3
for i in $(seq 1 300); do curl -fs http://127.0.0.1:3450/api/health >/dev/null 2>&1 && break; sleep 2; done
curl -fs http://127.0.0.1:3450/api/health || { echo "health ไม่ผ่าน"; exit 3; }
echo; echo "== สร้าง image e2e"; $DC build e2e || exit 4
echo "== รันชุดหลัก"
$DC run --rm e2e bash in-container.sh main; RC1=$?
RC2=0
echo "== failover: หยุด mock-ai-1 รอ 10 วินาที"
docker compose -p $P stop mock-ai-1 >/dev/null && sleep 10
$DC run --rm e2e bash in-container.sh fo; RC2=$?
docker compose -p $P start mock-ai-1 >/dev/null
echo "== GIF"
if [ "$REPORT" = "1" ]; then
  $DC run --rm e2e node make-gifs.js /out/results-main.json /out/results-fo.json
  REPORT_MODE="$MODE" GIF_REL="../evidence/gif" node "$HERE/report.js" "$HW/test/TEST-REPORT.md" "$E2E_OUT_HOST/results-main.json" "$E2E_OUT_HOST/results-fo.json" 2>/dev/null \
    || $DC run --rm -e GIF_CHECK_DIR=/evidence/gif -e REPORT_MODE="$MODE" e2e node report.js /hw-test/TEST-REPORT.md /out/results-main.json /out/results-fo.json
else
  $DC run --rm e2e node make-gifs.js --only-failed /out/results-main.json /out/results-fo.json
  $DC run --rm -e GIF_CHECK_DIR=/evidence/gif -e GIF_REL=gif -e REPORT_MODE="$MODE" e2e node report.js /hw-test/evidence/bughunt/run-summary.md /out/results-main.json /out/results-fo.json
fi
echo "== ผล: main=$RC1 failover=$RC2 (0 = ผ่านทั้งหมด)"
[ "$RC1" = "0" ] && [ "$RC2" = "0" ]
