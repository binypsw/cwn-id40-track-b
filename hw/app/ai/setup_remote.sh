#!/usr/bin/env bash
# ติดตั้งและตรวจเครื่องเช่า 2 GPU (ช่วง setup) · ยังไม่เคยรันบน GPU จริง (ตรวจแค่ bash -n และซ้อมส่วน python บน CPU)
#   export HF_TOKEN=hf_...        # พิมพ์ใน shell เท่านั้น ห้ามเขียนลงไฟล์/repo
#   echo setup > ~/hw/PHASE       # (recorder ต้องเปิดอยู่ก่อน)
#   bash ~/hw/app/ai/setup_remote.sh
# ทำ: 1) ตรวจ GPU 2 ใบ + uuid + torch  2) apt: nginx ffmpeg git  3) pip: vllm (ลากโมเดลเวอร์ชัน torch/transformers ของมันมาด้วย)
#     + peft datasets accelerate matplotlib aiohttp huggingface_hub  4) ดาวน์โหลดโมเดล + dataset (train/validation เท่านั้น)
#     5) prepare_data.py -> results/train/split.json + DATA-CARD.md
set -euo pipefail
HWDIR="${HW_DIR:-$HOME/hw}"
AI="$HWDIR/app/ai"
export WISESIGHT_DIR="${WISESIGHT_DIR:-$HWDIR/data/wisesight}"
MODEL="${BASE_MODEL:-Qwen/Qwen3-4B-Instruct-2507}"

: "${HF_TOKEN:?ตั้ง env HF_TOKEN ก่อน (พิมพ์ใน shell ไม่เขียนลงไฟล์) · เช็คก่อนเริ่ม จะได้ไม่ล้มหลัง pip 10 นาที}"
mkdir -p "$HWDIR/run" "$HWDIR/results/train"
[ -f "$HWDIR/results/train/prompt.md" ] || { echo "ไม่พบ $HWDIR/results/train/prompt.md (scp ขึ้นมาก่อน · RUNBOOK ข้อ 1)" >&2; exit 1; }

echo "== 1) GPU"
command -v nvidia-smi >/dev/null || { echo "ไม่พบ nvidia-smi" >&2; exit 1; }
n=$(nvidia-smi -L | wc -l)
nvidia-smi -L
[ "$n" -eq 2 ] || { echo "ต้องมี GPU 2 ใบ แต่พบ $n" >&2; exit 1; }
nvidia-smi --query-gpu=index,uuid,name,memory.total --format=csv,noheader | tee "$HWDIR/run/gpu_uuids_at_setup.txt"
[ -x /usr/bin/nvidia-smi ] || echo "WARN: recorder เรียก /usr/bin/nvidia-smi ด้วยพาธเต็ม แต่ไม่พบที่นั่น (ที่พบ: $(command -v nvidia-smi))"

echo "== 2) apt"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get install -y -qq nginx ffmpeg git curl >/dev/null
service nginx stop >/dev/null 2>&1 || true   # apt เปิด nginx ค่าเริ่มต้นให้ ปิดก่อน เราจะเปิดด้วย config ของเราเอง (-c)

echo "== 3) pip (ใช้ uv ถ้ามี เพื่อความเร็ว)"
# ลำดับสำคัญ: vllm ก่อน (มัน pin torch/transformers ของมันเอง · transformers รุ่น 5) แล้วค่อยตัวอื่นโดย "ไม่" ใส่ -U ให้ตัวที่ vllm ลากมา (กัน torch/transformers ถูกเปลี่ยนซ้ำ)
python3 -m pip install -q -U pip uv
pipi() { uv pip install --system -q "$@" || python3 -m pip install -q "$@"; }   # uv พลาด (เช่น conda python) -> ถอยไป pip ธรรมดา
pipi -U vllm
pipi peft datasets accelerate matplotlib aiohttp huggingface_hub pyarrow
# bitsandbytes ติดตั้งเฉพาะเมื่อจะใช้ --method qlora (ค่าเริ่มต้นเป็น LoRA bf16): uv pip install --system bitsandbytes
python3 - <<'PY'
import torch, transformers, peft, vllm
print("torch", torch.__version__, "cuda", torch.cuda.is_available(), "devices", torch.cuda.device_count(), "transformers", transformers.__version__, "peft", peft.__version__, "vllm", vllm.__version__)
assert torch.cuda.is_available() and torch.cuda.device_count() == 2, "torch มองไม่เห็น GPU 2 ใบ (image vastai/pytorch ทำ CUDA Error 804 บน GeForce: ใช้ image pytorch/pytorch:*-cuda12.x-cudnn9-runtime)"
PY

echo "== 4) ดาวน์โหลดโมเดลและข้อมูล"
python3 - <<PY
from huggingface_hub import snapshot_download
snapshot_download("$MODEL", allow_patterns=["*.json", "*.safetensors", "*.txt", "tokenizer*"])
PY
python3 - <<PY
import sys; sys.path.insert(0, "$AI/data")
import wisesight as w
for s in w.ALLOWED:   # ดาวน์โหลดเฉพาะ train และ validation (ไม่แตะ test)
    print(s, len(w.load_split(s)))
PY

echo "== 5) split.json + DATA-CARD.md"
mkdir -p "$HWDIR/results/train"
python3 "$AI/data/prepare_data.py" --out "$HWDIR/results/train"
ls -la "$HWDIR/results/train"
echo "setup เสร็จ · ถัดไป: bash $AI/run_all_remote.sh train   (หรือรัน --bench-only ก่อน ดู RUNBOOK.md)"
