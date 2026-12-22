# ai/ · สคริปต์ฝั่ง GPU (ซ้อมบน CPU/Docker แล้ว · ยังไม่เคยรันบน GPU จริง)

> **สถานะ:** ซ้อมแล้วโดยไม่มี GPU — ข้อมูล · เทรน LoRA บนโมเดลเล็ก (CPU · DDP แบบ gloo) · parse คำตอบด้วย tokenizer Qwen3 จริง · eval/loadgen/failover ผ่าน NGINX (Docker) ไปยัง stub ของ vLLM
> สิ่งที่ยังพิสูจน์ไม่ได้ (เทรน bf16/NCCL จริง · vLLM + LoRA จริง · `stop_replica.sh` · recorder กับ GitHub/Vast) อยู่ท้าย [RUNBOOK.md](RUNBOOK.md)
> ผลที่ได้จากการซ้อมใช้เป็นหลักฐานไม่ได้ (stub ไม่ใช่โมเดลจริง)
> ซ้อมซ้ำ/ตรวจทานทั้งชุดอีกรอบ 2026-12-22 (ไม่มี GPU): data · smoke train + ตัวกันเวลา · test ทั้ง 4 ชุดกับ tokenizer Qwen3 จริง · crosscheck confidence.js · NGINX(Docker)+stub 2 ตัว: eval → check_evidence → loadgen c1/c2/c3 + failover → check_summary
> ซ้อม NGINX ใน Docker: `REH_DIR=<โฟลเดอร์> REH_PORT=18080 docker compose -p voc40b-gpu -f serve/rehearsal.compose.yml up -d` (upstream ใช้ IPv4 ตรง ๆ ของ host เช่น `UP1=192.168.65.254:18001` — ถ้าใช้ชื่อ `host.docker.internal` NGINX จะได้ที่อยู่ IPv6 ด้วยและล็อกมี upstream แปลก ๆ)

| ไฟล์ | หน้าที่ |
|---|---|
| **RUNBOOK.md** | คำสั่งตามลำดับ SSH → teardown จับคู่กับ `phase` ของ recorder · ประเมินเวลาเทรน · ความเสี่ยง |
| `setup_remote.sh` · `run_all_remote.sh` | ติดตั้ง/ตรวจ 2 GPU · รันทีละ stage (`setup bench train eval serve load failover teardown`) |
| `common.py` | ค่าร่วม (`SEED` จาก nonce · prompt จาก `results/train/prompt.md` · `ORDER`) |
| `data/wisesight.py` | ตัวโหลด dataset (ปฏิเสธ split `test`) + เลือกแถวตามสูตรโจทย์ |
| `data/prepare_data.py` | สร้าง `split.json` + `DATA-CARD.md` · `data/check_leak.py` ตรวจ K6 กับ `hidden_eval` |
| `train/train_qwen.py` | LoRA/QLoRA · DDP 2 GPU · `--smoke` (CPU) · `--bench-only` · `--auto-fit` · ตัวกันเวลา · ถ่วงคลาสในแถวที่เลือก |
| `train/chat_format.py` + `test_chat_format.py` | รูปแบบ prompt/คำตอบ/loss mask (ทดสอบกับ tokenizer จริง) · `train/make_curves.py` |
| `eval/parse_answer.py` + `test_parse_answer.py` | แปลงคำตอบ vLLM → `{label, conf_pct}` (ใช้ร่วมทุกที่) · `crosscheck_confidence.py` เทียบกับ `web/lib/confidence.js` |
| `eval/run_eval.py` | วัดผ่าน NGINX (ORDER · 4 พร้อมกัน) บน hidden_eval หรือ `--val` · `make_fake_hidden.py` ชุดปลอมสำหรับซ้อม |
| `eval/metrics.py` + `test_metrics.py` | `macro_f1` `recall_neg` `accuracy_pct` · `check_evidence.py` ตรวจ K7/K8/K9 เบื้องต้น |
| `loadgen/run_loadgen.py` · `check_summary.py` | closed-loop stream + failover · คำนวณ summary ซ้ำแบบอิสระ (K10/K11) |
| `serve/nginx.conf` · `render_nginx.sh` | config จริง (127.0.0.1:8001/8002) · render พารามิเตอร์ + c1/c2 + ไฟล์ key (ไม่ commit) |
| `serve/launch_vllm_2gpu.sh` · `stop_replica.sh` | เปิด/ปิด replica ต่อ GPU (c1 c2 c3) · หยุดทั้งกลุ่ม GPU 1 สำหรับ failover |
| `serve/stub_vllm.py` · `rehearsal.compose.yml` | stub OpenAI-compatible (stream + logprobs + usage) · NGINX ใน Docker สำหรับซ้อม (ไม่ใช้เป็นหลักฐาน) |

รันเทสต์: `TOK_DIR=<tokenizer Qwen3> python -m unittest discover -s eval -p "test_*.py"` และ `python -m unittest discover -s train -p "test_*.py"`
