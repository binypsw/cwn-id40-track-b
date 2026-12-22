#!/usr/bin/env bash
# โครงสคริปต์รันทั้งงานบนเครื่องเช่า · แต่ละ stage เขียน ~/hw/PHASE ก่อนทำงาน (ตรงกับ recorder.py) · ยังไม่เคยรันบน GPU จริง
#   bash run_all_remote.sh <stage>    stage = setup | bench | train | eval | serve | load | failover | teardown
# ต้องมีก่อน: recorder เปิดอยู่แล้ว (RUNBOOK ข้อ 2) · export AI_API_KEY (สุ่มเอง: openssl rand -hex 24) · ไฟล์ ~/hw/hidden_eval/ และ
#            ~/hw/results/quality/manifest.csv ที่ scp ขึ้นมา · ห้าม curl เข้า NGINX โดยไม่มี key ระหว่างรันจริง (บรรทัด 401 ไม่มี upstream ในล็อก)
# stage load รัน c1 -> c2 -> c3 ต่อเนื่อง (ต้องทำ failover ต่อทันที เพราะใช้ความจุของ c3)
set -euo pipefail
HWDIR="${HW_DIR:-$HOME/hw}"
AI="$HWDIR/app/ai"
RES="$HWDIR/results"
SRV="$RES/serving"
export WISESIGHT_DIR="${WISESIGHT_DIR:-$HWDIR/data/wisesight}"
BASE="${BASE_MODEL:-Qwen/Qwen3-4B-Instruct-2507}"
NG="http://127.0.0.1:8080"
phase() { echo "$1" > "$HWDIR/PHASE"; echo "[$(date -u +%FT%TZ)] phase=$1"; }
need_key() { : "${AI_API_KEY:?ต้อง export AI_API_KEY}"; }
gpu_free_check() {  # ก่อนเทรน: GPU ทั้ง 2 ใบต้องว่าง (< 1,000 MiB) · ถ้ามี VLLM::EngineCore ค้างให้ฆ่ากลุ่ม replica ก่อน แล้วตรวจซ้ำ · ยังไม่ว่าง = หยุด (ก่อนเข้า phase train)
  local bad
  for attempt in 1 2; do
    bad=$(nvidia-smi --query-gpu=index,memory.used --format=csv,noheader,nounits | awk -F', *' '$2 >= 1000 {printf "gpu%s=%s MiB ", $1, $2}')
    [ -z "$bad" ] && { echo "GPU ว่างทั้ง 2 ใบ"; return 0; }
    echo "WARN: GPU ไม่ว่าง ($bad) · ฆ่า replica vLLM ที่ค้าง (ครั้งที่ $attempt)"
    bash "$AI/serve/stop_replica.sh" 0 || true; bash "$AI/serve/stop_replica.sh" 1 || true
  done
  nvidia-smi; echo "ALERT: GPU ยังไม่ว่าง ($bad) · ดู nvidia-smi --query-compute-apps=pid,used_memory --format=csv แล้ว kill เอง ก่อนเทรน" >&2; return 1
}

render_nginx() {   # ครั้งเดียวก่อนเปิด NGINX ครั้งแรก (ช่วง eval)
  mkdir -p "$SRV"
  WRITE_KEYFILE=/etc/nginx/hw_key.conf bash "$AI/serve/render_nginx.sh" "$SRV"
  nginx -t -c "$SRV/nginx.conf"
}
nginx_use() {      # nginx_use nginx.conf|nginx_c1.conf|nginx_c2.conf  (ล็อกไฟล์เดิมต่อเนื่อง: nginx เปิดไฟล์แบบ append)
  [ -f /run/nginx.pid ] && nginx -s stop -c "$SRV/nginx.conf" || true
  sleep 1
  nginx -c "$SRV/$1"
  sleep 1
  curl -s -o /dev/null -m 5 "$NG/v1/models" -H "Authorization: Bearer $AI_API_KEY" && echo "nginx ($1) พร้อม" || echo "WARN: nginx ($1) ไม่ตอบ"
}

stage="${1:?stage}"
case "$stage" in
setup)
  phase setup; bash "$AI/setup_remote.sh" ;;
bench)   # วัดความเร็ว/หน่วยความจำ ~1–2 นาที ก่อนตัดสินใจ config (ไม่ใช่ช่วงที่ต้องบันทึกหลักฐาน แต่ยังอยู่ใน phase setup)
  phase setup
  torchrun --nproc_per_node 2 "$AI/train/train_qwen.py" --bench-only --out /tmp/bench "${@:2}" ;;
train)
  gpu_free_check                      # ก่อนเปลี่ยน phase: เวลาที่เสียไปกับการเคลียร์ GPU ต้องไม่นับในช่วง train (≤ 60 นาที)
  [ -f "$RES/train/prompt.md" ] && [ -f "$RES/train/split.json" ] || { echo "ไม่พบ results/train/prompt.md หรือ split.json (ต้องรัน setup ก่อน)" >&2; exit 1; }
  phase train
  set +e
  torchrun --nproc_per_node 2 "$AI/train/train_qwen.py" --out "$RES/train" "${@:2}" 2>&1 | tee "$HWDIR/run/train_stdout.log"
  rc=${PIPESTATUS[0]}
  set -e
  phase eval   # ออกจากช่วง train ทันทีที่สคริปต์เทรนจบ (สำเร็จหรือล้ม) · K5 วัดตามไฟล์ PHASE ไม่ใช่ตามสคริปต์ · ช่วง train ต้อง ≤ 60 นาที
  ls -la "$RES/train" "$RES/train/weights" || true
  [ "$rc" -eq 0 ] || { echo "ALERT: เทรนล้มเหลว rc=$rc" >&2; exit "$rc"; } ;;
eval)
  phase eval; need_key
  [ -f "$SRV/nginx.conf" ] || render_nginx
  bash "$AI/serve/launch_vllm_2gpu.sh" c3          # เปิด 2 replica (8001 / 8002) พร้อม base + adapter voc
  nginx_use nginx.conf
  mkdir -p "$RES/quality"
  # 1) validation 800 แถว (M3) ทั้ง baseline และ trained  2) hidden_eval 200 รายการ (C2) ทั้ง baseline และ trained
  for m in baseline trained; do
    python3 "$AI/eval/run_eval.py" --model $m --val --split-json "$RES/train/split.json" --base "$NG" --out "$RES/train/val_predictions_$m.jsonl"
  done
  cat "$RES/train/val_predictions_baseline.jsonl" "$RES/train/val_predictions_trained.jsonl" > "$RES/train/val_predictions.jsonl"   # 1 ไฟล์ แยกด้วยช่อง model
  python3 "$AI/eval/run_eval.py" --model baseline --base "$NG" --hidden-dir "$HWDIR/hidden_eval" --manifest "$RES/quality/manifest.csv" --out "$RES/quality/baseline_predictions.jsonl"
  python3 "$AI/eval/run_eval.py" --model trained  --base "$NG" --hidden-dir "$HWDIR/hidden_eval" --manifest "$RES/quality/manifest.csv" --out "$RES/quality/predictions.jsonl"
  python3 "$AI/eval/check_evidence.py" --access-log "$SRV/nginx_access.log" --predictions "$RES/quality/baseline_predictions.jsonl" "$RES/quality/predictions.jsonl" --manifest "$RES/quality/manifest.csv" ;;
serve)
  phase serve
  echo "ตอนนี้: เปิด SSH tunnel จากเครื่องเรา (ssh -L 18080:127.0.0.1:8080 ...) ต่อเว็บ AI_MODE=gpu แล้วส่ง 10 รายการแรกของ ORDER ผ่านเว็บ (ขั้น C1)"
  echo "อัด gpu-e2e.gif บนเครื่องเรา · ตรวจ /telemetry เห็น upstream 2 กลุ่ม up · request_id ของรายการในฉากต้องพบใน nginx_access.log" ;;
load)
  phase load; need_key
  for c in c1 c2; do
    bash "$AI/serve/launch_vllm_2gpu.sh" $c        # c1: --max-num-seqs 1 · c2: 256 (GPU 0) · replica GPU 1 ยังรันอยู่ (ไม่ถูกนับ เพราะ nginx_$c ชี้ 8001 ตัวเดียว)
    nginx_use nginx_$c.conf
    python3 "$AI/loadgen/run_loadgen.py" --config $c --base "$NG" --out-dir "$SRV" --hidden-dir "$HWDIR/hidden_eval" --manifest "$RES/quality/manifest.csv"
  done
  bash "$AI/serve/launch_vllm_2gpu.sh" c3
  nginx_use nginx.conf
  python3 "$AI/loadgen/run_loadgen.py" --config c3 --base "$NG" --out-dir "$SRV" --hidden-dir "$HWDIR/hidden_eval" --manifest "$RES/quality/manifest.csv"
  echo "ความจุ c3 ดูที่ $SRV/summary_c3.part.json -> ใช้เป็น --capacity-c3 ใน stage failover" ;;
failover)
  phase failover; need_key
  CAP="${2:?ใส่ความจุของ c3: bash run_all_remote.sh failover <capacity_c3>}"
  python3 "$AI/loadgen/run_loadgen.py" --config failover --capacity-c3 "$CAP" --base "$NG" --out-dir "$SRV" \
    --hidden-dir "$HWDIR/hidden_eval" --manifest "$RES/quality/manifest.csv" --kill-cmd "bash $AI/serve/stop_replica.sh 1"
  python3 "$AI/loadgen/run_loadgen.py" --merge --out-dir "$SRV"
  python3 "$AI/loadgen/check_summary.py" --out-dir "$SRV"
  python3 "$AI/eval/check_evidence.py" --access-log "$SRV/nginx_access.log" --loadgen "$SRV/loadgen_raw.jsonl"   # K7 ของ loadgen_raw (1:1 กับ nginx_access.log)
  grep -c -E "Connection refused|connect\(\) failed" "$SRV/nginx_error.log" || echo "ALERT: ไม่พบบรรทัด connect() failed ใน nginx_error.log (K11)" ;;
teardown)
  phase teardown
  nginx -s stop -c "$SRV/nginx.conf" 2>/dev/null || true
  # K5: asset ของ Release ต้องอยู่ใต้ results/ ก่อนเข้า teardown และ sha256 ต้องเคยปรากฏใน heartbeat (recorder ตรวจ sha ของไฟล์ใต้ --watch)
  W="$RES/train/weights/adapter.tar.gz"
  if [ -f "$W" ]; then
    h=$(sha256sum "$W" | cut -d' ' -f1); echo "adapter.tar.gz sha256=$h"
    grep -q "$h" "$RES/train/model-card.json" && echo "ok: ตรง model-card.json" || echo "ALERT: sha256 ไม่ตรง model-card.json"
    hb=$(ls "$HOME"/evidence/evidence/live/heartbeat.jsonl 2>/dev/null || true)
    [ -n "$hb" ] && { grep -q "$h" "$hb" && echo "ok: sha256 ปรากฏใน heartbeat" || echo "ALERT: sha256 ยังไม่อยู่ใน heartbeat (รอ 60 วินาทีแล้วลองใหม่)"; }
  else
    echo "ALERT: ไม่พบ $W (K5)"
  fi
  # nginx.conf ที่ commit ต้องไม่มี key: ไฟล์ key อยู่ที่ /etc/nginx/hw_key.conf (ไม่อยู่ใต้ results/)
  grep -l "Bearer" "$SRV"/*.conf 2>/dev/null && echo "ALERT: พบ Bearer ในไฟล์ .conf ใต้ results/" || echo "ok: ไม่มี key ใน conf"
  echo "ต่อไป: ffmpeg รวม timelapse -> ~/evidence/evidence/live/timelapse/ · คัดลอก ~/hw/results กลับเครื่องเรา (scp -r) ห้ามแก้ไฟล์ ·"
  echo "       kill <pid recorder> (ไม่ใช้ -9) รอบรรทัด exit on signal ... final_push=ok ใน ~/recorder.log" ;;
*) echo "stage ไม่รู้จัก: $stage" >&2; exit 2 ;;
esac
