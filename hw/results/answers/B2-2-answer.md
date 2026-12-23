# B2-2 · คำตอบของ AI

> ไฟล์นี้เป็นสำเนาของ `B1-2` (พรอมต์/คำตอบชุดเดียวกัน ใช้กับหลายขั้น: B1, B2)

- ขั้น: B1, B2
- ผู้ตอบ: Claude Code subagent general-purpose (claude-sonnet-5-5)
- พรอมต์ที่ตอบ: [B2-2-prompt.md](B2-2-prompt.md)
- ข้อความด้านล่างคือคำตอบ/รายงานฉบับสุดท้ายของ AI ตรงตัว (ปกปิดเฉพาะ nonce)
- ไฟล์ที่ส่งมอบ (อยู่ที่อื่นใน repo): `../../plan/blocks.json` · `../../plan/PLAN.md` · `../../app/`

---

## รายงาน Track B ข้อ 2 VoiceOfCustomer (tag hw-40b-0f4bd9)

ฝั่งเว็บ โหมด mock รันจริงและผ่านทั้งหมด ส่วนสคริปต์ฝั่ง GPU ยังเป็นร่างที่ไม่เคยรันบน GPU ทุกอย่างอยู่ใน `D:\workspace\videcode_exam\CWN_id40\cwn-id40-track-b\` ไม่ได้เขียนนอก repo, ไม่ได้ commit/push, ไม่ได้ยุ่งกับ track-a

### สิ่งที่รันจริง
- **Unit test:** `node --test hw/test/rules-explain.test.mjs` ผ่าน 58 จาก 58, fail 0 ครอบ TEST-DATA §1, §2, §6 (Retry-After), §7 (G8), §8 (G9/G10), §11 (conf_pct) และ parse JSON เสีย
- **Smoke test:** `docker compose -p voc40b up -d --build` ด้วย `WEB_PORT=3450` แล้วรัน `node hw/test/smoke.mjs`
  - ผ่านทั้งหมดรวมการหยุด mock-ai-1 (`SMOKE_FAILOVER=1`) 135 จาก 135 รอบแรก, รอบที่ 2 (ไม่มี failover) 133 จาก 133 fail 0
  - เรียกผ่าน HTTP/API เท่านั้น ไม่ได้เปิดเบราว์เซอร์ (Playwright extension ต่อไม่ได้ในเครื่องนี้) จึงยังไม่ได้ตรวจ UI ที่ render ฝั่ง client เอง
- **BUG_MODE=1:** smoke จับได้ B1 (`[[neg:80]]` เป็น WARN), B2 (`[[pos:50]]` และ `[[neu:50]]` เป็น WARN) และ B3 (poison ได้ attempts=4) ส่วนกติกาอื่นยังถูก ตั้งกลับเป็น 0 แล้ว
- **เมตริก Python:** `eval/test_metrics.py` ผ่าน 3 test ตัวอย่างมือ 8 ข้อความได้ macro_f1 0.683, recall_neg 0.667, accuracy 62.5
- **py_compile:** ผ่านทุกไฟล์ใน `app/ai/` และ shell script ผ่าน `bash -n`
- **ทดสอบสคริปต์กับ mock-ai:** `run_loadgen.py` (ใช้ `--warmup-s 1 --measure-s 3`) และ `run_eval.py` ได้ผลถูกต้อง
- **เก็บกวาด:** `docker compose -p voc40b down -v` แล้ว ไม่มี container ค้าง `.env` และ `logs/*.log` ถูก gitignore

### ไฟล์หลัก (ใต้ `hw/`)
- **Compose/mock/nginx:** `app/docker-compose.yml`, `app/.env.example`, `app/mock-ai/{server.js,Dockerfile}`, `app/nginx/default.conf.template` (key แทนค่าด้วย envsubst จาก `AI_API_KEY`)
- **เว็บ:** `app/web/` (Next 14.2.35 + custom `server.js`; `lib/` มี rules, confidence, lines, dispatcher, batches, schema, queries, upstreams; `app/` มีหน้าทั้ง 5 และ API ทั้งหมด)
- **Test:** `test/rules-explain.test.mjs`, `test/smoke.mjs`
- **แผน:** `plan/blocks.json` (14 บล็อก, 6 สกิล, acyclic, `done=true` เฉพาะ B01–B07 และ B09) และ `plan/PLAN.md`
- **GPU draft:** `app/ai/{README.md,common.py,train/train_qwen.py,serve/{launch_vllm_2gpu.sh,nginx.conf,render_nginx.sh},eval/{run_eval.py,metrics.py,test_metrics.py},loadgen/run_loadgen.py}`
- **อื่นๆ:** `results/train/prompt.md` (ร่างแรก), `docs/DESIGN.md` §11 "Implementation notes", `.gitignore` ที่ root ของ repo (สร้างใหม่)

### ที่ยังไม่ได้ทำหรือยังไม่ทำงาน
- **GPU:** สคริปต์ train/serve/eval/loadgen/nginx ฝั่ง GPU ยังไม่เคยรันบน GPU จริง (SEED=4035676113 และสูตร split ตรวจซ้ำแล้ว แต่ยังไม่ได้ตรวจ `train_qwen.py` ว่าโหลด dataset ได้จริง)
- **Playwright e2e และ BUG-HUNT:** ไม่ได้ทำ
- **เอกสารและหลักฐานที่ไม่มี:** ไม่มี `agent-team/` log, `dag.png`, `gantt-*.png`, `plan/REPORT.md`
- **B08 (review) และ B10–B14:** ยังไม่ได้ทำ

### ข้อที่ต่างหรือตีความเพิ่มจากเอกสาร (รายละเอียดใน DESIGN §11)
- **`X-Attempt`:** web ส่ง header นี้ให้ mock เพื่อให้ `fail2` ตอบ 500 สองครั้งแรกถูกต้อง เพราะ NGINX กระจายการลองซ้ำไปคนละ replica ได้ ตัวนับต่อ replica อย่างเดียวจึงไม่พอ (vLLM จริงไม่สนใจ header นี้)
- **Dispatcher:** อยู่ใน `server.js` ของ web ส่วน `attempts` เพิ่มตอนส่งเสร็จ และตัวนับ G4 นับเฉพาะการหยิบครั้งแรก
- **`/results`:** เรียงด้วยลำดับรับ `ord DESC` ต่อรายการ รวมในชุดเดียวกัน
- **`isRed`:** เทียบกับค่า ok_rate ที่ปัดแล้ว
- **`X-Upstream` และ `data-state`:** `X-Upstream` ที่มีหลายที่อยู่ ตัวสุดท้ายคือที่ตอบ ตัวก่อนหน้านับว่าล้มเหลว (ใช้ตัดสิน `data-state`)
- **`/api/test/reset`:** ใช้ `DELETE` แทน `TRUNCATE` เพราะ TRUNCATE ชน deadlock กับ worker ตอนรัน smoke
- **Endpoint เพิ่ม:** `POST /api/items/:id/resubmit` (ส่ง ERROR ใหม่), `GET /api/me`, `/api/report`, `/api/report/csv`, `/api/telemetry`

### หมายเหตุ
- Docker Desktop ไม่ได้รันตอนเริ่ม ผมสั่งเปิดเอง
- ตอน build รอบแรก docker network มี `tls: bad record MAC` ครั้งเดียว build ซ้ำแล้วผ่าน
- ลบ `web/node_modules` ในเครื่องแล้ว (gitignore อยู่)
- ผลรัน smoke ทั้งหมดมาจากพอร์ต 3450 เท่านั้น
