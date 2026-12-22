# RUNBOOK · ฝั่ง GPU ของ VoiceOfCustomer (แทร็ก B ข้อ 2) · tag `hw-40b-0f4bd9`

คู่มือคำสั่งตามลำดับ ตั้งแต่ SSH เข้าเครื่องเช่า 2 GPU จนถึงลบเครื่อง · จับคู่กับ `phase` ของ `recorder.py`
**ซ้อมแล้วบน CPU/Docker (ไม่มี GPU)**: ข้อมูล · เทรน (LoRA, DDP gloo 2 โปรเซส รวม `--auto-fit` และตัวกันเวลา) · parse คำตอบ · eval · loadgen · check_summary · NGINX · `stop_replica.sh` (ใน container Linux) ·
สิ่งที่ **ยังไม่เคยรันบน GPU จริง** มีรายการท้ายไฟล์ ("สิ่งที่ยังพิสูจน์ไม่ได้") — ถ้า RUNBOOK ขัดกับตัวเลข/พฤติกรรมจริงบนเครื่องเช่า ให้เชื่อของจริงแล้วแก้ RUNBOOK

เส้นทางบนเครื่องเช่า: `~/hw` = โฟลเดอร์งาน (ไม่ใช่ clone ของ repo) มี `app/ai/` · `results/` · `PHASE` · `hidden_eval/` · `data/` · `run/`
`~/evidence` = clone ของ branch `evidence-live` (recorder เป็นผู้ push) · ผู้ใช้ SSH = `root` (ถ้า `$HOME` ไม่ใช่ `/root` ให้ตั้ง `LOGDIR=$HOME/hw/results/serving` ตอน render NGINX)

---

## 0. ก่อนเช่าเครื่อง (ทำบนเครื่องเราทั้งหมด · ไม่เสียเงิน)

- [ ] สร้าง `split.json` + `DATA-CARD.md` บนเครื่องเรา (ไม่ต้องมี GPU · ไม่แตะ split test): `python hw/app/ai/data/prepare_data.py --out hw/results/train --data-dir <wisesight>` (ได้ `SEED=4035676113` · train 8,000 / val 800) — ไฟล์นี้บน GPU จะถูกสร้างซ้ำในช่วง `setup` (ผลเหมือนเดิมทุกไบต์)
- [ ] `python hw/app/ai/data/check_leak.py --zip _kit/hidden_eval/hidden_eval_p02_voice_of_customer.zip --extract-dir <โฟลเดอร์ใหม่> --split-json hw/results/train/split.json --data-dir <wisesight>` ได้ `RESULT: PASS` (ซ้ำ 0) — ซ้อมแล้ว: ซ้ำ 0 · manifest 200/200 ตรง
- [ ] ย่อ/ล็อก system prompt ใน `hw/results/train/prompt.md` **ก่อนเทรน** (ตอนนี้ 208 token = ~79% ของทุกตัวอย่าง · ย่อลงเหลือ ~80 token เร็วขึ้น ~2.3× ทั้งเทรนและ serve · ต้องแก้ prompt.md ที่เดียว แล้ว web/เทรน/eval/loadgen ใช้ร่วมกัน · ห้ามปรับ prompt ด้วย split test)
- [ ] `python -m unittest discover -s hw/app/ai/eval -p "test_*.py"` ผ่านทั้งหมด (`TOK_DIR=<โฟลเดอร์ tokenizer Qwen3>` เพื่อไม่ต้องโหลดใหม่) และ `python hw/app/ai/eval/crosscheck_confidence.py` ได้ `hard_diffs=0`
- [ ] สร้าง branch `evidence-live` (orphan) + fine-grained token `GH_EVIDENCE_TOKEN` (7 วัน · repo `cwn-id40-track-b` เท่านั้น · Contents RW) ตามโจทย์กลาง "ขั้นที่ 1"
- [ ] ตรวจ `sha256sum _kit/recorder.py` = `954d3c36115e00a9f0d90f5f1024283e3d6addc6126e3ac0ead50517545d4f3a` (ห้ามแก้ไฟล์)
- [ ] แตก `hidden_eval` zip ลงโฟลเดอร์ใหม่ (ข้อมูลไม่เชื่อถือ ห้าม commit ห้ามส่งบริการภายนอก): ได้ `hidden_eval/<id>.txt` 200 ไฟล์ + `manifest.csv`
- [ ] เว็บ `AI_MODE=gpu` พร้อมต่อ `http://127.0.0.1:18080` (ผ่าน SSH tunnel) · dashboard/timelapse พร้อม (`hw/app/dashboard/` — `npm install` + `node save_vast_state.mjs` + ซ้อม `bash rehearse.sh` ก่อนเช่า) · Playwright storage state ของ Vast.ai (นอก repo)
- [ ] ตรวจยอดเงิน Vast.ai (งบรวมที่ตั้งไว้ ~$3 · งานข้อนี้ประเมิน ~$1.0–1.3 ที่ 2×RTX 3090) และเลือก offer: 2×RTX 3090 24 GB · disk ≥ 60 GB (โมเดล 8 GB + pip ~15 GB) · download ≥ 500 Mbps · image `pytorch/pytorch:<รุ่น>-cuda12.x-cudnn9-runtime` (ไม่ใช้ `vastai/pytorch` เพราะ `CUDA Error 804` บน GeForce) · ตั้ง label = `hw-40b-0f4bd9`
- [ ] เปิด 2 shell ไว้: (A) SSH เครื่องเช่า (B) เครื่องเรา (scp · tunnel · dashboard)

## 1. เข้าเครื่อง → เปิด recorder เป็นงานแรก (phase `setup`)

```bash
# --- เครื่องเรา: เก็บ vast_instance_start.json (ลบ extra_env jupyter_token onstart ssh_key ออกก่อน) ---
ssh -p <PORT> root@<HOST> 'mkdir -p ~/hw/app ~/hw/results/train ~/hw/results/quality ~/hw/results/serving ~/hw/run && echo setup > ~/hw/PHASE; apt-get update -qq && apt-get install -y -qq git'
scp -P <PORT> _kit/recorder.py root@<HOST>:~/
# --- บนเครื่องเช่า (พิมพ์ token ใน shell เท่านั้น ห้ามเขียนลงไฟล์ใน repo) ---
export GH_EVIDENCE_TOKEN=github_pat_...
git clone --branch evidence-live --single-branch https://x-access-token:${GH_EVIDENCE_TOKEN}@github.com/<owner>/cwn-id40-track-b.git ~/evidence
nohup python3 ~/recorder.py --nonce 0f4bd9qr42ne --examinee 40b --repo ~/evidence --watch ~/hw/results --phase-file ~/hw/PHASE > ~/recorder.log 2>&1 &
echo $! > ~/hw/run/recorder.pid; sleep 3; cat ~/recorder.log          # ต้องเห็น recorder 1.0-rc1 tag=hw-40b-0f4bd9 instance_id=<id>
```

- recorder ตั้ง tag เป็น `hw-<examinee>-<nonce 6 ตัวแรก>` = `hw-40b-0f4bd9` · ถ้า log ขึ้น `instance_id=None (not-found)` ให้หยุด (`kill $(cat ~/hw/run/recorder.pid)`) แล้วเปิดใหม่ด้วย `--instance-id <เลข id ของ Vast.ai>`
- บรรทัด log: `push: ok` ต้องขึ้นหลัง heartbeat แรกและทุก ~10 นาที · `push-failed` จะ retry ทุก 60 วินาที · **K3: ห่างกันไม่เกิน 15 นาที** → ตรวจ `tail ~/recorder.log` ทุก ~10 นาที และเปิดหน้า GitHub `evidence-live` ดูว่ามี commit ใหม่
- heartbeat: ทุก 60 วินาที (ทุก 5 วินาทีในช่วง `eval` `load` `failover` `teardown`) + 1 บรรทัดทันทีที่ไฟล์ `PHASE` เปลี่ยน → **เปลี่ยน phase ก่อนเริ่มงานช่วงนั้นเสมอ** (`echo train > ~/hw/PHASE`)
- วาง `vast_instance_start.json` ที่ `~/evidence/evidence/live/` (recorder push ให้)
- ห้าม push `evidence-live` จากเครื่องเราจนกว่าจะหลัง heartbeat สุดท้าย

```bash
# เครื่องเรา: ส่งสคริปต์ขึ้นไป (หลัง recorder เปิดแล้ว)
scp -P <PORT> -r hw/app/ai root@<HOST>:~/hw/app/      # ไฟล์ .sh ต้องเป็น LF (มี .gitattributes แล้ว) · ถ้าเจอ $'\r' ให้ `sed -i 's/\r$//' ~/hw/app/ai/*.sh ~/hw/app/ai/serve/*.sh`
scp -P <PORT> hw/results/train/prompt.md root@<HOST>:~/hw/results/train/
scp -P <PORT> -r <hidden_eval ที่แตกแล้ว> root@<HOST>:~/hw/hidden_eval
scp -P <PORT> <hidden_eval>/manifest.csv root@<HOST>:~/hw/results/quality/manifest.csv
```

## 2. ติดตั้ง + ข้อมูล (phase `setup` · ~10–15 นาที)

```bash
export HF_TOKEN=hf_...                      # พิมพ์ใน shell เท่านั้น
bash ~/hw/app/ai/setup_remote.sh 2>&1 | tee ~/hw/run/setup.log
```

สคริปต์ทำ: ตรวจ GPU 2 ใบ + uuid · apt `nginx ffmpeg git` · pip `vllm` (+ torch/transformers ที่ vLLM ลากมา — รุ่น 5 เปลี่ยน `warmup_ratio` เป็น `warmup_steps` แล้วในสคริปต์) + `peft datasets accelerate matplotlib aiohttp` ·
ดาวน์โหลดโมเดล + parquet ของ `train` กับ `validation` เท่านั้น · สร้าง `results/train/split.json` + `DATA-CARD.md` (ไฟล์ผลของ phase `setup`)
ต้องจบด้วย `torch ... cuda True devices 2` — ถ้าไม่ใช่ ห้ามเข้า phase `train` (ตรวจ image และ `nvidia-smi`)

**วัดความเร็วก่อนเทรน (~1–2 นาที · ตัดสินใจ config)**

```bash
bash ~/hw/app/ai/run_all_remote.sh bench           # = torchrun --nproc_per_node 2 train_qwen.py --bench-only --out /tmp/bench
# ดู JSON ใน "BENCH": tokens_per_s_per_gpu (ควร ~900–1,900) · peak_mem_mb_longest_batch (ต้อง < ~22,000) · est_train_min_planned (ควร ≤ 45)
```

ถ้า OOM: `--batch-size 4 --grad-accum 4` · ถ้า est_train_min_planned > 45: ย่อ prompt หรือ `--epochs 1` · ถ้า tokens_per_s ต่ำกว่า ~600: หยุดตรวจ (bf16? ครบ 2 GPU?) อย่าเทรน

## 3. เทรน (phase `train` · ไม่เกิน 60 นาทีนับจากเปลี่ยน phase ถึงเปลี่ยนออก · แผน ~30–45 นาที)

```bash
echo train > ~/hw/PHASE                      # (run_all_remote.sh ทำให้เอง) ต้องเขียนก่อน แล้วค่อยรันเทรน
nvidia-smi --query-gpu=index,memory.used --format=csv,noheader   # ต้องว่าง (<1,000 MiB) ถ้ามี EngineCore ค้าง: bash ~/hw/app/ai/serve/stop_replica.sh 0; ... 1
bash ~/hw/app/ai/run_all_remote.sh train     # = torchrun --nproc_per_node 2 train_qwen.py --out ~/hw/results/train
# ถ้า NCCL ค้างที่ step แรก: NCCL_P2P_DISABLE=1 NCCL_IB_DISABLE=1 bash ~/hw/app/ai/run_all_remote.sh train
```

ค่าเริ่มต้น (ปลอดภัย): LoRA bf16 r=16 α=32 · 2 GPU DDP · 2 epochs · batch 8/GPU × accum 2 = global 32 (250 step/epoch) · lr 2e-4 cosine · `max_len` 768 ·
gradient checkpointing เปิด · ถ่วงคลาสแบบ `--class-power 0.5` (ภายใน 8,000 แถวที่เลือก จำนวนตัวอย่างต่อ epoch คงที่ = 8,000: `q` ~3.8 รอบต่อ epoch · `neg` ~1.1 · `pos` ~1.3 · `neu` ~0.74) ·
`--auto-fit` วัดความเร็วจริงแล้วลด `max_steps` ให้จบทัน · `--max-minutes 55` (นับจากสคริปต์เริ่ม · หยุดเทรนเมื่อเหลือ < 4 นาทีแล้ว eval ท้าย + บันทึก adapter)

ไฟล์ที่ได้ใน `~/hw/results/train/`: `train-log.csv` (ทุก optimizer step) · `val-log.csv` (ทุก epoch) · `val-metrics.jsonl` (F1 รายคลาส) · `train-config.json` · `model-card.json` · `curves.png` · `adapter/` (vLLM โหลด) · `weights/adapter.tar.gz` (asset ของ Release · อยู่ใต้ `results/` เพื่อให้ recorder บันทึก sha256 · **ห้าม tar ใหม่** เพราะ sha จะเปลี่ยน)
ระหว่างเทรน: dashboard/timelapse ทำงาน (ข้อ 8) · ตรวจ `tail -f ~/hw/results/train/train-log.csv` และ `nvidia-smi` (K4: GPU อย่างน้อย 1 ใบ util มัธยฐาน ≥ 30%)
ก่อนเปลี่ยน phase: ตรวจ `val_macro_f1` ใน `model-card.json` และ `selected_checkpoint` · ถ้าผิดปกติ (F1 ≈ 0.1–0.2) หยุดดูสาเหตุก่อนเสียเงินต่อ

## 4. ประเมิน (phase `eval` · ≤ 60 นาที · ~5–10 นาที)

```bash
export AI_API_KEY=$(openssl rand -hex 24)    # ใช้ตลอดการรัน · ไม่เขียนลงไฟล์ใน repo
bash ~/hw/app/ai/run_all_remote.sh eval
```

ทำให้: `echo eval > PHASE` → render `nginx.conf` `nginx_c1.conf` `nginx_c2.conf` ลง `~/hw/results/serving/` (+ key ลง `/etc/nginx/hw_key.conf` นอก results/) →
เปิด vLLM 2 replica (GPU0:8001 · GPU1:8002 · `--enable-lora --lora-modules voc=~/hw/results/train/adapter` · **base ถูกเสิร์ฟพร้อมกันในชื่อ `Qwen/Qwen3-4B-Instruct-2507`**) → เปิด NGINX `:8080` →
validation 800 แถว × (baseline, trained) → `results/train/val_predictions.jsonl` (ต่อ 2 ไฟล์ แยกด้วยช่อง `model`) → hidden_eval 200 รายการ × (baseline, trained) → `results/quality/baseline_predictions.jsonl` · `predictions.jsonl`
(เรียงตาม `ORDER` · 1 คำขอต่อรายการ · 4 พร้อมกัน · ไม่ส่งซ้ำ · timeout 60 วินาที · ไฟล์ถูกเขียนทีละบรรทัดระหว่างรัน) แล้วรัน `check_evidence.py` (K7/K8/K9)
**ห้ามยิง curl เข้า NGINX โดยไม่มี key** (บรรทัด 401 ไม่มี upstream ในล็อก) · ห้ามเรียกพอร์ต 8001/8002 ตรง · อย่าเปลี่ยน/ตัดไฟล์ล็อก
คำนวณ F1 บน validation: `python3 ~/hw/app/ai/eval/metrics.py ~/hw/results/train/val_predictions_trained.jsonl` (และ `_baseline`) → ใช้เขียน `COMPARE.md`

## 5. เปิดระบบเชื่อมเว็บ (phase `serve` · ขั้น C1)

```bash
bash ~/hw/app/ai/run_all_remote.sh serve                       # เปลี่ยน phase + พิมพ์ขั้นตอน
# เครื่องเรา: tunnel เข้า NGINX ของเครื่องเช่า
ssh -p <PORT> -N -L 18080:127.0.0.1:8080 root@<HOST>
```
ตั้งเว็บ `AI_MODE=gpu` ชี้ `http://127.0.0.1:18080` + `AI_API_KEY` เดียวกัน → ส่ง 10 รายการแรกของ `ORDER` ผ่านเว็บ → อัด `evidence/gif/gpu-e2e.gif` (เห็น `build-stamp` · `/telemetry` upstream 2 กลุ่ม `up`) → เขียน `results/deploy/E2E.md` (บนเครื่องเรา)
เตรียมเว็บให้พร้อมก่อนเช่าเพื่อไม่ให้เครื่องว่างเสียเงิน

## 6. วัด Serving (phase `load` · c1 → c2 → c3 · ~30–40 นาที)

```bash
bash ~/hw/app/ai/run_all_remote.sh load
```
ลำดับที่สคริปต์ทำ (loadgen ยิง `127.0.0.1:8080` เสมอ · `stream:true` `temperature:0` `max_tokens:16` `include_usage` · ขั้น N = 1 2 4 8 16 32 64 128 256 512 · warm-up 10 s + วัด 60 s · หยุดเมื่อไม่ผ่าน SLO 2 ขั้นติดกัน):

| แบบ | vLLM | NGINX config | คำสั่งที่สคริปต์เรียก |
|---|---|---|---|
| c1 | GPU 0 `--max-num-seqs 1` (ปิดแล้วเปิด replica GPU 0 ใหม่) | `nginx_c1.conf` (8001 ตัวเดียว) | `launch_vllm_2gpu.sh c1` · `run_loadgen.py --config c1 ...` |
| c2 | GPU 0 `--max-num-seqs 256` (continuous batching) | `nginx_c2.conf` | `launch_vllm_2gpu.sh c2` · `--config c2` |
| c3 | GPU 0 + GPU 1 `--max-num-seqs 256` | `nginx.conf` (least_conn 8001 + 8002) | `launch_vllm_2gpu.sh c3` · `--config c3` |

- replica GPU 1 เปิดค้างไว้ตลอด c1/c2 (nginx_c1/c2 ไม่ชี้ไป) เพื่อประหยัดเวลาโหลดโมเดล และให้ K4 เห็น GPU ทั้ง 2 ใบมีหน่วยความจำ ≥ 500 MB ในช่วง `load`
- แต่ละ replica ใช้เวลาเปิด ~1–2 นาที (โหลด 8 GB + CUDA graph) · loadgen จะเขียน `results/serving/loadgen_raw.jsonl` (ต่อท้ายไฟล์เดิม) และ `summary_<c>.part.json`
- ระหว่าง c3: อัด `evidence/gif/gpu-load.gif` จากหน้า `/telemetry` ของเว็บ (บนเครื่องเรา · ตัวนับ 2 กลุ่ม GPU เพิ่มขึ้น)
- ความจุ c3 อยู่ใน `~/hw/results/serving/summary_c3.part.json` (`capacity`)

## 7. Failover (phase `failover` · 90 วินาที · ทำต่อจาก c3 ทันที)

```bash
bash ~/hw/app/ai/run_all_remote.sh failover <ความจุ c3>
```
= `run_loadgen.py --config failover --capacity-c3 <cap> --kill-cmd "bash ~/hw/app/ai/serve/stop_replica.sh 1"` (N_f = max(1, ⌊cap × 0.5⌋) ผู้ใช้ · หยุด replica GPU 1 ที่วินาทีที่ 30 ±2 · **ไม่เปิดกลับ**ระหว่าง 90 วินาที) →
เขียน `failover_timeline.json` · `summary_failover.part.json` → `--merge` รวมเป็น `summary.json` → `check_summary.py` ต้องขึ้น `RESULT: PASS`
อัด `evidence/gif/gpu-failover.gif` ช่วงวินาทีที่ 25–45 (กลุ่ม GPU 1 `down`, GPU 0 ยังรับงาน) · ตรวจ `grep -c "Connection refused" ~/hw/results/serving/nginx_error.log` > 0 ภายใน 10 วินาทีหลังเวลาหยุด · GPU 1 `memory.used` ต้องลดลงใน heartbeat ภายใน 15 วินาที
NGINX ต้องไม่ตั้ง `proxy_next_upstream_tries` เป็น 1 (ซ้อมแล้ว: ค่า `0` = ลองได้ทุก upstream · หยุด upstream 1 ตัวกลางโหลด คำขอที่ค้างถูกลองซ้ำที่อีกตัว 200 ทั้งหมด · error [40,90) = 0 · `nginx_error.log` มี `connect() failed (111: Connection refused)`) · คำขอที่สตรีมเริ่มแล้วจะลองซ้ำไม่ได้ → นับเป็น `stream_broken` ในช่วง [30,40) ตามที่โจทย์ยอมรับ
หลังครบเวลา (ไม่บังคับ): เปิด GPU 1 กลับ `bash ~/hw/app/ai/serve/launch_vllm_2gpu.sh c3` แล้วใส่ `restart_utc` (หรือใช้ `--restart-cmd` ของ loadgen)

## 8. timelapse / dashboard (คู่ขนานกับ `train` และ `eval`)

- เครื่องมืออยู่ที่ `hw/app/dashboard/` (README.md ของโฟลเดอร์นั้นมีคำสั่งครบ · ซ้อม mock ผ่านแล้วด้วย `bash rehearse.sh` ใน Docker project `dash40`) · **ทำบนเครื่องเรา** · ต้อง `npm install` และ `node save_vast_state.mjs` (ล็อกอิน Vast.ai เอง 1 ครั้ง · state เก็บที่ `_private/vast_state.json` นอก repo) **ก่อนเช่าเครื่อง**
- ตั้ง env `REMOTE_HOST` `REMOTE_PORT` `REMOTE_USER` `SSH_KEY` แล้วเปิด 2 terminal ตอนเริ่ม `setup`: `node dashboard_server.mjs` (หน้า Live Training Dashboard 1280×720 ที่ http://127.0.0.1:19041/ · 4 ช่อง Vast เบลอ · nvidia-smi · กราฟ loss/macro_f1 · eval progress + นาฬิกา UTC · nonce · sha · phase) และ `node capture_timelapse.mjs` (จับภาพ **ทุก 20 วินาที** ช่วง `train`/`eval` เอง ตาม `~/hw/PHASE` · JPEG q70 กว้าง 1280 ≈ 60 KB · `train_0001.jpg…`/`eval_0001.jpg…` · อัปโหลดทันทีไป `~/evidence/evidence/live/timelapse/frames/` · ช้ากว่า 60 วินาทีหลังเวลาในภาพ = ไม่อยู่ในโซ่ K15)
- ก่อนเข้า `teardown` รวมวิดีโอบนเครื่องเช่า: `scp -P <PORT> hw/app/dashboard/make_timelapse_videos.sh root@<HOST>:~/ && ssh -p <PORT> root@<HOST> 'bash ~/make_timelapse_videos.sh'` → `train.mp4` `eval.mp4` (1 fps 1280×720 · ลด crf/ความกว้างเองถ้าเกิน 10 MB · ตัดที่ 180 วินาที)
- ฉาก GPU 3 GIF: `node capture_gpu_scenes.mjs e2e|load|failover` · หลังลบเครื่อง ≤ 60 นาที: `node record_vast_backcheck.mjs` → `vast_backcheck.mp4` · **ดูภาพ/วิดีโอเบลอด้วยตาก่อนใช้จริงทุกครั้ง** (ยังไม่เคยทดสอบกับหน้า Vast.ai จริง)

## 9. ปิดงาน (phase `teardown`)

```bash
bash ~/hw/app/ai/run_all_remote.sh teardown        # echo teardown > PHASE · ปิด nginx · ตรวจไม่มี key ใน conf
vastai show instance <id> --raw   # ลบ extra_env jupyter_token onstart ssh_key -> ~/evidence/evidence/live/vast_instance_end.json
# รวม timelapse (ข้อ 8)
# เครื่องเรา: คัดลอกผลกลับ (ห้ามแก้ไฟล์แม้ 1 ไบต์ — sha256 ต้องตรงกับ heartbeat ล่าสุด)
scp -P <PORT> -r root@<HOST>:~/hw/results ./results-from-gpu
```
จากนั้น: `kill $(cat ~/hw/run/recorder.pid)` (ไม่ใช้ -9) → รอ `~/recorder.log` ขึ้น `exit on signal ... final_push=ok` → ตรวจบน GitHub ว่า commit ล่าสุดมี heartbeat ช่วง `teardown` → ลบเครื่อง (สกิล `vastai`) → ขั้นที่ 7 ของโจทย์กลาง (instances_empty.txt · วิดีโอ Billing ภายใน 60 นาที · vast_billing.csv หลัง 1–24 ชม. · cost.md · ลบ token · tag/Release `hw-final`)

**ไฟล์ที่คัดลอกกลับและที่ที่ไปอยู่ใน repo (`hw/results/`)**

| ไฟล์บนเครื่องเช่า (`~/hw/results/`) | ปลายทางใน repo | หมายเหตุ |
|---|---|---|
| `train/split.json` `DATA-CARD.md` `train-config.json` `train-log.csv` `val-log.csv` `model-card.json` `curves.png` `val_predictions.jsonl` (+ `val-metrics.jsonl`) | `hw/results/train/` | commit |
| `train/weights/adapter.tar.gz` | **Release `hw-final`** เท่านั้น | ไม่ commit (`.gitignore` กัน `weights/`) · sha256 ตรง `model-card.json` |
| `train/adapter/` | — | ไม่ commit |
| `quality/manifest.csv` `baseline_predictions.jsonl` `predictions.jsonl` | `hw/results/quality/` | commit |
| `serving/loadgen_raw.jsonl` `nginx_access.log` `nginx_error.log` (ถ้า > 50 MB → `.gz` ก่อน commit · sha ใน heartbeat เป็นของก่อนบีบอัด) `nginx.conf` `nginx_c1.conf` `nginx_c2.conf` `failover_timeline.json` `summary.json` | `hw/results/serving/` | commit · conf ไม่มี key (อยู่ที่ `/etc/nginx/hw_key.conf`) |
| `serving/summary_*.part.json` `serving/vllm_logs/` | — | ไม่ต้อง commit |
| `~/evidence/` (heartbeat · timelapse · vast_*.json) | branch `evidence-live` (recorder push เอง) | ห้าม push จากเครื่องเราก่อน heartbeat สุดท้าย |

เขียนเองบนเครื่องเรา: `COMPARE.md` (ตัวเลข validation + ตอบผิดบนชุดลับ ≤ 10 รายการจัดกลุ่ม + Overfitting จาก `train-log.csv`/`val-log.csv`) · `SERVING.md` · `E2E.md` · `cost.md`

---

## ประเมินเวลา/งบ (2×RTX 3090 · ราคาโดยประมาณ $0.45–0.6/ชม. ตามที่ตลาดเสนอ — ตรวจราคาจริงก่อนเช่า)

| ช่วง | เวลา (นาที) | หมายเหตุ |
|---|---|---|
| เข้าเครื่อง + recorder + scp | 5 | |
| setup (pip vllm + ดาวน์โหลด) | 10–15 | ขึ้นกับความเร็วเครือข่าย |
| bench | 2 | |
| train | 30–45 | ดูหัวข้อ "ความเสี่ยงด้านเวลา" |
| eval (เปิด vLLM ~2 + val 1,600 คำขอ + ชุดลับ 400 คำขอ) | 8–12 | |
| serve/C1 (ทำบนเครื่องเรา) | 5–10 | เตรียมล่วงหน้าเพื่อลดเวลารอ |
| load c1+c2+c3 | 30–40 | c1 จบเร็ว (ไม่ผ่านที่ N ต่ำ) · c2/c3 ถึง 256–512 ได้ถึง 12 นาทีต่อแบบ |
| failover | 3 | |
| teardown + เก็บไฟล์ | 5–10 | |
| **รวม** | **~100–150 นาที** | ≈ **$1.0–1.5** ที่ $0.5/ชม. |

ลดค่าใช้จ่าย: ซ้อมทุกคำสั่งนี้บน CPU ก่อน (ทำแล้ว) · เตรียมเว็บ/dashboard/GIF/tunnel ให้เสร็จก่อนเช่า · ใช้ `bench` 2 นาทีเลือก config ก่อนเทรน · ต่อเนื่องจาก `load` ไป `failover` ทันที ·
ห้ามทิ้งเครื่องว่างระหว่างอัด GIF/เขียนเอกสาร (ทำเอกสารหลังลบเครื่อง ยกเว้นขั้นที่ต้องการเครื่อง) · ลบเครื่องทันทีหลัง recorder ขึ้น `final_push=ok` · ตรวจ `dph_total` ยังไม่รวมค่า disk/ทราฟฟิก

## ความเสี่ยงด้านเวลาของการเทรน (ประเมิน · **UNMEASURED** — ยังไม่เคยวัดบน 3090 จริง)

> ตัวเลขทั้งหมดในหัวข้อนี้คำนวณจากจำนวน token จริงของข้อมูล + สมมติ MFU ไม่ใช่ผลวัด · ตัดสินด้วย `run_all_remote.sh bench` (1–2 นาที) บนเครื่องจริงก่อนเทรนเสมอ

ข้อมูลจริง (tokenizer Qwen3 · prompt ปัจจุบัน 208 token): 8,000 แถว = **2.11 ล้าน token/epoch** (เฉลี่ย 264 · มัธยฐาน 239 · p95 404 · สูงสุด 570) · การจัดชุดความยาวใกล้กันลด padding เหลือ ~5% (สุ่มล้วน ๆ ได้ 1.4–1.6×)

| สมมติฐาน | ค่า |
|---|---|
| พารามิเตอร์ที่คำนวณต่อ token (รวม lm_head) | ~4.0×10⁹ → LoRA ไม่ ckpt ≈ 4N FLOPs/token (fwd + bwd ของ activation) · เปิด ckpt ≈ 6N (fwd ซ้ำ) |
| RTX 3090 bf16 (FP32 accumulate) peak ~71 TFLOPs · ใช้ได้จริงของ HF eager + LoRA | 20–30 TFLOPs (MFU 30–40%) → ~830–1,250 token/วินาที/GPU เมื่อเปิด ckpt · ~1,250–1,900 เมื่อปิด ckpt |
| QLoRA | ช้ากว่า LoRA ~30% (dequantize) → ไม่ใช้ |
| หน่วยความจำ | น้ำหนัก bf16 ~8 GB + logits (batch 8 × ≤768 × vocab 151,936 → float32 ~3.7 GB ต่อชุด + grad) + activation · คาดจุดสูงสุด ~14–19 GB (ckpt เปิด) · **ไม่ทราบจริง** — `bench` ทดสอบ OOM ด้วย batch ที่ยาวที่สุด |

| config | เวลาต่อ epoch (2 GPU DDP) | 2 epochs |
|---|---|---|
| LoRA + ckpt (ค่าเริ่มต้น) | ~14–21 นาที | ~28–42 นาที |
| LoRA ไม่ ckpt | ~9–14 นาที | ~18–28 นาที (เสี่ยง OOM ที่ batch 8) |
| QLoRA + ckpt | ~19–28 นาที | ~38–56 นาที (ไม่แนะนำ) |
| GPU เดียว (ถ้า GPU 1 ใช้ไม่ได้) | 2× ของแถวบน | 2 epochs ≈ 56–84 นาที → **ไม่ทัน** · ใช้ `--epochs 1` |

บวกโหลดโมเดล ~2 นาที + eval ต่อ epoch ~1–1.5 นาที + bench/tar ~1–2 นาที → ค่าเริ่มต้นจบ ~33–48 นาทีใน `--max-minutes 55` ·
`--auto-fit` วัดความเร็วจริงตอนเริ่มแล้วลด `max_steps` ให้จบทัน (LR schedule ถูกตัดให้ถูกต้อง) · ตัวกันสุดท้าย: หยุดเทรนเมื่อเหลือ < 4 นาที แล้ว eval ท้าย + บันทึก adapter

**config ที่แนะนำ (อนุรักษ์นิยม · ต้องยืนยันด้วย bench)**: LoRA bf16 r=16 α=32 (ทุก linear) · 2 GPU DDP · **2 epochs** · batch 8/GPU × accum 2 (global 32 = 250 step/epoch) · lr 2e-4 cosine warmup 3% · `max_len` 768 (ข้อมูลยาวสุด 570 จึงไม่ตัดข้อมูล · ยาวเกินจะ error ไม่ตัดเงียบ) · gradient checkpointing เปิด ·
ถ่วงคลาส `--class-power 0.5` ภายใน 8,000 แถวที่เลือก (ไม่ดึงแถวนอกรายการ): ต่อ epoch ยังคง 8,000 ตัวอย่าง = neu 41% · neg 28% · pos 23% · `q` 8% (648 ตัวอย่าง = `q` จริง 172 แถว วน ~3.8 รอบ)
**ลำดับถอยเมื่อ bench ไม่เป็นไปตามคาด**: (1) OOM → `--batch-size 4 --grad-accum 4` (2) `est_train_min_planned` > 45 → `--epochs 1` หรือย่อ system prompt (3) `tokens_per_s_per_gpu` < ~600 → หยุดตรวจ (bf16? ครบ 2 GPU? NCCL?) อย่าเทรน (4) GPU ใช้ได้ใบเดียว → `--epochs 1` ด้วย `python train_qwen.py` ไม่ใช้ torchrun
ตัวเร่งที่แรงที่สุด: **ย่อ system prompt** (208 → ~80 token ≈ ลดงานเทรนและ serve ~60%) — ต้องแก้ `prompt.md` ที่เดียวและ **ก่อนเทรน** (ห้ามปรับด้วย split test) · ตัวเร่งรอง: ปิด ckpt (`--no-grad-ckpt --batch-size 4 --grad-accum 4`) ถ้า bench ว่าหน่วยความจำพอ

**งบ**: 2×3090 ที่ ~$0.45–0.6/ชม. · ตารางเวลาด้านบน ~100–150 นาที = $0.75–1.5 → เพื่อให้อยู่ใน ≈ $1.2 ต้องคุม **รวม ≤ ~120 นาที** และราคา ≤ ~$0.6/ชม. (เลือก offer ที่ต่ำ · ไม่ใช้เวลาว่างระหว่างขั้น)

## สิ่งที่ยังพิสูจน์ไม่ได้โดยไม่มี GPU (ความเสี่ยงเฉพาะเจาะจง)

1. **เทรนบน GPU จริง**: ซ้อมแล้วเฉพาะ CPU fp32 (โมเดล 0.5B) และ DDP แบบ gloo · ไม่เคยรัน bf16 + gradient checkpointing (`use_reentrant=False`) + PEFT + DDP + NCCL บน 3090 ในสคริปต์นี้ · ความเร็ว/หน่วยความจำจริงยังไม่รู้ (ใช้ `bench` ตัดสิน) · `NCCL_P2P_DISABLE=1` อาจจำเป็นบนเครื่อง vast
2. **vLLM จริง**: ไม่เคยโหลด adapter ของ PEFT 0.22 ด้วย vLLM รุ่นที่ pip ลงมา (`--lora-modules` · `--max-lora-rank` ≥ rank) · stub จำลองรูปแบบ response ตามที่คาด แต่รูปแบบจริงของ chunk สตรีม/ logprobs ต้องตรวจจาก `val_predictions` 5 บรรทัดแรกก่อนวัดจริง · parse รองรับ token `<|im_end|>` ท้าย logprobs ทั้งมีและไม่มี
3. **`stop_replica.sh`**: ซ้อมใน container Linux แล้ว (ฆ่าทั้ง process group ของ replica GPU 1 รวมลูกที่ cmdline ไม่มีคำว่า vllm · กลุ่ม GPU 0 รอด) แต่ไม่เคยรันกับ vLLM/`nvidia-smi` จริง · ถ้า GPU 1 ไม่ว่างใน 15 วินาที (K11) ให้ `kill -9` ตาม pid จาก `nvidia-smi --query-compute-apps` เอง
4. **NGINX บน Ubuntu ของเครื่องเช่า**: ซ้อมด้วย `nginx:1.27-alpine` ใน Docker เท่านั้น (upstream เป็น IP ของ host ไม่ใช่ 127.0.0.1)
5. **recorder / evidence-live / Vast billing / timelapse**: ไม่ได้รันกับ GitHub และ Vast จริง
6. **คุณภาพโมเดลจริง** (macro_f1 ≥ 0.45 · ดีกว่า baseline ≥ 0.03): ไม่มีตัวเลข · `q` มีเพียง ~4–5 รายการในชุดลับ จึงแกว่งมาก (ดู `DATA-CARD.md`)
7. **จำนวนโทเค็น prompt ตอนแก้ `prompt.md`**: ตัวเลข 208 token ใช้กับ prompt ฉบับร่างปัจจุบัน
