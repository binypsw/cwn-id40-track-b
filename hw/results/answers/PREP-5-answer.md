# PREP-5 · คำตอบของ AI

- ขั้น: PREP
- ผู้ตอบ: Claude Code subagent general-purpose (claude-sonnet-5-5)
- พรอมต์ที่ตอบ: [PREP-5-prompt.md](PREP-5-prompt.md)
- ข้อความด้านล่างคือคำตอบ/รายงานฉบับสุดท้ายของ AI ตรงตัว (ปกปิดเฉพาะ nonce)
- ไฟล์ที่ส่งมอบ (อยู่ที่อื่นใน repo): `../../app/ai/` · `../../app/ai/RUNBOOK.md`

---

**CPU rehearsal ของ Track B ข้อ 2 (VoiceOfCustomer): ผ่านทุกขั้นที่ซ้อมได้ ไม่มีของค้าง และไม่ได้ commit/push**

ทุกอย่างรันบน CPU/Docker ด้วยโมเดลเล็กและ stub ของ vLLM ไม่มีอะไรวัดบน GPU จริง ผลที่ได้จึงใช้เป็นหลักฐานไม่ได้
สคริปต์ทั้งหมดอยู่ที่ `D:\workspace\videcode_exam\CWN_id40\cwn-id40-track-b\hw\app\ai\` ผลซ้อมอยู่ที่ `D:\workspace\videcode_exam\CWN_id40\_workspace\dryrun_B\v2\`

**สิ่งที่รันแล้ว**
1. **ข้อมูล**
   - SEED = 4035676113 ตรงที่คุณคาด
   - `prepare_data.py` ได้ train 8,000 และ val 800 ตรงกับ `sorted(random.Random(SEED).sample(...))` ที่ผมคำนวณซ้ำแยกต่างหาก (assert ผ่าน)
   - ข้อความที่ยาวเกิน 500 ถูกตัด (train 189 แถว, val 21 แถว) และ `split.json` มี `train`/`val` เป็นรายการ `{id,sha256}` ครบ
   - ตัวโหลด `wisesight.py` ปฏิเสธ `test` เป็น ValueError และไม่มีไฟล์ test อยู่ใน `_workspace`
   - `check_leak.py` กับ hidden eval ใน zip: manifest ตรง 200/200, ความยาว 4–500, K6 overlap = 0, ซ้ำแบบ normalize = 0, ซ้ำกับทั้ง split ของ train/val = 0 → PASS
   - ผมแตก zip ลงโฟลเดอร์ใหม่ ไม่ได้ส่งข้อมูลไปที่ใด
2. **`train_qwen.py --smoke` บน CPU** (Qwen2.5-0.5B, 20 step, 7.5 นาที)
   - ได้ครบ: `train-log.csv`, `val-log.csv`, `train-config.json`, `model-card.json`, `curves.png`, `adapter/`, `weights/adapter.tar.gz` ใน `dryrun_B/v2/smoke/`
   - sha256 ใน `model-card.json` ตรงกับ `sha256sum` ของ adapter.tar.gz
   - LoRA ต่อกับทุก linear (trainable 8.8M พารามิเตอร์ หรือ 1.75%)
   - loss คิดเฉพาะส่วนคำตอบ และเป้าหมายตรงเป๊ะ `{"label": "<l>"}<|im_end|>` (`test_chat_format` ตรวจกับ tokenizer Qwen3 จริง)
   - `--max-minutes` guard ทำงาน: ตั้งเวลาสั้น แล้วหยุดที่ step 1, eval ท้าย, บันทึกผลครบ, `stopped_by_time_guard=true`
   - `--bench-only` บน CPU ทำงานได้
3. **parse/tokenizer**
   - unittest ทั้ง 4 ชุดผ่าน (18 + 3 + 5 + 3 เทสต์) โดย `parse_answer` และ `chat_format` ใช้ tokenizer Qwen3 จริงจาก `tok_qwen3_4b` และไม่มีเทสต์ถูกข้าม
   - เคสที่ครอบคลุม: `neu` แตกเป็น `ne`+`u`, ค่า label รวมกับ `"}` หรือ `"` ใน token เดียว, token แตกเป็นชิ้น, byte-fallback
   - `crosscheck_confidence.py` กับ `web/lib/confidence.js` (อ่านอย่างเดียว) ได้ 3,208 เวกเตอร์ `hard_diffs=0`
   - สิ่งที่ต่างโดยตั้งใจ: ชื่อ error code ต่างกัน และ Python ใช้ข้อความ concat ของ token รองรับ `<|im_end|>` ท้าย logprobs ผลลัพธ์ conf เท่ากัน
4. **เซิร์ฟเวอร์ซ้อม**
   - stub 2 ตัว (พอร์ต 18001/18002) หลัง Docker NGINX ที่ render จาก `nginx.conf` (host พอร์ต 18080, log tag hw-40b-0f4bd9, key มาจาก env)
   - `run_eval` 30 รายการ fake hidden ทั้ง baseline และ `voc` → `check_evidence` PASS: request_id ครบ 1:1, upstream ตรง, เวลาต่าง ≤ 2 วินาที, ทั้ง 2 upstream ได้ ≥ 20% (baseline 73/27, trained 50/50), conf และ logprob ไม่คงที่
   - ทดสอบด้านลบ: ลบ 1 บรรทัดจาก access log แล้ว check_evidence → FAIL ตามคาด
   - รันด้วย key ผิดได้ 401 ทั้งหมด → `answer=null`, `error=http_401`, `macro_f1=0.0` (นับเป็นตอบผิด)
   - `run_loadgen.py` c1/c2/c3 ระดับ 1,2,4 (warmup 2 วินาที, วัด 5 วินาที) ผ่านทั้งหมด
   - failover (`--duration 20 --stop-at 8`, 4 ผู้ใช้) หยุด stub 18002 กลางโหลด: error ช่วง [stop+10, จบ) = 0, คำขอ 3 รายการถูกลองซ้ำที่อีกตัวแล้วได้ 200, `nginx_error.log` มี `connect() failed (111: Connection refused)`
   - `check_summary.py` คำนวณซ้ำแบบอิสระ ตรง `summary.json` ทุกค่า → PASS; ตรวจ `check_evidence --loadgen` กับ loadgen_raw ด้วย (1,332 แถว) ผ่าน
5. **bash**: `bash -n` ผ่านทั้ง 5 ไฟล์ (`setup_remote.sh`, `run_all_remote.sh`, `serve/*.sh`)

**บั๊กและความไม่สอดคล้องที่พบและแก้**
- `rehearsal.compose.yml` ฮาร์ดโค้ดพอร์ต 18180 → ทำเป็น `REH_PORT` (ค่าเริ่มต้น 18080)
- ถ้าใช้ `host.docker.internal` เป็น upstream ในการซ้อม NGINX จะได้ IPv6 ด้วย ทำให้ `$upstream_addr` แปลกและมี retry ปลอม → ใช้ IPv4 ตรง และจดไว้ใน README
- `nginx.conf`: ใส่ `proxy_next_upstream_tries 0;` ชัดเจนพร้อมคอมเมนต์เรื่อง `non_idempotent` และห้ามตั้งเป็น 1 ซึ่งเป็นบทเรียนจากแทร็ก A ใช้ได้กับ 2 upstream (ทดสอบ failover แล้ว)
- `run_all_remote.sh train`: เดิมแค่พิมพ์ nvidia-smi แต่ตอนนี้บังคับตรวจ GPU ว่าง (< 1,000 MiB) ก่อนเปลี่ยน phase ถ้าไม่ว่างจะ `stop_replica` แล้วตรวจซ้ำ และถ้ายังไม่ว่างจะหยุด (ทดสอบ logic ด้วย nvidia-smi ปลอมแล้ว) และตรวจว่ามี `prompt.md` กับ `split.json`
- `run_all_remote.sh failover`: เพิ่ม `check_evidence --loadgen` และนับ connect-failed ใน nginx_error.log
- `run_all_remote.sh teardown`: ตรวจ `weights/adapter.tar.gz` ว่า sha ตรง `model-card.json` และปรากฏใน heartbeat (K5)
- `launch_vllm_2gpu.sh`: `--max-lora-rank` อ่านจาก `adapter_config.json` อัตโนมัติ (r=16 → 16) แทนค่าคงที่ 64
- `setup_remote.sh`:
  - ตรวจ `HF_TOKEN` และ `prompt.md` ก่อนเริ่ม แทนที่จะล้มหลัง pip ไปแล้ว 10 นาที
  - pip มี fallback เมื่อ `uv` พัง
  - ลำดับติดตั้ง vllm ก่อน แล้วตัวอื่นโดยไม่ใส่ `-U` กัน torch/transformers ถูกเปลี่ยนซ้ำ
- `train_qwen.py --smoke` ต้องระบุ `--out` เอง เดิมค่าเริ่มต้นจะเขียนทับ `hw/results/train`
- RUNBOOK §0 ขาดขั้นสร้าง `split.json` ก่อนรัน `check_leak` (ใน repo มีแค่ `prompt.md`) → เพิ่มคำสั่ง `prepare_data.py`

**ประเมินเวลาเทรน Qwen3-4B บน 3090 — UNMEASURED**
- ข้อมูลจริง: 2.11 ล้าน token ต่อ epoch (ค่าเฉลี่ย 264 token ต่อแถว ซึ่ง system prompt ฉบับร่างกินไป 208 token)
- ถ้าได้ประมาณ 830–1,250 token/วินาทีต่อ GPU (เปิด grad-ckpt, MFU 30–40%) → 2 GPU ใช้ ~14–21 นาทีต่อ epoch, 2 epochs ~28–42 นาที
- รวมโหลดโมเดล/eval/tar แล้วประมาณ 33–48 นาที อยู่ใน guard 55 นาที
- GPU เดียวทำ 2 epochs ไม่ทัน
- config ที่แนะนำ:
  - LoRA bf16 r=16 α=32, 2 GPU DDP, 2 epochs, batch 8 × accum 2 (global 32), lr 2e-4 cosine
  - `max_len` 768 (ข้อมูลยาวสุด 570), grad-ckpt เปิด, `--class-power 0.5` ภายใน 8,000 แถว (q ~3.8 รอบต่อ epoch)
  - `--auto-fit` ปรับ `max_steps` ให้จบทัน
- ตัวเร่งที่แรงที่สุดคือย่อ system prompt 208 → ~80 token (เร็วขึ้นประมาณ 2 เท่า) ต้องทำก่อนเทรน
- RUNBOOK ใส่ลำดับถอยเมื่อ OOM/ช้าไว้แล้ว

**ยังพิสูจน์ไม่ได้โดยไม่มี GPU**
- เทรน bf16 + grad-ckpt + PEFT + DDP/NCCL บน 3090 จริง รวมทั้ง OOM และ NCCL hang (อาจต้อง `NCCL_P2P_DISABLE=1`)
- vLLM จริง: โหลด PEFT 0.22 adapter ผ่าน `--lora-modules`, รูปแบบ stream chunk/logprobs ที่แท้จริง (ควรดู `val_predictions` 5 บรรทัดแรกก่อนวัดจริง)
- `launch_vllm_2gpu.sh`, `stop_replica.sh`, `run_all_remote.sh` บน Linux จริง ผมตรวจได้แค่ `bash -n` กับ logic ของ `gpu_free_check` บน Windows ไม่ได้รันสคริปต์ทั้งชุด (Git Bash ไม่มี `/proc`/`setsid`)
- NGINX จริงบน Ubuntu (ซ้อมแค่ alpine) และ recorder/GitHub/Vast/timelapse
- คุณภาพโมเดลจริง (macro_f1 ≥ 0.45 และดีกว่า baseline ≥ 0.03) ชุดลับมี `q` ราว 4–5 ข้อ จึงแกว่งมาก

**คำถามถึงคุณ**
- จะย่อและล็อก system prompt ก่อนเทรนไหม (เร่งเทรนและ serve ได้มาก)?
- งบ $1.2 ตึง: แผนรวม ~100–150 นาทีที่ $0.45–0.6/ชม. = $0.75–1.5 จึงต้องคุมรวม ≤ ~120 นาที และเลือก offer ราคาต่ำ
- `hw/app/dashboard/` และสคริปต์ timelapse ยังไม่มีใน repo (ผมไม่ได้แตะ) ต้องมีก่อนเช่าเครื่อง

**Cleanup**
- ปิด stub ที่ผมเปิด (pid 30948 ตอน failover, 30524 ตอนจบ) และ `docker compose -p voc40b-gpu down` แล้ว
- container `voc40b-gpu-nginx-1` ของ agent ก่อนหน้าที่ค้างอยู่ถูกลบก่อนเริ่ม ส่วน `dash40*` ไม่ได้แตะ
- ลบ `__pycache__` ใน `hw/app/ai` แล้ว
- `git status` เห็นเฉพาะไฟล์ untracked ที่เป็นซอร์ส/เอกสาร (`.gitignore`, `README.md`, `hw/`, `submission.json`) ไม่มี weights/data/`.env`/`_private` และ `hw/results/train` มีแค่ `prompt.md`
- ไฟล์ที่ผมสร้างระหว่างซ้อม (key ปลอมสำหรับ NGINX, log, adapter) อยู่ใน `_workspace/dryrun_B/v2/` นอก repo ทั้งหมด
