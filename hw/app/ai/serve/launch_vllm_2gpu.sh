#!/usr/bin/env bash
# เปิด/ปิด vLLM แบบ 1 replica ต่อ GPU (ยังไม่เคยรันบน GPU จริง · ตรวจแค่ bash -n)
#   ./launch_vllm_2gpu.sh c1      GPU 0 พอร์ต 8001 · --max-num-seqs 1            (ปิด replica GPU 0 เดิมก่อนถ้ามี)
#   ./launch_vllm_2gpu.sh c2      GPU 0 พอร์ต 8001 · Continuous Batching (--max-num-seqs 256)
#   ./launch_vllm_2gpu.sh c3      GPU 0 (8001) + GPU 1 (8002) พร้อมกัน เฉพาะตัวที่ยังไม่รัน (ใช้หลัง NGINX least_conn)
#   ./launch_vllm_2gpu.sh stop0 | stop1 | stopall
#   ./launch_vllm_2gpu.sh wait    รอ /health ของพอร์ตที่เปิดอยู่ (ไม่เกิน 600 วินาที)
# ใส่ base model + adapter ในครั้งเดียว: ช่อง model ของคำขอ = Qwen/Qwen3-4B-Instruct-2507 (baseline) หรือ voc (trained)
# replica เปิดด้วย setsid -> ปิดทั้งกลุ่มโปรเซส (รวม VLLM::EngineCore) ได้ด้วย stop_replica.sh <gpu>
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
MODE="${1:-c3}"
BASE="${BASE_MODEL:-Qwen/Qwen3-4B-Instruct-2507}"
HWDIR="${HW_DIR:-$HOME/hw}"
ADAPTER="${ADAPTER_DIR:-$HWDIR/results/train/adapter}"
LOGDIR="${LOGDIR:-$HWDIR/results/serving/vllm_logs}"
RUNDIR="${RUNDIR:-$HWDIR/run}"; export RUNDIR
# --max-lora-rank ต้อง >= rank ของ adapter (ค่าที่ vLLM รับ: 8 16 32 64 128 256) · อ่าน r จาก adapter_config.json แล้วปัดขึ้น · override ได้ด้วย env MAX_LORA_RANK
if [ -z "${MAX_LORA_RANK:-}" ]; then
  R=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["r"])' "$ADAPTER/adapter_config.json" 2>/dev/null || echo 64)
  MAX_LORA_RANK=256; for c in 256 128 64 32 16 8; do [ "$R" -le "$c" ] && MAX_LORA_RANK=$c; done
fi
MAX_LEN="${MAX_MODEL_LEN:-2048}"          # prompt ~210 + ข้อความ ≤ ~360 token + 16 · 2048 พอและประหยัด KV cache
mkdir -p "$LOGDIR" "$RUNDIR"

is_up() { curl -s -o /dev/null -m 2 "http://127.0.0.1:$1/health"; }

start_replica() {  # gpu port max_num_seqs
  local gpu="$1" port="$2" seqs="$3"
  if is_up "$port"; then echo "port $port รันอยู่แล้ว (ข้าม)"; return; fi
  CUDA_VISIBLE_DEVICES="$gpu" setsid nohup vllm serve "$BASE" \
    --host 127.0.0.1 --port "$port" \
    --enable-lora --lora-modules "voc=$ADAPTER" --max-lora-rank "$MAX_LORA_RANK" \
    --max-num-seqs "$seqs" --gpu-memory-utilization 0.90 --max-model-len "$MAX_LEN" \
    > "$LOGDIR/vllm_gpu${gpu}_${port}.log" 2>&1 < /dev/null &
  echo $! > "$RUNDIR/vllm_gpu${gpu}.pid"
  echo "gpu$gpu port $port max-num-seqs $seqs pid $! (log $LOGDIR/vllm_gpu${gpu}_${port}.log)"
}

wait_up() {
  for port in "$@"; do
    for i in $(seq 1 120); do is_up "$port" && break || sleep 5; done
    is_up "$port" && echo "port $port พร้อม" || { echo "port $port ไม่พร้อมใน 600 วินาที ดู $LOGDIR" >&2; exit 1; }
  done
}

case "$MODE" in
  c1) "$HERE/stop_replica.sh" 0; start_replica 0 8001 1; wait_up 8001 ;;
  c2) "$HERE/stop_replica.sh" 0; start_replica 0 8001 256; wait_up 8001 ;;
  c3) start_replica 0 8001 256; start_replica 1 8002 256; wait_up 8001 8002 ;;
  stop0) "$HERE/stop_replica.sh" 0 ;;
  stop1) "$HERE/stop_replica.sh" 1 ;;
  stopall) "$HERE/stop_replica.sh" 0; "$HERE/stop_replica.sh" 1 ;;
  wait) wait_up 8001 8002 ;;
  *) echo "usage: $0 c1|c2|c3|stop0|stop1|stopall|wait" >&2; exit 2 ;;
esac
echo "ตรวจ GPU: nvidia-smi --query-gpu=index,memory.used --format=csv"
