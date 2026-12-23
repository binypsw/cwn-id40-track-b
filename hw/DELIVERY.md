# DELIVERY · รายงานส่งมอบ VoiceOfCustomer (แทร็ก B · ข้อ 2)

พนักงาน: เลขผู้สอบ 40 · tag `hw-40b-0f4bd9` · instance Vast.ai `67457698` (ลบแล้ว) · เขียนจากไฟล์ดิบใน repository นี้ ตัวเลขทุกค่าอ้างได้ที่ไฟล์ที่ระบุ · สิ่งที่ไม่ได้ทำ/ไม่ได้ตรวจ ระบุว่า **ยังไม่ได้รัน** หรือ **ไม่ทราบ** ตรง ๆ

## 1. สรุปผู้บริหาร

| เรื่อง | ผล | ที่มา |
|---|---|---|
| เว็บโหมดจำลอง (`BUG_MODE=0`) | Playwright **97 TC ผ่าน 97 · ไม่ผ่าน 0** (rev.2 · รัน 2026-12-23) · unit test 63/63 ตามรายงาน · **ผมไม่ได้รันซ้ำในรอบเขียนเอกสารนี้** | `test/TEST-REPORT.md` · `test/evidence/run-rev2-normal.log` |
| Bug hunt (`BUG_MODE=1`) | ล้ม 6 TC จาก 3 กลุ่มกติกาที่ถูกบิด (R1 · R3 · G5) → จับได้ 3/3 | `test/BUG-HUNT.md` |
| คุณภาพโมเดล (validation 800 ข้อความ) | `macro_f1` Baseline **0.456** → ที่เทรน **0.602** (**+0.146**) · accuracy 52.0 → 69.8 · `recall_neg` 0.726 → 0.748 | `results/train/COMPARE.md` |
| คุณภาพโมเดล (ชุดวัดผลลับ 200 ข้อความ) | **ไม่ทราบ** (เฉลยอยู่กับผู้สอน) · predictions ครบ 200 บรรทัดต่อไฟล์ · ไม่ระบุ `id` ที่ตอบผิด (M4b ทำไม่ได้ · ดู COMPARE.md ข้อ 3) | `results/quality/` |
| การเทรน | LoRA rank 16 · 2 epoch · 500 step · **1,779 วินาที (29.7 นาที ≤ 60)** · เลือก `epoch-1` (val `macro_f1` 0.600 → 0.592 ที่ epoch 2) | `results/train/model-card.json` · `train-config.json` · `val-log.csv` |
| ความจุ Serving (SLO p95 TTFT ≤ 2,000 ms · p5 speed ≥ 15.0 · error < 1%) | c1 = **8** · c2 = **32** · c3 = **64** · c2 ÷ c1 = **4.00** · c3 ÷ c2 = **2.00** · error 0% ทุกขั้น | `results/serving/SERVING.md` · `summary.json` |
| Failover (32 ผู้ใช้ · หยุด GPU 1 ที่ t0+30.001 วินาที) | error [0,30) = 0 · [30,40) = 16 (stream ขาด 12) · [40,90) = 0 → **ผ่าน** | `results/serving/failover_timeline.json` · `SERVING.md` ข้อ 5 |
| E2E บน GPU (10 รายการ) | request_id **10/10 พบ** ใน `nginx_access.log` · ทั้ง 2 กลุ่ม GPU (5 + 5) | `results/deploy/E2E.md` |
| ค่าเช่า GPU | **$1.285** ตาม `vast_billing.csv` (หน้า Billing ที่ 07:49Z แสดง $1.26 · บิลออกช้า) · คำนวณจากราคา × เวลา ≈ $1.204 · **มี `vast_billing.csv` แล้ว (push `evidence-live`)** | `results/cost.md` |
| ทีม AI (`dag-planner` + `agent-team`) | **ไม่ได้รัน** · ไม่มี ledger / `REPORT.md` / `gantt-actual.png` | ข้อ 5.8 |

### ข้อสรุปว่าส่งมอบได้หรือไม่ (ตาม Exit Criteria ใน `test/TEST-PLAN.md` §6)

**ส่งมอบได้แบบมีเงื่อนไข:** เว็บโหมดจำลองผ่านทุก TC ที่เขียนไว้ · ผล GPU ครบตามกติกา (ทั้ง 3 แบบ + failover + e2e) · แต่ยังมีรายการ **ค้าง/ไม่ได้ตรวจ** ที่เปิดเผยในข้อ 5–6: `vast_billing.csv` ยังไม่มี (E1a/K12) · ผลบนชุดลับไม่ทราบ · M4b ทำไม่ได้ · `gpu-failover.gif` ไม่เห็นสถานะ `down` · เกตที่เลื่อน MG-1…MG-9 ของ Test Plan ยังไม่ได้รัน · ทีม AI ไม่ได้รัน · ผมไม่รู้ผลของชุดทดสอบลับของผู้สอน

| Exit Criteria (`TEST-PLAN.md` §6) | ผล | หมายเหตุ |
|---|---|---|
| E1 P0 ผ่าน 100% | ✅ | 97/97 ผ่านทั้งชุดตาม `TEST-REPORT.md` (ไม่ได้รันซ้ำรอบนี้) |
| E2 ผ่านรวม ≥ 95% | ✅ | 100% |
| E3 web defect ระดับสูงที่เปิดอยู่ = 0 | ✅ | ไม่พบ (`TEST-REPORT.md` "ข้อบกพร่องของเว็บที่พบ") |
| E4 TC ขั้นต่ำของโจทย์ §9 (17 ข้อ) | ✅ | ผ่านทั้งหมด |
| E5 FR/BR มี TC ≥ 1 | ✅ | ตาราง Traceability `TEST-PLAN.md` §4 |
| E6 ชุด 30 ข้อความ ≤ 60 วินาที | ✅ | TC-G1-3 |
| E7 GIF ครบทุก TC · ≤ 1.5 MB | ตามรายงาน | `TEST-REPORT.md` ระบุ GIF 97 ไฟล์ · ผมไม่ได้ตรวจขนาดซ้ำ |
| E8 รันซ้ำ 2 รอบติด ผลเหมือนกัน | ⚠️ | รอบ rev.2 ติดแรกล้ม TC-G9-5 (flaky · จัดเป็นสคริปต์ผิด · แก้แล้ว) · รอบเต็มหลังแก้ผ่าน 97/97 · ยังไม่ได้รัน 2 รอบติดหลังแก้ (ตาม `TEST-REPORT.md`) |
| E9 `BUG_MODE=1` ไม่ผ่าน ≥ 3 กติกา | ✅ | 3 กลุ่ม (R1 · R3 · G5) |
| E10 unit test 63 ข้อ | ✅ ตามรายงาน | ไม่ได้รันซ้ำรอบนี้ |
| E11 เกต MG-1…MG-9 มีหลักฐาน | ❌ **ยังไม่ได้รัน** | `TEST-PLAN.md` §8 |

## 2. User Story → Requirement → Test Case → ผล (เฉพาะ Must)

ผลของ TC มาจาก `test/TEST-REPORT.md` (รอบ rev.2 · 97 TC · ผ่าน 97) · ที่มาของ FR/BR/NFR: `docs/REQUIREMENTS.md` §5 · AC: `docs/USER-STORIES.md` · TC ต่อ AC: `test/TEST-PLAN.md` §2 และ §4 · การจับคู่ US → TC ในตารางนี้ผมจัดจากหัวข้อ AC กับตาราง Traceability (BR/FR → TC) ไม่ใช่ตารางที่มีอยู่เดิมใน Test Plan (Test Plan จัดตาม FR/BR ไม่ใช่ตาม US) · TC ทั้งหมดเป็น **โหมดจำลอง (AI_MODE=mock)** ยกเว้นแถว GPU

| User Story | เรื่อง | Requirement (FR · BR · NFR) | Test Case | ผล |
|---|---|---|---|---|
| US-01 | ส่งเป็นชุด 1–30 ข้อความ | FR-03 FR-04 FR-07 FR-14 · G1 · NFR-10 | G1-2, G1-3, Q-1, Q-2, RES-1 | **PASS 5/5** |
| US-02 | ชุดว่าง/เกิน 30 ถูกปฏิเสธ | FR-05 · G1 | G1-1, G1-4 | **PASS 2/2** |
| US-03 | ยาว > 500 / บรรทัดว่างถูกปฏิเสธทั้งชุด | FR-04 FR-05 FR-24 · G2 | G2-1, G2-2, G2-3, G2-4, G2-5, G2-7, G2-8 | **PASS 7/7** |
| US-05 | ด่วน ≤ 5 | FR-03 FR-05 · G3 | G3-1, G3-2 | **PASS 2/2** |
| US-06 | ด่วนแซง แต่ปกติไม่ค้าง (4 : 1) | FR-08 · G4 | G4-1, G4-2, G4-3, G4-4, G4-5 | **PASS 5/5** |
| US-07 | บ่นมั่นใจ ≥ 80 → ALERT | FR-13 · R1 G7 | R1-2, R1-3, R1-5 | **PASS 3/3** |
| US-08 | บ่นมั่นใจ < 80 → WARN | FR-13 · R1 | R1-1, R1-4 | **PASS 2/2** |
| US-09 | คำถาม → WARN เสมอ | FR-13 · R2 | R2-1, R2-2, R2-3, R2-4, R2-5 | **PASS 5/5** |
| US-10 | ชม/เฉย ๆ ที่ conf < 50 → WARN · ≥ 50 ปกติ | FR-13 · R3 | R3-1, R3-2, R3-3, R3-4, R3-5, R3-6 | **PASS 6/6** |
| US-11 | สั้น < 3 ตัวอักษร / ประเภทแปลก → INVALID (ชนะกติกาอื่น) | FR-13 FR-24 · R4 G7 | R4-1…R4-8, PRI-1, PRI-2, PRI-3 | **PASS 11/11** |
| US-13 | แก้ผลพร้อมเหตุผล ≥ 10 ตัวอักษร (เฉพาะ reviewer) | FR-15 · G8 G12 | G8-1, G8-2, G8-3, G8-4, G8-5, G8-6, RBAC-4 | **PASS 7/7** |
| US-14 | ย้อนดูผลเดิม ผู้แก้ เวลาแก้ (**ตรวจได้บางส่วน**) | FR-15 FR-14 · G8 | G8-2, G8-3 (ตรวจเฉพาะสถานะเดิม `data-original-status` คงค่า) | **PASS 2/2 ในส่วนสถานะเดิม** · ผู้แก้/เวลาแก้ในตาราง overrides **ยังไม่ได้ตรวจ** (MG-7 ยังไม่ได้รัน · ดูข้อ 3) |
| US-15 | รายงานรายวันแยกทีม | FR-16 · G9 | G9-1, G9-3, G9-4, G9-6, G9-7 | **PASS 5/5** |
| US-16 | สูตร % ปกติ (ไม่นับ INVALID/ERROR · ใช้ผลหลังแก้ · NA · เวลาไทย) | FR-16 · G9 | G9-1…G9-7 | **PASS 7/7** (เส้นแบ่งวันเที่ยงคืน ICT = MG-2 **ยังไม่ได้รัน**) |
| US-17 | % ปกติ < 60.0 ขึ้นสีแดง | FR-16 · G10 | G9-2, G10-1, G10-2 | **PASS 3/3** (59.9 แดง · 60.1 ไม่แดง) |
| US-19 | เห็น/ส่งงานเฉพาะทีมตัวเอง | FR-02 FR-14 · G12 · NFR-15 | RBAC-1, RBAC-4, RBAC-5, RBAC-6 | **PASS 4/4** |
| US-20 | admin เห็นเฉพาะสถานะระบบ | FR-02 FR-18 · G12 · NFR-07 NFR-15 | RBAC-2, RBAC-3, RBAC-6, TEL-1 | **PASS 4/4** (NFR-07 ส่วน "ไม่เรียก AI ภายนอก" ตรวจจากโค้ดเท่านั้น) |
| US-21 | ความเร็ว: p95 TTFT ≤ 2,000 ms · p5 speed ≥ 15.0 · error < 1% | FR-09 · NFR-01 NFR-02 NFR-03 | วัดจริงบน GPU (ไม่ใช่ TC Playwright): `results/serving/summary.json` | **ผ่านเมื่อผู้ใช้พร้อมกัน ≤ 64** (แบบ c3 · TTFT p95 178 ms · p5 speed 25.4 tps · error 0%) · **ไม่ผ่านที่ 128** (p5 speed 14.831) → ความจุ 64 |
| US-22 | `macro_f1` ≥ 0.450 บนชุดลับ · ดีกว่า Baseline ≥ 0.030 | FR-09 FR-10 · NFR-04 NFR-05 NFR-12 NFR-13 | `results/train/COMPARE.md` · `results/quality/` | validation: 0.602 (≥ 0.450 ✓) · +0.146 (≥ 0.030 ✓) · **ชุดลับ: ไม่ทราบ** · NFR-12 เทรน 1,779 วินาที ✓ · NFR-13 seed 4035676113 = `int(sha256(NONCE)[:8],16)` · split คำนวณซ้ำตรง ✓ |
| US-23 | เพดานคิว: P+n ≤ 200 รับ · 201 → 429 + `Retry-After` | FR-06 · G6 | G6-1, G6-2, G6-3, G6-4, G6-5, G6-7, G6-9, G6-10 | **PASS 8/8** (นับ `PROCESSING` ใน P = MG-8 ยังไม่ได้รัน) |
| US-24 | ชุดด่วนเข้าได้แม้คิวปกติเต็ม | FR-06 · G6 G3 | G6-6, G6-8, G3-1 | **PASS 3/3** |
| US-25 | ความเป็นส่วนตัวและ key | FR-09 · NFR-07 NFR-08 NFR-11 | FO-1 (บางส่วน) · K7: request_id ทุกบรรทัดของ predictions/loadgen พบใน `nginx_access.log` 1:1 (`logs/eval_run2.txt` · ตรวจเพิ่ม: loadgen 116,808/116,808) · สแกนความลับ (ข้อ 5.9) | ส่วน "ไม่ส่งข้อความออกนอกเครื่อง" และ NFR-11 ✓ · **Bearer ผิด/ไม่มี → 401: ยังไม่ได้ทดสอบ** (MG-3 ยังไม่ได้รัน · ไม่มีบรรทัด 401 ในล็อก NGINX) |
| US-26 | GPU 1 ดับ GPU 0 รับต่อ · ลบเครื่องเมื่อเสร็จ | FR-18 · NFR-06 NFR-11 | FO-1, FO-2 (mock) · failover บน GPU จริง (`results/serving/`) · `instances_empty_B.txt` | mock ผ่าน · GPU: error [40,90) = **0** ✅ (16 error ที่ช่วง [30,40) ตอนหยุด) · ลบเครื่อง: `instances_empty_B.txt` = `[]` ที่ 07:48:06Z (ไฟล์อยู่ใน `evidence-live` ยังไม่ push) |

Should / Could:

| User Story | เรื่อง | Requirement | Test Case | ผล |
|---|---|---|---|---|
| US-04 (Should) | ตัวอักษรอย่างเดียว ไม่รับไฟล์ | FR-03 · G2 | G2-6, UI-1 | PASS 2/2 |
| US-12 (Should) | ลองซ้ำ ≤ 3 ครั้ง · ERROR · ส่งใหม่ได้ | FR-11 FR-12 FR-23 · G5 · NFR-14 | G5-1, G5-2, G5-3, G5-4 | PASS 4/4 · NFR-14 (กู้ `PROCESSING` ค้าง) = MG-1 **ยังไม่ได้รัน** |
| US-18 (Should) | ดาวน์โหลด CSV | FR-17 · G11 | G11-1 | PASS 1/1 |
| US-27 (Could) | มุมมอง "ต้องจัดการก่อน" | FR-14 | — | **ไม่ได้ทำ** (นอกขอบเขตเกณฑ์ตรวจ · `TEST-PLAN.md`) |

## 3. สิ่งที่ Test Plan ระบุเป็น "เกตที่เลื่อน" (MG-1…MG-9) — **ยังไม่ได้รัน**

ตาม `test/TEST-PLAN.md` §8 และ `TEST-REPORT.md` "สิ่งที่ TC ชุดนี้ไม่ได้พิสูจน์": MG-1 (NFR-14 กู้ `PROCESSING` ค้าง 90 วินาที) · MG-2 (เส้นแบ่งวัน ICT) · MG-3 (Bearer ผิด/ไม่มี key → 401/403 และ body ที่ส่งไป AI) · MG-5 (timeout 60 วินาที · JSON เสียแบบมี DB) · MG-7 (ตาราง overrides: ผู้แก้ + เวลา) · MG-8 (นับ `PROCESSING` ใน P) ฯลฯ — ต้องแตะ DB/docker/นาฬิกา ซึ่ง E2E black-box ทำไม่ได้ · ผมไม่ได้รันข้อใดเลย จึง **ไม่นับเป็นผ่าน**

## 4. ผล Serving และโมเดล (สรุป · รายละเอียดใน `results/serving/SERVING.md` และ `results/train/COMPARE.md`)

| รายการ | ค่า |
|---|---|
| ความจุ c1 · c2 · c3 | 8 · 32 · 64 |
| อัตราส่วน c2 ÷ c1 · c3 ÷ c2 | 4.00 · 2.00 |
| คอขวด | c1: throughput คงที่ ≈ 6.4–6.6 rps (`--max-num-seqs 1`) · TTFT p95 โตตามคิว (1,179 ms ที่ N=8 → 2,457 ที่ N=16) · c2/c3: ล้มที่ p5 speed (14.963 · 14.831 tps) ไม่ใช่ TTFT (267 · 265 ms) |
| Failover | stop = t0+30.001 s · error [0,30)=0 · [30,40)=16 (stream ขาด 12) · [40,90)=0 · nginx_error 16 บรรทัด `prematurely closed` ตรงกับ 16 error |
| ความอ่อนไหวของ c2 | p5 speed ที่ N=64 ได้ 14.963 (รอบสุดท้าย) vs 15.038 (รอบที่ถูกทิ้ง) → ความจุ c2 รอบที่ถูกทิ้งเป็น 64 · รายงานรอบสุดท้ายเป็น 32 ตามที่ส่ง |
| โมเดล (validation) | `macro_f1` 0.456 → 0.602 · F1 pos 0.426→0.563 · neu 0.514→0.738 · neg 0.710→0.754 · q 0.174→0.353 |
| Overfitting | val_loss 0.0976 (ep1) → 0.1043 (ep2) ขณะ train_loss ลดลง · เป็นสัญญาณเล็กน้อย ไม่ยืนยันทางสถิติ |

## 5. ข้อจำกัดและเหตุการณ์ผิดปกติ

### 5.1 รอบ run1 ถูกทิ้ง: SSH tunnel ตาย และ `curl /health` ไม่มี key 1 ครั้ง

รอบแรกของ eval → load → failover (05:52Z–06:36Z) ถูกทิ้งทั้งรอบ: **SSH tunnel ตาย** ทำให้เว็บโหมด GPU (ที่อัดฉาก GIF) ต่อ NGINX ไม่ได้ (`connect_error`) · และผู้ช่วย AI ที่ทำงานกับผมส่ง **`curl /health` ไป NGINX โดยไม่มี key 1 ครั้ง** (05:59:11Z) ทำให้ล็อกรอบนั้นมี 1 บรรทัดที่ upstream = `-` (404) · รอบนี้ไม่ได้ใช้ส่งผล เก็บไว้ที่ `results/serving/discarded/run1/` พร้อมผลชุดลับรอบแรก · ตัวเลขของ 2 รอบเทียบกันใน `SERVING.md` ข้อ 7 (ความจุ c2 ต่างกัน 64 กับ 32) · ล็อกรอบสุดท้ายไม่มีบรรทัดแบบนี้ ไม่มีบรรทัดที่ status ไม่ใช่ 200 และ request_id ไม่ซ้ำ

### 5.2 Eval ทำ 2 รอบ

validation + ชุดลับ รันที่ 05:52:58Z (รอบแรก · `macro_f1` 0.454 / 0.603) และ 06:54:38Z (รอบสุดท้าย · 0.456 / 0.602) เพราะล้างโฟลเดอร์ `serving/` หลังทิ้ง run1 เพื่อให้ `nginx_access.log` ต่อเนื่องเป็นไฟล์เดียว · ผลรอบแรกเก็บไว้ในล็อก `results/logs/eval.txt` และ predictions ชุดลับที่ `discarded/run1/` · `val_predictions` ของรอบแรกถูกเขียนทับ (มีเฉพาะตัวเลขใน log) · `COMPARE.md` ข้อ 2

### 5.3 ลำดับใน `nginx_access.log` และคำขอจากเว็บที่ไม่อยู่ใน `loadgen_raw.jsonl`

ล็อกหลักเรียง eval → e2e → c1 → c2 → c3 → failover (ไฟล์เดียว 118,908 บรรทัด) · มีคำขอจากตัวป้อนของเว็บ 86 รายการ (ระหว่าง c3 40 · ระหว่าง failover 46) และ e2e 10 รายการที่ไม่อยู่ใน `loadgen_raw.jsonl` ตามที่เป็นจริง (loadgen_raw ไม่นับคำขอเหล่านี้) · ตัวเลขใน `summary.json` ไม่รวมพวกนี้ · `SERVING.md` ข้อ 6

### 5.4 ภาพ timelapse ช่วง `eval` มีช่องว่างระหว่าง 2 รอบ eval

เฟรม `eval_0001`–`eval_0061` ครอบคลุม eval 2 รอบ: ≈ 05:43–05:57Z (รอบแรก) และ ≈ 06:46–06:57Z (รอบสุดท้าย) · ช่วงเวลา ≈ 05:57Z–06:46Z ไม่มีเฟรม `eval` (เฟรมเหล่านี้อยู่บน `evidence-live` ไม่ใช่ใน `main` · ผมไม่ได้เปิดดูเฟรมประกอบเอกสารนี้ และตัวเลขเวลาข้างต้นมาจากบันทึกของผู้สอบ ไม่ได้ตรวจจากไฟล์) · timelapse ของโจทย์กลางครอบเฉพาะ `train` และ `eval` · ไม่มี timelapse ช่วง load/failover (โจทย์ไม่กำหนด)

### 5.5 `gpu-failover.gif` ไม่เห็นสถานะ `down` (ตรงไปตรงมา)

โจทย์กลางขั้นที่ 6 ต้องเห็น "กลุ่ม GPU 1 เปลี่ยนเป็น `down`" ที่ช่วงวินาทีที่ 25–45 · ผมแยกเฟรมของ `gpu-failover.gif` (ยาว 19.5 วินาที · 960×540 · เฟรมที่ผมดูระบุ `2026-12-23T07:28:41.891Z`) แล้วพบว่า **คอลัมน์สถานะของ `127.0.0.1:8002` เป็น `up` ตลอดทุกเฟรมที่ดู** (หน้า `/telemetry` ไม่แสดง `down`) ที่เห็นได้คือตัวนับ: `DONE` เพิ่ม 70 → 83 → 88 → 94 · จำนวนคำตอบของ 8001 เพิ่ม 33 → 41 → 45 → 51 ขณะที่ของ 8002 เพิ่ม 37 → 42 → 43 แล้วคงที่ที่ **43** ในเฟรมท้าย (ขณะ 8001 เพิ่มต่อ) · ซึ่งสอดคล้องกับ GPU 1 หยุดรับงาน แต่ **ภาพนี้ไม่ได้แสดงสถานะ `down` ตามที่โจทย์ต้องการ** · หลักฐานว่า GPU 1 ถูกหยุดจริงอยู่ที่ `failover_timeline.json` · `nginx_error.log` (16 `prematurely closed` + 5 `connect() failed` ที่ 127.0.0.1:8002) · และการที่ไม่มีบรรทัดใน `nginx_access.log` หลังเวลาหยุดที่ตอบสำเร็จจาก 8002 · `ERROR=120` ที่เห็นในภาพเป็นตัวนับสะสมของเว็บ ไม่ทราบที่มา (ดู `E2E.md`) · ยังไม่ได้ตรวจ `gpu-load.gif` เทียบกับตัวเลขอย่างละเอียด

### 5.6 Prompt ไม่ได้ถูกย่อ

system prompt ที่ใช้ทั้งเทรน · eval · loadgen คือฉบับเดิมประมาณ 208 token (`results/train/prompt.md` · sha256 ของไฟล์ตรง `prompt_sha256` ใน `train-config.json`) · **ไม่ได้ย่อ prompt** เพื่อเพิ่มความเร็วหรือความจุ Serving · บรรทัดสถานะ "ร่างแรกที่ยังไม่ได้ทดสอบกับโมเดลจริง" ใน `prompt.md` เป็นข้อความเก่าที่ไม่ได้แก้ (ไฟล์คัดลอกมาจากเครื่องเช่า ห้ามแก้)

### 5.7 การตั้งค่าเครื่องเช่าที่ไม่เป็นไปตามสคริปต์เดิม

ระหว่าง setup/เทรน/เปิด serving ต้องแก้หรือติดตั้งเพิ่มบนเครื่องเช่า (ผมระบุตามที่ผู้สอบบันทึก · ที่ตรวจจากล็อกได้ระบุไฟล์):
- ใช้ **mirror ของ PyPI (tuna)** ตอน setup (ตามบันทึกของผู้สอบ · ไม่ได้ตรวจจากล็อก setup)
- อัปเกรด **brotli** (ตามบันทึกของผู้สอบ · ไม่ได้ตรวจจากล็อก)
- ติดตั้ง **gcc** เพราะ kernel liger/triton ต้องใช้ตัวคอมไพล์ C: `logs/bench.txt` มี `RuntimeError: Failed to find C compiler` ก่อนแก้ แล้วรัน `bench2` / `train` ผ่าน
- แก้ `render_nginx.sh`: เพิ่ม `map_hash_bucket_size 128` ในไฟล์ key include เพราะ key 48 ตัว + `Bearer ` ใหญ่เกิน bucket ค่าเริ่มต้น (ดู `git diff hw/app/ai/serve/render_nginx.sh` · **ยังไม่ได้ commit**)
- `stop_replica.sh` ถูกเรียกครั้งแรกด้วย `Permission denied` (`logs/load.txt`) ก่อนปรับสิทธิ์ · และมีข้อความ `Permission denied`/`No such process` ใน `logs/load2.txt` · `logs/failover.txt` ตอน kill กลุ่มโปรเซส (ข้อสันนิษฐาน: สคริปต์อ่าน `/proc/<pid>/environ` ของโปรเซสที่ไม่มีสิทธิ์/หายไปแล้ว · ผลที่เห็นคือ `kill -9` กลุ่มโปรเซสสำเร็จ ตามที่ NGINX ไม่เห็นคำตอบจาก 8002 อีกหลังเวลาหยุด)

### 5.8 ทีม AI (`dag-planner` + `agent-team`) **ไม่ได้รัน**

`hw/agent-team/` มีเพียง `.gitkeep` · ไม่มี `board.md` · `state.json` · `ledger.jsonl` · `plan/REPORT.md` · `plan/gantt-actual.png` · มีเฉพาะ `plan/blocks.json` · `PLAN.md` · `dag.png` · `gantt-plan.png` (แผนที่เขียนเอง) · งานทั้งหมดทำโดยผู้สอบกับผู้ช่วย AI 1 ตัวในเซสชันปกติ

### 5.9 สแกนความลับ และ NFR-07 ส่วน "ห้ามส่งข้อความชุดลับออกนอกเครื่องเช่า"

- สแกนทั้ง `cwn-id40-track-b` (812 ไฟล์ · ข้ามไฟล์ไบนารี 471) และประวัติ git (1 commit) ด้วยรูปแบบ `github_pat_` · `ghp_` · `hf_…` · `sk-` · สตริง 48 ตัวฐาน 16 · `Bearer <token>` · `AI_API_KEY=<ค่า>` · private key · ไฟล์ `.env`/`vast_state`: **พบค่าลับจริงเพียงไฟล์เดียวคือ `hw/app/.env`** (ค่า `AI_API_KEY` ชั่วคราว) ซึ่งถูก `.gitignore` (บรรทัด `.env`) · ไม่ถูก stage · ไม่เคยอยู่ใน commit · ต้องลบไฟล์นี้ก่อนส่ง · ที่เหลือเป็นข้อความตัวอย่าง (`github_pat_...` / `hf_` ใน `RUNBOOK.md`) หรือ sha256 ที่ไม่ใช่ความลับ · ไฟล์ที่ commit ของ NGINX ใช้ `Bearer <AI_API_KEY>` เป็นตัวแทนค่า
- ข้อความชุดลับ (`hidden_eval/`) ถูกใช้บนเครื่องเช่าเท่านั้น · **ผู้ช่วย AI ที่เขียน COMPARE/SERVING/E2E/DELIVERY ของแทร็ก B ไม่ได้เปิดอ่านข้อความชุดลับ** (ใช้เฉพาะ `id` · ป้ายที่ตอบ · ตัวเลขใน summary) · ตรวจไม่ได้ว่าในช่วงทำงานอื่นของโปรเจกต์ (เช่น ก่อนเช่าเครื่อง/dry-run) มีการเปิดชุดลับของแทร็ก B หรือไม่ · **ไม่ทราบ**

### 5.10 `vast_billing.csv` (export แล้ว · ผลรวม $1.285 ตรง cost.md)

export จากหน้า Billing ของ Vast.ai หลังลบเครื่อง ≈ 1 ชม. (2026-12-23 ราว 08:5xZ) กรองแถว instance 67457698 แล้ว push ขึ้น `evidence-live` (ผลรวม $1.285 = cost.md) · ผลต่อ: E1a (K12 · `cost.md` ต้องต่างจาก CSV ≤ 1%) ยังตรวจไม่ได้ · `results/cost.md` ใช้ยอดที่รายงานจากหน้า Billing ($1.26) ชั่วคราว

### 5.11 สิ่งที่ไม่ได้รันหรือไม่ได้ตรวจในรอบนี้

- ไม่ได้รัน Playwright / unit test / docker ซ้ำ (ตัวเลขของเว็บมาจาก `TEST-REPORT.md`)
- ไม่ได้ตรวจ heartbeat บน `evidence-live` (K3 ช่องว่าง · K4 · K5 · หน่วยความจำ GPU 1 ลดลงหลังหยุด) · `logs/recorder.txt` แสดง push สำเร็จทุก ≈ 10 นาทีจาก 04:31:35Z ถึง 07:32:15Z (19 ครั้ง · ไม่มีบรรทัดผิดพลาด) · เครื่องถูกลบประมาณ 07:48Z หลัง push สุดท้าย ≈ 16 นาที · ต้องตรวจว่า commit ล่าสุดของ `evidence-live` มี heartbeat ช่วง `teardown`
- ไม่ได้เปิดดู `vast_backcheck_B.mp4` (ต้อง ≤ 60 วินาที · เบลอข้อมูลส่วนตัว)
- ไม่ได้ตรวจ GIF ทีละเฟรมนอกจากที่ระบุใน 5.5 และ `E2E.md`
- `hw/results/serving/vllm_logs/` ไม่ได้คัดลอกเข้า repo (ไม่จำเป็นต่อการตรวจตัวเลข)

## 6. สิ่งที่ผู้สอบต้องทำต่อก่อนส่ง

1. ลบ `hw/app/.env` ในเครื่อง (มี `AI_API_KEY` ชั่วคราว · ไฟล์ถูก ignore แต่ไม่ควรค้างไว้)
2. export `vast_billing.csv` (1–24 ชม. หลังลบเครื่อง ≈ หลัง 07:48Z ของ 2026-12-23) → push `evidence-live` พร้อม `vast_instance_start.json` · `vast_instance_end.json` · `instances_empty.txt` · `vast_backcheck.mp4` · แล้วแก้ `results/cost.md` ให้ตรงแถวของ instance 67457698
3. commit ไฟล์ที่ยังไม่ได้ commit (`git status`) · เติม `hw_final_commit` ใน `submission.json` · ติด tag `hw-final` · สร้าง Release `hw-final` แนบ `adapter.tar.gz` (sha256 `d771a778…e181` ตรง `model-card.json`)
4. ตรวจ `evidence-live`: heartbeat ช่วง `teardown` · timelapse · ไม่มีช่องว่าง > 30 นาที
5. ลบ fine-grained token ตามขั้นที่ 7 ลำดับ 7
