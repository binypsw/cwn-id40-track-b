#!/usr/bin/env bash
# หยุดโปรเซสทั้งหมดของ vLLM replica บน GPU ที่ระบุ (รวม VLLM::EngineCore) แล้วรอจน GPU ว่าง · ใช้เป็น --kill-cmd ของ failover
#   ./stop_replica.sh 1
# ซ้อมตรรกะ process group ใน container Linux (ไม่มี GPU) แล้ว · ยังไม่เคยรันกับ vLLM/nvidia-smi จริง
set -uo pipefail
GPU="${1:?usage: $0 <gpu-index>}"
RUNDIR="${RUNDIR:-${HW_DIR:-$HOME/hw}/run}"
# 1) วิธีหลัก: ฆ่าทั้ง process group ของ replica (launch_vllm_2gpu.sh เปิดด้วย setsid แล้วเก็บ pid ไว้ใน $RUNDIR/vllm_gpu<N>.pid)
#    ครอบคลุม VLLM::EngineCore และ worker ที่เปลี่ยนชื่อ process (setproctitle อาจเขียนทับ cmdline/environ ทำให้ค้นด้วย /proc ไม่เจอ)
pf="$RUNDIR/vllm_gpu$GPU.pid"
if [ -f "$pf" ]; then
  lp=$(cat "$pf")
  pg=$(ps -o pgid= -p "$lp" 2>/dev/null | tr -d ' ' || true)
  mine=$(ps -o pgid= -p $$ 2>/dev/null | tr -d ' ' || true)
  if [ -n "$pg" ] && [ "$pg" != "$mine" ]; then echo "kill -9 process group $pg (launcher pid $lp)"; kill -9 -- "-$pg" 2>/dev/null || true; fi
fi
# 2) สำรอง: สแกน /proc หาโปรเซสที่ environ มี CUDA_VISIBLE_DEVICES=<gpu> และ cmdline เป็นของ vLLM
pids=""
for d in /proc/[0-9]*; do
  pid="${d#/proc/}"
  [ "$pid" = "$$" ] || [ "$pid" = "$PPID" ] && continue
  if tr '\0' '\n' < "$d/environ" 2>/dev/null | grep -qx "CUDA_VISIBLE_DEVICES=$GPU" && \
     tr '\0' ' ' < "$d/cmdline" 2>/dev/null | grep -qE 'vllm serve|vllm\.entrypoints|VLLM::|multiprocessing\.(spawn|resource_tracker)'; then
    pids="$pids $pid"
  fi
done
if [ -n "$pids" ]; then echo "kill -9 (สแกน /proc):$pids"; kill -9 $pids 2>/dev/null || true; fi
used=0
for i in $(seq 1 30); do   # รอให้หน่วยความจำ GPU คืน (ไม่เกิน 30 วินาที)
  used=$(nvidia-smi -i "$GPU" --query-gpu=memory.used --format=csv,noheader,nounits 2>/dev/null | tr -d ' ' || echo 0)
  [ -z "$used" ] && used=0
  [ "$used" -lt 1000 ] && break; sleep 1
done
echo "GPU $GPU memory.used=${used} MiB"
