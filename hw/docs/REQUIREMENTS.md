# Requirements · VoiceOfCustomer (แทร็ก B · ข้อ 2)

อ้างอิง: [USER-STORIES.md](USER-STORIES.md) · โจทย์กลางและ `problems/02_voice_of_customer.md`
tag: `hw-40b-0f4bd9` · หน่วยงาน `U1` = ทีม Facebook · `U2` = ทีม LINE

## 1. Functional Requirements (FR)

| ID | ข้อกำหนด |
|---|---|
| FR-01 | เข้าสู่ระบบ 4 บัญชี (`staff1` `staff2` `reviewer1` `admin1`) รหัสผิดเข้าไม่ได้ แสดง `login-error` |
| FR-02 | ควบคุมสิทธิ์ตามบทบาท (G12) หน้าที่ไม่มีสิทธิ์ → กลับ `/login` หรือ 403 |
| FR-03 | `/submit`: textarea `submit-text` (1 บรรทัด = 1 ข้อความ) · `submit-urgent` · `submit-send` · ไม่มีช่องอัปโหลดไฟล์ |
| FR-04 | แยกบรรทัด: ตัดช่องว่างหัวท้ายแต่ละบรรทัด · ตัด `\n` ท้ายสุดของ textarea ได้ 1 ตัว · บรรทัดว่างที่เหลือ = ผิด |
| FR-05 | ตรวจชุดก่อนบันทึก: G1 ขนาดชุด · G2 ความยาว 1–500 (ไม่มีบรรทัดว่าง) · G3 ชุดด่วน ≤ 5 · ผิดข้อใดปฏิเสธทั้งชุด ไม่บันทึกรายการใด แสดง `submit-error` |
| FR-06 | ตรวจเพดานคิวปกติ G6 เกิน → 429 + `Retry-After` · ชุดด่วนข้าม |
| FR-07 | บันทึกลง PostgreSQL (Outbox) สถานะ `QUEUED` |
| FR-08 | Dispatcher หยิบตาม G4 ด้วย `FOR UPDATE SKIP LOCKED` กำหนด `seq` |
| FR-09 | Dispatcher เรียก `AI_BASE_URL` (`/v1/chat/completions`) พร้อม `Authorization: Bearer <AI_API_KEY>` · `temperature=0` · `max_tokens=16` · `logprobs=true` `top_logprobs=1` · บันทึก `X-Upstream` `X-Request-Id` |
| FR-10 | แปลงคำตอบโมเดล: parse JSON `{"label": ...}` (lowercase, trim) · คำนวณ `conf_pct = ⌊exp(Σ logprob ของ token ค่า label) × 100⌋` (บวกค่าเผื่อ 1e-9 กันความคลาดเคลื่อนเลขทศนิยม) ห้ามให้โมเดลพิมพ์ความมั่นใจเอง |
| FR-11 | JSON แปลงไม่ได้ → ถือเป็นล้มเหลวของรอบนั้น (นับตาม G5) · ครบ 3 → `ERROR` และ `answer = null` |
| FR-12 | ลองซ้ำตาม G5 (≤ 3 ครั้ง · timeout 60 วินาที) |
| FR-13 | เว็บคิดสถานะด้วย R1–R4 + G7 (`lib/rules.js` ชุดเดียวทั้ง mock/GPU) |
| FR-14 | `/results` หน้าเดียวไม่แบ่งหน้า (≥ 300 แถว) ใหม่อยู่บน · แสดงข้อความ ประเภท conf_pct สถานะ · แอตทริบิวต์ `data-*` ครบ |
| FR-15 | แก้ผล G8 เฉพาะ reviewer · เหตุผล ≥ 10 ตัวอักษร · แสดงสถานะเดิม · เก็บประวัติ |
| FR-16 | `/report` รายวันต่อทีม G9 G10 · `report-date` เริ่มที่วันนี้ Asia/Bangkok |
| FR-17 | ปุ่ม `report-export-csv` ตาม G11 |
| FR-18 | `/telemetry` (admin) `telemetry-pending` · `upstream-row` · **ไม่แสดงเนื้อหาข้อความลูกค้า** |
| FR-19 | `build-stamp` ทุกหน้า (`STUDENT_TAG` · `AI_MODE` · commit สั้น · เวลา UTC) |
| FR-20 | API ทดสอบ `POST /api/test/reset` · `POST /api/test/dispatcher` (`X-Test-Key`) |
| FR-21 | `GET /api/health` → `{"status":"ok"}` |
| FR-22 | `mock-ai-0/1` ตอบตามส่วนนำ `[[label:conf]]` (ไม่มี = `neu` 90) · `poison` → 500 · `fail2` → 500 สองครั้งแรก |
| FR-23 | ส่งข้อความที่เป็น `ERROR` ใหม่ได้ |
| FR-24 | ในโหมด mock ส่วนนำ `[[…]] ` และช่องว่าง 1 ตัวที่ตามมาไม่นับใน L และไม่นับในเพดาน 500 |
| FR-25 | `BUG_MODE=1` ทำกติกาผิด 3 ข้อ (BUGS-SECRET.md) |

## 2. Business Rules

### 2.1 กติกากลาง G1–G12

| รหัส | กติกา | ต่ำกว่าเส้น / เท่ากับเส้น / สูงกว่าเส้น |
|---|---|---|
| G1 | ชุดละ 1–30 รายการ | 0 → ปฏิเสธ · 1 → รับ · **30 → รับ** · 31 → ปฏิเสธ |
| G2 | ข้อความ 1–500 ตัวอักษร · บรรทัดว่างปฏิเสธ · ผิดรายการเดียวปฏิเสธทั้งชุด | 0 (บรรทัดว่าง) → ปฏิเสธ · 1 → รับ · **500 → รับ** · 501 → ปฏิเสธ |
| G3 | ชุดด่วน ≤ 5 | 4 → รับ · **5 → รับ** · 6 → ปฏิเสธทั้งชุด |
| G4 | ด่วนก่อน ติดกันไม่เกิน 4 เมื่อมีปกติรอ | ด่วนติดกัน 3 → ถัดไปด่วนได้ · **4 → ถัดไปต้องปกติ** · ไม่มีปกติรอ → ด่วนต่อได้ |
| G5 | ลองซ้ำรวม ≤ 3 | ล้มเหลว 2 แล้วสำเร็จครั้งที่ 3 → ผลปกติ (`attempts`=3) · **ล้มเหลว 3 → ERROR** · ไม่มีครั้งที่ 4 |
| G6 | P+n ≤ 200 รับ · เกิน → 429 `Retry-After` = max(60, ⌈(P+n−200)÷8⌉×60) | 199 → รับ · **200 → รับ** · 201 → 429 (60 วินาที) · 210 → 120 |
| G7 | `INVALID` > `ALERT` > `WARN` > `OK` | `[[neg:95]] แย` → INVALID · `[[xx:90]] ส่งช้า` → INVALID |
| G8 | แก้ผล เฉพาะ reviewer · เหตุผล ≥ 10 | 9 → ปฏิเสธ · **10 → รับ** · 11 → รับ |
| G9 | % ปกติ = OK ÷ (OK+WARN+ALERT) × 100 ปัดครึ่งขึ้น 1 ตำแหน่ง · ผลหลังแก้ · ไม่นับ INVALID/ERROR · ตัวหาร 0 → `NA` · วัน Asia/Bangkok | หาร 0 → `NA` · 1/16 = 6.25 → `6.3` · ส่ง 23:59:59 กับ 00:00:00 ICT คนละวัน |
| G10 | % ปกติ < **60.0** → แดง | 59.9 → แดง · **60.0 → ไม่แดง** · 60.1 → ไม่แดง |
| G11 | CSV `date,unit,total,ok,warn,alert,invalid,error,ok_rate` | หัวครบตามลำดับ · `NA` เมื่อหาร 0 |
| G12 | staff: ส่ง+ดูของทีมตัวเอง · reviewer: ดูทุกทีม แก้ผล รายงาน · admin: `/telemetry` เท่านั้น | ตามเมทริกซ์ข้อ 4 |

ค่าร้อยละเทียบด้วยจำนวนเต็ม · ตัวอักษรนับเป็น Unicode code point หลัง trim

### 2.2 กติกาเฉพาะข้อ R1–R4

ตัวแปร: `label` ∈ {`pos`,`neu`,`neg`,`q`} · `conf_pct` จำนวนเต็ม 0–100 · L = จำนวนตัวอักษรของข้อความหลัง trim

| รหัส | เรื่อง | เงื่อนไข | สถานะ |
|---|---|---|---|
| R1 | ข้อความเชิงลบ | `neg` และ conf_pct ≥ 80 | `ALERT` |
|  |  | `neg` และ conf_pct < 80 | `WARN` |
| R2 | คำถาม | `q` (ทุก conf_pct) | `WARN` |
| R3 | ไม่มั่นใจ | `pos`/`neu` และ conf_pct < 50 | `WARN` |
|  |  | `pos`/`neu` และ conf_pct ≥ 50 | `OK` |
| R4 | ใช้ไม่ได้ | L < 3 หรือ label ไม่ใช่ 1 ใน 4 ค่า | `INVALID` |

ค่าขอบ 3 จุด:

| กติกา | เส้น | ต่ำกว่า | เท่ากับ | สูงกว่า |
|---|---|---|---|---|
| R1 | conf_pct = 80 | `[[neg:79]] ส่งช้า` → WARN | `[[neg:80]] ส่งช้า` → ALERT | `[[neg:81]] ส่งช้า` → ALERT |
| R2 | ไม่มีเส้น | `[[q:10]] มีสีดำไหม` → WARN | — | `[[q:99]] มีสีดำไหม` → WARN |
| R3 (pos) | conf_pct = 50 | `[[pos:49]] ใช้ได้` → WARN | `[[pos:50]] ใช้ได้` → OK | `[[pos:51]] ใช้ได้` → OK |
| R3 (neu) | conf_pct = 50 | `[[neu:49]] ใช้ได้` → WARN | `[[neu:50]] ใช้ได้` → OK | `[[neu:51]] ใช้ได้` → OK |
| R4 | L = 3 | `ดี` (L 2) → INVALID | `ดีๆ` (L 3) → OK | `ดีนะ` (L 4) → OK |
| R4 | label | — | `[[xx:90]] ส่งช้า` → INVALID | — |

เกณฑ์แดง (G10): ต่ำกว่า **60.0** · รูปแบบจำลอง: ไม่มีส่วนนำ = `neu` conf 90 → `OK`

## 3. Non-Functional Requirements (NFR)

| ID | ด้าน | ข้อกำหนด (วัดได้) | วิธีวัด |
|---|---|---|---|
| NFR-01 | SLO: เริ่มตอบ | p95 ของ `ttft_ms` ≤ **2,000 ms** | `loadgen` → `summary.json` |
| NFR-02 | SLO: ความลื่น | p5 ของ `speed_tps` ≥ **15.0** token/วินาที | เดียวกัน |
| NFR-03 | SLO: ความผิดพลาด | error rate < **1%** (HTTP ≠ 200 · timeout · สตรีมขาดก่อน `[DONE]` · `completion_tokens` < 2) | เดียวกัน |
| NFR-04 | คุณภาพโมเดล | `macro_f1` ของโมเดลที่เทรน ≥ **0.450** บนชุดวัดผลลับ 200 ข้อความ | `hw_checker` |
| NFR-05 | ผลของการเทรน | `macro_f1`(trained) − `macro_f1`(baseline ไม่ใส่ adapter) ≥ **0.030** | เทียบ predictions 2 ไฟล์ |
| NFR-06 | Failover | ปิด GPU 1 วินาที 30: error ช่วง [40, 90) = **0** และ `stream_broken` ช่วงเดียวกันบันทึกแยก | `failover_timeline.json` |
| NFR-07 | ความเป็นส่วนตัว | ข้อความลูกค้าไม่ออกนอกเครื่องเช่า/เครื่องเรา ไม่เรียก AI ภายนอก · `/telemetry` ไม่แสดงเนื้อหาข้อความ | ตรวจโค้ด · K8 |
| NFR-08 | ความปลอดภัยของ key | key ไม่อยู่ใน repository ทุก branch · NGINX ตรวจ `Bearer` · เปิดออกอินเทอร์เน็ตเฉพาะ 8080 | checklist ก่อนส่ง |
| NFR-09 | การเปิดระบบ | `/api/health` ตอบ 200 ภายใน **600 วินาที** | สคริปต์ตรวจ |
| NFR-10 | ประสิทธิภาพโหมดทดสอบ | ชุด 30 ข้อความได้สถานะสุดท้ายครบภายใน **60 วินาที** | Playwright V1–V16 |
| NFR-11 | ตรวจสอบย้อนหลัง | ทุก `request_id` ในไฟล์ผลพบใน `nginx_access.log` 1 : 1 | K7 |
| NFR-12 | เวลาเทรน | `train` ≤ **60 นาที** | `train-log.csv` + heartbeat |
| NFR-13 | ความซ้ำได้ | seed = `int(sha256(NONCE)[:8], 16)` · split ของ train/val คำนวณซ้ำจาก seed ได้ตรง | `split.json` |
| NFR-14 | ความต่อเนื่อง | `PROCESSING` ค้างเกิน 90 วินาทีถูกคืนเป็น `QUEUED` | ทดสอบ restart |
| NFR-15 | การเข้าถึงข้อมูล | staff ไม่เห็นข้อมูลของทีมอื่นทั้ง UI และ API | V14 |

## 4. เมทริกซ์สิทธิ์ (G12)

| ความสามารถ | staff (ทีมตัวเอง) | reviewer | admin |
|---|---|---|---|
| `/submit` | ✔ | ✘ | ✘ |
| `/results` | ✔ ทีมตัวเอง | ✔ ทุกทีม | ✘ |
| แก้ผล | ✘ | ✔ | ✘ |
| `/report` + CSV | ✘ | ✔ | ✘ |
| `/telemetry` | ✘ | ✘ | ✔ |

## 5. ตาราง User Story → Requirement

| User Story | FR | BR | NFR |
|---|---|---|---|
| US-01 | FR-03 FR-04 FR-07 FR-14 | G1 | NFR-10 |
| US-02 | FR-05 | G1 | — |
| US-03 | FR-04 FR-05 FR-24 | G2 | — |
| US-04 | FR-03 | G2 | — |
| US-05 | FR-03 FR-05 | G3 | — |
| US-06 | FR-08 | G4 | — |
| US-07 | FR-13 | R1 G7 | — |
| US-08 | FR-13 | R1 | — |
| US-09 | FR-13 | R2 | — |
| US-10 | FR-13 | R3 | — |
| US-11 | FR-13 FR-24 | R4 G7 | — |
| US-12 | FR-11 FR-12 FR-23 | G5 | NFR-14 |
| US-13 | FR-15 | G8 G12 | — |
| US-14 | FR-15 FR-14 | G8 | — |
| US-15 | FR-16 | G9 | — |
| US-16 | FR-16 | G9 | — |
| US-17 | FR-16 | G10 | — |
| US-18 | FR-17 | G11 | — |
| US-19 | FR-02 FR-14 | G12 | NFR-15 |
| US-20 | FR-02 FR-18 | G12 | NFR-07 NFR-15 |
| US-21 | FR-09 | — | NFR-01 NFR-02 NFR-03 |
| US-22 | FR-09 FR-10 | — | NFR-04 NFR-05 NFR-12 NFR-13 |
| US-23 | FR-06 | G6 | — |
| US-24 | FR-06 | G6 G3 | — |
| US-25 | FR-09 | — | NFR-07 NFR-08 NFR-11 |
| US-26 | FR-18 | — | NFR-06 NFR-11 |
| US-27 | FR-14 | — | — |

FR-01 FR-19 FR-20 FR-21 FR-22 FR-25 รองรับ "ข้อกำหนดของเว็บเพื่อการตรวจ" ในโจทย์กลาง
