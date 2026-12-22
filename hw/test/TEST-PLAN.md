# Test Plan · VoiceOfCustomer (แทร็ก B · ข้อ 2)

tag `hw-40b-0f4bd9` · โหมดทดสอบ `AI_MODE=mock` · อ้างอิง [REQUIREMENTS.md](../docs/REQUIREMENTS.md) · [TEST-DATA.md](../docs/TEST-DATA.md) · [CHARTERS.md](CHARTERS.md) · ผลการรัน [TEST-REPORT.md](TEST-REPORT.md) · ผลตรวจแผนโดย CLI ต่างค่าย [PLAN-REVIEW.md](PLAN-REVIEW.md) (rev.2 = แก้ตามผลตรวจแล้ว · อ้างรหัส `QA-xx`)

## 1. ขอบเขต วิธี และสภาพแวดล้อม

| หัวข้อ | รายละเอียด |
|---|---|
| ในขอบเขต | FR-01…FR-25 และ BR ทั้งหมด (G1–G12 · R1–R4) ผ่านเบราว์เซอร์จริง (Playwright/Chromium) บนเว็บ + PostgreSQL + mock-ai + nginx ที่เปิดด้วย docker compose |
| นอกขอบเขต E2E | NFR-01…06 / NFR-12 / NFR-13 (ต้องใช้ GPU จริง ระยะ M/C) · NFR-14 (ต้อง restart ค้าง 90 วินาที) · เส้นแบ่งวัน 23:59:59/00:00:00 ICT (ควบคุมนาฬิกา/`created_at` ไม่ได้จาก black-box · **ยังไม่มี unit ครอบ** → เกต MG-2 ใน §8 · แก้คำอ้างเดิมที่ว่า unit ครอบแล้ว — QA-14) · พารามิเตอร์ใน body ที่ Dispatcher ส่ง + การบังคับ Bearer ที่ NGINX (nginx ไม่เปิดพอร์ตออกนอก compose → เกต MG-3) · JSON โมเดลเสีย/`answer=null` (mock สร้างไม่ได้ → unit `parseCompletion` เป็นเกต E10) · timeout 60 วินาทีของรอบส่ง (MG-5) · NFR-08 และ NFR-07 ส่วนนอกหน้า telemetry (MG-4) · รายการ `PROCESSING` ค้าง (NFR-14 → MG-1) |
| สภาพแวดล้อม | `cd hw/app && WEB_PORT=3450 docker compose -p voc40b up -d --build` · Playwright 1.49.1 ใน docker image `voc40b-e2e` · เข้าเว็บที่ `http://host.docker.internal:3450` |
| ข้อมูลทดสอบ | `[[label:conf]] ข้อความ` ตาม TEST-DATA.md · บัญชี `staff1/2` `reviewer1` `admin1` รหัส `Hw-test-pass` |
| ความเป็นอิสระของ TC | ทุก TC เรียก `POST /api/test/reset` (X-Test-Key) ก่อนเริ่ม · TC ที่ต้องควบคุมลำดับ/เพดานใช้ `POST /api/test/dispatcher {"paused":…}` · รันทีละ TC (workers=1) |
| หลักฐาน | วิดีโอทุก TC → `hw/evidence/gif/TC-<id>.gif` (ffmpeg palettegen ≤ 8 fps กว้าง ≤ 800) |
| เหตุผลของลำดับความสำคัญ | **P0** = กติกาที่ผู้สอนตรวจ (V1–V16) / ความปลอดภัย / ขอบเขตตัวเลขของ BR · **P1** = กติกาอื่นของ FR/BR · **P2** = ทางเลือก/ความทนทาน |
| TC ที่ใช้ทรัพยากรสูง | TC-RES-1 (300 แถว) · TC-G10-1/2 (158–197 รายการ) · TC-FO-2 (หยุด container โดย `run.sh`) · TC-G6-9/10 (เติม 190–200 รายการ) |
| การตั้งต้นข้อมูลจำนวนมาก (QA-20/25) | ส่งเป็นชุดละ ≤ 30 (`L.fillNormal`) ข้อความกำหนดแน่นอน `<tag> <k>-<i>` · TC ที่ต้องเติมคิวต้อง **หยุด Dispatcher ก่อนเติมเสมอ** แล้วเปิดเฉพาะขั้นที่ระบุ · TC ที่ส่งหลายรอบ (TC-RES-1/G10) ต้องรอ `settle` ครบก่อนรอบถัดไป เพื่อไม่ชน G6 |
| นิยามเวลา (QA-30) | TC-G1-3: เริ่มนับที่ `Date.now()` ก่อนกดส่ง สิ้นสุดเมื่อทุก `result-row` มีสถานะสุดท้าย · เกณฑ์ **≤ 60 วินาที** (NFR-10 "ภายใน 60 วินาที") · NFR-09: `run.sh` รอ `/api/health` สูงสุด 300 รอบ × 2 วินาที = 600 วินาที |

## 2. Test Case

คอลัมน์ "ข้อมูล / ขั้นตอน" ย่อ: **สลับ** = เปิด/ปิด Dispatcher ผ่าน test API · **UI** = ทำผ่านหน้าเว็บ · **API** = เรียก HTTP ตรง · ผลที่คาดเขียนเป็นค่าที่ตรวจจริงในสคริปต์

### 2.1 Auth · RBAC · หน้าเว็บ · API ทดสอบ (CH-1)

| TC | ข้อมูล / ขั้นตอน | ผลที่คาดหวัง | อ้างอิง | P |
|---|---|---|---|---|
| TC-AUTH-1 | UI login 4 บัญชี | ออกจาก `/login` · หน้าแรกตามบทบาท · มี `build-stamp` | FR-01 FR-19 V1 | P0 |
| TC-AUTH-2 | UI login รหัสผิด · API login รหัสผิด/ผู้ใช้ไม่มี | `login-error` · ยังที่ `/login` · เปิด `/results` เด้งกลับ `/login` · API 401 | FR-01 | P0 |
| TC-RBAC-1 | staff1/staff2 ส่งงานคนละทีม · staff2 เปิด `/results` และ `GET /api/results` · staff1 เปิด `/results` และ `GET /api/results` (D-G12-2) | staff2 เห็นเฉพาะ U2 ไม่มีข้อความ U1 · staff1 เห็นเฉพาะ U1 (1 รายการ) ไม่มีข้อความ U2 ทั้งหน้าและ JSON | G12 NFR-15 V14 | P0 |
| TC-RBAC-2 | admin1 เปิด `/submit` `/results` `/report` · API ส่งงาน/แก้ผล/ผล/รายงาน | `/login` หรือ 403 · สถานะรายการไม่เปลี่ยน · เปิด `/telemetry` ได้ | G12 FR-02 V14 | P0 |
| TC-RBAC-3 | staff1 เปิด `/telemetry` `/report` + API 3 เส้น · reviewer เปิด `/submit` `/telemetry` + ส่งงาน · ไม่ล็อกอิน API | `/login` หรือ 403 ทุกข้อ · API 403 · ไม่ล็อกอิน 401 | G12 FR-02 V14 | P0 |
| TC-RBAC-4 | reviewer เปิด `/results` · staff1 เปิด `/results` · staff ยิง override | reviewer เห็น U1+U2 และ `override-open` ทุกแถว · staff ไม่มีปุ่ม · staff override 403 | G12 FR-15 | P0 |
| TC-RBAC-5 | staff1 ส่ง JSON ที่แนบ `unit`/`team`/`unit_id` = U2 (ข้อความ poison → ERROR) · staff2 เรียก `POST /api/items/:id/resubmit` และ override รายการ U1 | รายการอยู่ที่ U1 เท่านั้น · staff2 เห็น 0 รายการ · resubmit 403/404 · override 403 | G12 NFR-15 (QA-04) | P0 |
| TC-RBAC-6 | เมทริกซ์ endpoint × บทบาท: `GET /api/results` `/api/report` `/api/report/csv` `/api/telemetry` · `POST /api/batches` · `POST /api/items/:id/override` โดย staff1 staff2 reviewer1 admin1 และไม่ล็อกอิน | ตามเมทริกซ์ §4 ของ REQUIREMENTS: staff = results · reviewer = results+report+csv · admin = telemetry · ไม่ล็อกอิน 401 ทุกเส้น · CSV ของ reviewer มี content-type csv และหัวคอลัมน์ครบ | G12 FR-02 FR-17 (QA-05) | P0 |
| TC-UI-1 | เปิดทุกหน้าของแต่ละบทบาท · `/submit` | ทุกหน้า (รวม `/login`) มี `build-stamp` ครบ 4 ส่วน `hw-40b-0f4bd9 · mock · <commit สั้น> · <วันที่ เวลา UTC>` (QA-28) · `/submit` มี text/urgent/send ไม่มี `input[type=file]` | FR-03 FR-19 | P1 |
| TC-API-1 | `GET /api/health` · test API ไม่มี key / key ผิด | 200 `{"status":"ok"}` · reset/dispatcher 403 | FR-20 FR-21 | P0 |
| TC-API-2 | ส่ง 3 รายการ → reset → ตรวจ → ส่ง 2 | ผลว่าง · report ศูนย์ · login ยังได้ · Dispatcher ทำงาน · `seq` เริ่ม 1,2 | FR-20 | P0 |

### 2.2 กติกา R1–R4 · G7 · mock · conf (CH-2) — ส่งทาง UI แล้วอ่าน `result-row`

ทุกข้อในกลุ่มนี้ตรวจเพิ่มว่า `data-original-status` = สถานะ · `data-attempts`=1 · มี `data-request-id` `data-upstream` · และ label/conf_pct ที่แสดงตรงส่วนนำ (ไม่มีส่วนนำ → `neu` 90)

| TC | ข้อความ | ผลที่คาด | อ้างอิง | P |
|---|---|---|---|---|
| TC-R1-1 | `[[neg:79]] ส่งช้า` | WARN | R1 V2 | P0 |
| TC-R1-2 | `[[neg:80]] ส่งช้า` | ALERT | R1 V2 | P0 |
| TC-R1-3 | `[[neg:81]] ส่งช้า` | ALERT | R1 V2 | P0 |
| TC-R1-4 | `[[neg:0]] ส่งช้า` | WARN | R1 ขอบล่าง | P1 |
| TC-R1-5 | `[[neg:100]] ส่งช้า` | ALERT | R1 ขอบบน | P1 |
| TC-R2-1 | `[[q:10]] มีสีดำไหม` | WARN | R2 V3 | P0 |
| TC-R2-2 | `[[q:99]] มีสีดำไหม` | WARN | R2 V3 | P0 |
| TC-R2-3 | `[[q:80]] ส่งต่างจังหวัดได้ไหม` | WARN (ไม่เข้า R1) | R2 | P1 |
| TC-R2-4 | `[[q:0]] คำถาม` | WARN (ปลายล่างของ conf — QA-17) | R2 | P1 |
| TC-R2-5 | `[[q:100]] คำถาม` | WARN (ปลายบนของ conf — QA-17) | R2 | P1 |
| TC-R3-1 | `[[pos:49]] ใช้ได้` | WARN | R3 V4 | P0 |
| TC-R3-2 | `[[pos:50]] ใช้ได้` | OK | R3 V4 | P0 |
| TC-R3-3 | `[[pos:51]] ใช้ได้` | OK | R3 V4 | P0 |
| TC-R3-4 | `[[neu:49]] ใช้ได้` | WARN | R3 V4 | P0 |
| TC-R3-5 | `[[neu:50]] ใช้ได้` | OK | R3 V4 | P0 |
| TC-R3-6 | `[[neu:51]] ใช้ได้` | OK | R3 V4 | P0 |
| TC-R4-1 | `ดี` (L=2) | INVALID | R4 V5 | P0 |
| TC-R4-2 | `ดีๆ` (L=3) | OK | R4 V5 | P0 |
| TC-R4-3 | `ดีนะ` (L=4) | OK | R4 V5 | P0 |
| TC-R4-4 | `[[xx:90]] ส่งช้า` (label นอกรายการ) | INVALID | R4 V5 | P0 |
| TC-R4-5 | `55` (L=2) | INVALID | R4 | P1 |
| TC-R4-6 | `[[q:90]] ?!` (L=2) | INVALID (R4 ชนะ R2) | R4 G7 | P1 |
| TC-R4-7 | `ดีๆ` ประกอบจาก U+0e14 U+0e35 U+0e46 | OK (นับ code point = 3 ไม่ใช่ grapheme) | R4 กติกากลาง "นับตัวอักษร" | P1 |
| TC-R4-8 | `😀ก` (U+1F600 U+0e01 · 2 code point แต่ UTF-16 = 3) · `😀กข` | INVALID · OK (ตรวจว่านับ code point ไม่ใช่ code unit — QA-16) | R4 G2 | P1 |
| TC-PRI-1 | `[[neg:95]] แย` (L=2) | INVALID (G7 INVALID>ALERT) | G7 V6 | P0 |
| TC-PRI-2 | `[[neg:70]] แย` (L=2) | INVALID (INVALID>WARN) | G7 V6 | P1 |
| TC-PRI-3 | `[[q:50]] ใช่` (L=3) | WARN (L=3 ไม่ INVALID) | G7 R2 | P1 |
| TC-MOCK-1 | `สินค้าถึงแล้ว` (ไม่มีส่วนนำ) | OK · label `neu` conf `90` | FR-22 V1 | P0 |
| TC-MOCK-2 | `[[pos:85]]  สองช่องว่าง` | OK · ส่วนนำ+ช่องว่างตัวแรกไม่ถูกนับ · ลำดับ: ตัดส่วนนำ+ช่องว่าง 1 ตัว **แล้ว** trim (ตรวจเชิงตัวเลขที่ unit `effectiveLength`: `[[pos:85]]  ดี`=2 · `[[pos:85]] `+ก×500=500 · `[[pos:85]]  `+ก×500=500 — QA-18) | FR-22 FR-24 | P1 |
| TC-MOCK-3 | `[neg:10] ไม่ใช่ส่วนนำ` (วงเล็บเดี่ยว) | OK · `neu` 90 (ส่วนนำไม่ตรงรูปแบบ = ข้อความธรรมดา) | FR-22 DESIGN §11 | P2 |
| TC-CONF-1 | 30 ข้อความรูป `[[pos:c]] ทดสอบความมั่นใจ <i>` (ผลจับคู่กับ c ด้วยส่วนนำของข้อความแต่ละแถว — QA-19) c = 0 1 3 7 10 14 19 22 28 29 33 35 41 49 50 51 55 57 58 62 66 69 70 72 76 79 80 81 99 100 | conf_pct ที่แสดงของทุกแถว = c (ไม่คลาดเพราะ `exp(ln(c/100))`) · การปัดลง/รวมหลาย token/ไม่รวม token นอกค่า label ตรวจที่ unit (เกต E10: D-CF-1…5 · 49.99→49 · 79.99→79 · label หลาย token · token ไม่เกี่ยว) | FR-10 | P0 |

### 2.3 ขนาดชุด · ความยาว · ชุดด่วน (CH-2)

| TC | ข้อมูล / ขั้นตอน | ผลที่คาดหวัง | อ้างอิง | P |
|---|---|---|---|---|
| TC-G1-1 | UI ส่งว่าง / `\n` / API ว่าง | `submit-error` · 0 รายการ · API 400 | G1 FR-05 | P0 |
| TC-G1-2 | UI ส่ง 1 บรรทัด | `submit-ok` · 1 แถว `data-item`=1 | G1 FR-07 | P0 |
| TC-G1-3 | UI ส่ง 30 บรรทัด | รับ · 30 แถวไม่ซ้ำ `data-item` 1–30 · ได้สถานะสุดท้ายครบ ≤ 60 วินาที (นิยามเวลา §1) | G1 V7 NFR-10 FR-14 | P0 |
| TC-G1-4 | UI + API ส่ง 31 บรรทัด | `submit-error` · 0 `result-row` · API 400 | G1 FR-05 V7 | P0 |
| TC-G2-1 | `ก`×500 รับได้ OK · ชุดมี `ก`×501 ปนกับบรรทัดดี | 500 รับ · 501 ปฏิเสธทั้งชุด (ไม่เข้าแม้บรรทัดดี) | G2 V7 | P0 |
| TC-G2-2 | `[[neg:90]] `+500 / +501 | +500 รับ ได้ ALERT · +501 ปฏิเสธ | G2 FR-24 V7 | P0 |
| TC-G2-3 | บรรทัดว่างกลาง · บรรทัดช่องว่างล้วนกลาง · ช่องว่างล้วนทั้งก้อน | ปฏิเสธทั้งชุด 0 รายการ | G2 FR-04 FR-05 | P0 |
| TC-G2-4 | 5 บรรทัด+`\n` ท้าย 1 ตัว · `   ดีนะ   ` · 500 ตัวมีช่องว่างหัวท้าย 10 | รับ 5 · L=4 OK · รับ (นับหลัง trim) | FR-04 G2 | P1 |
| TC-G2-5 | 5 บรรทัด+`\n\n` ท้าย 2 ตัว | ปฏิเสธ (การตีความ §8.5) | FR-04 | P1 |
| TC-G2-6 | API multipart ไฟล์ | 4xx (DESIGN: 415) · ไม่บันทึก | FR-03 | P1 |
| TC-G2-7 | API ส่ง ว่าง · `   ` · `ก` (L=1) · `ข`×499 | ว่าง/ช่องว่างล้วน 400 · L=1 รับแล้วแสดง INVALID (R4) · 499 รับ OK (ขอบล่างที่ขาดในแผนเดิม — QA-15) | G2 R4 | P0 |
| TC-G2-8 | API ส่งอีโมจิ `😀`×500 (UTF-16 = 1000) · ชุดที่มี `😀`×501 ปนบรรทัดดี | 500 รับ · 501 ปฏิเสธทั้งชุด (นับ code point — QA-16) | G2 | P1 |
| TC-G3-1 | ด่วน 4 · ด่วน 5 · ปกติ 6 | รับทั้งหมด · `data-urgent`=true 9 แถว / false 6 แถว | G3 V8 | P0 |
| TC-G3-2 | ด่วน 6 | ปฏิเสธทั้งชุด 0 รายการ | G3 FR-05 V8 | P0 |

### 2.4 คิว · ลำดับ · ลองซ้ำ · เพดาน (CH-3)

| TC | ข้อมูล / ขั้นตอน | ผลที่คาดหวัง | อ้างอิง | P |
|---|---|---|---|---|
| TC-Q-1 | **สลับ** หยุด → ส่ง 3 → ดู → เปิด | ระหว่างหยุด `data-status` = `QUEUED` พอดีทุกแถว (QA-12) · `data-seq` ว่าง · attempts=0 · เปิดแล้ว seq {1,2,3} ครบ | FR-07 FR-08 | P0 |
| TC-Q-2 | **สลับ** หยุด → ส่ง 30 → เปิด (worker 4 ตัวแย่งกันหยิบ) | seq {1…30} ไม่ซ้ำไม่ขาด · ทุกแถว attempts=1 OK · `request_id` ไม่ซ้ำ 30 ค่า = ไม่มีรายการถูกหยิบ/ส่งซ้ำ (พิสูจน์ผลของ `SKIP LOCKED`; ทดสอบล็อกระดับ transaction = MG-6 — QA-12) | FR-07 FR-08 | P1 |
| TC-G4-1 | **สลับ** หยุด (บังคับกับ TC-G4-1…5 ทุกข้อ · ตรวจว่าคิวครบก่อนเปิด — QA-20) → ปกติ 10 → ด่วน 5 → ด่วน 5 → เปิด | ลำดับหยิบ `UUUUNUUUUNUUNNNNNNNN` · seq 1–20 · ด่วนไม่ติดกัน > 4 ขณะมีปกติรอ · ด่วนทุกตัวก่อนปกติตัวที่ 3 | G4 V9 | P0 |
| TC-G4-2 | ปกติ 2 + ด่วน 4 | `UUUUNN` (ด่วน 3 ติดแล้วตัวที่ 4 ยังด่วนได้) | G4 | P0 |
| TC-G4-3 | ปกติ 2 + ด่วน 5 | `UUUUNUN` (ด่วน 4 ติดแล้วต้องปกติ) | G4 | P0 |
| TC-G4-4 | ด่วน 5 ล้วน | `UUUUU` seq 1–5 | G4 | P0 |
| TC-G4-5 | ปกติ A3 · ด่วน A3 · ปกติ B3 · ด่วน B2 | ในกลุ่มเดียวกันเรียงตามเวลารับ (A ก่อน B · ลำดับบรรทัด) | G4 | P1 |
| TC-G5-1 | `[[neg:90]] ส่งช้า fail2` | ALERT · attempts=3 · neg/90 | G5 V10 FR-12 | P0 |
| TC-G5-2 | `[[neg:90]] ส่งช้า poison` · รอเพิ่ม 4 วินาที | ERROR · attempts=3 · ไม่มี label/conf · ไม่เปลี่ยนหลังรอ (ไม่มีครั้งที่ 4 — พิสูจน์ด้วย `attempts` ซึ่งเพิ่มพร้อมแถว `item_attempts` ทุกครั้งที่ส่ง · นับสายที่ NGINX ต่อรายการ = MG-5) | G5 FR-11 V10 | P0 |
| TC-G5-3 | ชุด fail2 + poison + ปกติ 5 | ปกติ 5 ได้ OK attempts=1 · fail2 = ALERT/3 · poison = ERROR/3 · max attempts ≤ 3 | G5 V10 | P0 |
| TC-G5-4 | ERROR แล้วกด `resubmit` · ส่งข้อความเดิมซ้ำทาง `/submit` | ได้แถวใหม่ทุกครั้ง (รวม 3 แถว) · `id` ไม่ซ้ำ 3 ค่า · ข้อความเหมือนกันเป๊ะ · `request_id` ไม่ซ้ำ · ทุกแถวเป็น ERROR/3 (นับครั้งใหม่ ไม่สืบทอดจากแถวเดิม) — QA-22 | G5 FR-23 | P1 |
| TC-G6-1 | **สลับ** หยุด · เติม P=180 · UI ส่ง 19 (=199) | รับ | G6 V11 | P0 |
| TC-G6-2 | P=170 · UI ส่ง 30 (=200) | รับ · `telemetry-pending` = 200 | G6 FR-18 | P0 |
| TC-G6-3 | P=200 · API ส่ง 1 · UI ส่ง 1 | 429 `Retry-After: 60` · `submit-error` · คิวยัง 200 | G6 FR-06 V11 | P0 |
| TC-G6-4 | P=180 · ส่ง 30 (=210) | 429 `Retry-After: 120` · ไม่บันทึก | G6 | P0 |
| TC-G6-5 | P=200 · ส่ง 8/9/17/16 | `Retry-After` 60/120/180/120 (สูตร ⌈(P+n−200)÷8⌉×60) | G6 | P1 |
| TC-G6-6 | P=200 · UI ด่วน 5 · แล้วปกติ 1 | ด่วนรับ (ไม่โดน G6) · ปกติ 1 ยัง 429 — **ข้อนี้พิสูจน์เฉพาะ "ด่วนข้ามเพดาน"** (ปกติ 1 ที่ P=200 ได้ 429 ไม่ว่าด่วนจะนับใน P หรือไม่ ให้ TC-G6-8 พิสูจน์ "ด่วนไม่นับใน P" — QA-02) | G6 V11 | P0 |
| TC-G6-7 | P=200 ถูก 429 → เปิด Dispatcher → pending 0 → ส่ง | ส่งได้อีก 201 | G6 FR-06 | P1 |
| TC-G6-8 | **สลับ** หยุด · P=199 (ปกติ) · ส่งด่วน 5 → ปกติ 1 → ปกติอีก 1 | ด่วน 201 · ปกติตัวแรก 201 (P=200) · `telemetry-pending`=200 · ตัวถัดไป 429 Retry-After 60 (ถ้าด่วนถูกนับใน P ตัวแรกจะ 429) | G6 FR-06 V11 (QA-02) | P0 |
| TC-G6-9 | หยุด · U1 เติม 100 + U2 เติม 100 → ทั้งสองทีมส่งปกติ 1 (API + UI) | pending=200 · ทั้งสองได้ 429 · แต่ละทีมยังมี 100 (P นับรวมทุกทีม) | G6 US-23 (QA-01) | P0 |
| TC-G6-10 | หยุด · P=190 · ส่งพร้อมกัน 20 คำขอ ×1 รายการ (ทีมละ 10) | รับ 201 พอดี 10 · 429 พอดี 10 · pending=200 (ไม่เกินเพดานเพราะ race) | G6 FR-06 (QA-03) | P0 |
| TC-RES-1 | ส่งปกติรวม 300 (10 ชุดละ 30 · 2 รอบ รอบละ 150 · รอ `settle` ครบก่อนรอบสอง) | `/results` หน้าเดียว **= 300 แถว** ไม่ซ้ำ ไม่มีปุ่มแบ่งหน้า · ลำดับทุกแถวเป็นย้อนลำดับการรับพอดี (ใหม่→เก่า) | FR-14 | P1 |

### 2.5 แก้ผล · รายงาน · CSV · telemetry (CH-4)

| TC | ข้อมูล / ขั้นตอน | ผลที่คาดหวัง | อ้างอิง | P |
|---|---|---|---|---|
| TC-G8-1 | reviewer UI แก้ด้วยเหตุผล 9 ตัว | `override-error` · สถานะและต้นฉบับคงเป็น ALERT | G8 V12 | P0 |
| TC-G8-2 | เหตุผล 10 ตัว | รับ · status=OK · original=ALERT · ไม่มี error | G8 V12 FR-15 | P0 |
| TC-G8-3 | เหตุผล 11 ตัว แล้วแก้ซ้ำ | รับทั้งคู่ · original ยัง ALERT | G8 FR-15 | P0 |
| TC-G8-4 | `   12345678   ` · `ประชดค่ะ` (8 cp) · ไทย 24 ตัว | สองข้อแรกปฏิเสธ · ข้อหลังรับ | G8 | P1 |
| TC-G8-5 | staff/admin ยิง override · สถานะ `BOGUS` · รายการ ERROR | 403 · 403 · 400 · 400 · สถานะไม่เปลี่ยน (ผู้กระทำตามลำดับ: staff1 · admin1 · reviewer1 · reviewer1 · 400 ของรายการ ERROR มาจาก DESIGN "แก้ได้เฉพาะ DONE" ไม่ใช่ FR = ตรวจเฉพาะ implementation — QA-23/35) | G8 G12 V12 | P0 |
| TC-G8-6 | reviewer แก้ผลด้วยเหตุผลอีโมจิ 9 ตัว / 10 ตัว (UTF-16 = 18 / 20) | 9 → 400 สถานะเดิมคงอยู่ · 10 → 200 สถานะใหม่ · original ยังเดิม (QA-16) | G8 | P1 |
| TC-G9-1 | U1: OK 3 WARN 1 ALERT 1 | `60.0` `none` total 5 · n-ok/warn/alert ตรง | G9 G10 V13 | P0 |
| TC-G9-2 | U1: OK 29 ALERT 21 | `58.0` `red` | G9 G10 V13 | P0 |
| TC-G9-3 | U1: INVALID 4 ERROR 2 | `NA` `none` total 6 | G9 V13 | P0 |
| TC-G9-4 | U1: OK 2 INVALID 4 ERROR 2 | `100.0` total 8 (INVALID/ERROR ไม่นับ) | G9 V13 | P0 |
| TC-G9-5 | U1: OK 3 ALERT 7 (30.0 แดง) → reviewer แก้ ALERT 3 รายการเป็น OK ผ่าน UI | `60.0` ไม่แดง n-ok 6 n-alert 4 | G9 G10 V13 | P0 |
| TC-G9-6 | U1: OK 1 ALERT 2 · U2: OK 1 ALERT 15 | `33.3` แดง · `6.3` (6.25 ปัดขึ้น) แดง | G9 | P0 |
| TC-G9-7 | วันของรายงาน | `report-date` = วันนี้ Asia/Bangkok · แถว U1 U2 เสมอ · วัน 2020-01-01 / 2099-12-31 total 0 `NA` · CSV วันนั้น `…,U1,0,0,0,0,0,0,NA` | FR-16 G9 | P1 |
| TC-G10-1 | U1: OK 118 ALERT 79 (59.898) | `59.9` `red` (ต่ำกว่าเส้น 0.1) | G10 V13 | P0 |
| TC-G10-2 | U1: OK 95 ALERT 63 (60.127) | `60.1` `none` (สูงกว่าเส้น 0.1) | G10 V13 | P0 |
| TC-G11-1 | U1 (3/1/1) + U2 (INVALID 2 ERROR 1) · กด `report-export-csv` | หัว `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · 2 แถวตรง `report-row` **และตรงค่าที่คำนวณอิสระ** U1 `5,3,1,1,0,0,60.0` · U2 `3,0,0,0,2,1,NA` (QA-27) · ไฟล์ `.csv` | G11 FR-17 V13 | P0 |
| TC-TEL-1 | หยุด · ปกติ 3 + ด่วน 2 (ข้อความมีคำเฉพาะ) · admin เปิด `/telemetry` | `telemetry-pending`=3 → 0 หลังเปิด · มี `upstream-row` · หน้า/HTML/API ไม่มีข้อความลูกค้า | FR-18 NFR-07 V14 | P0 |

### 2.6 Upstream · Failover (CH-4)

| TC | ข้อมูล / ขั้นตอน | ผลที่คาดหวัง | อ้างอิง | P |
|---|---|---|---|---|
| TC-FO-1 | UI ส่ง 30 → admin `/telemetry` → อ่าน `hw/app/logs/nginx_access.log` | `upstream-row` 2 แถว count>0 `up` · รวม 30 (reset ล้างตัวนับก่อนทุก TC — QA-29) · log ≥ 2 upstream · ทุก `data-request-id` ของรอบนี้พบ **ครั้งเดียวพอดี** (นับเฉพาะ id ของรอบนี้) · ทุกบรรทัดลงท้าย `|hw-40b-0f4bd9` · 9 ช่อง | V15 FR-09 NFR-11 | P0 |
| TC-FO-2 | `run.sh` หยุด `mock-ai-1` รอ 10 วินาที → UI ส่ง 20 | ไม่มี ERROR ครบ 20 (ทุกแถวมีสถานะสุดท้าย) · ทั้ง 20 ถูกตอบโดย upstream ที่เหลือตัวเดียว · count รวมของตัวที่ไม่ down ≥ 20 · มี `upstream-row` ที่ `data-state=down` (container คืนสภาพโดย `docker compose down -v` ใน trap ของ `run.sh`) — QA-13 | V16 | P0 |

**รวม 97 TC** (P0 70 · P1 26 · P2 1) — rev.1 = 85 TC (P0 64 · P1 20 · P2 1) ซึ่งตรวจนับจาก TC ID ไม่ซ้ำแล้วตรงกับ spec (ตัวเลข 87 ของผู้ตรวจไม่ถูกต้อง — QA-33) · rev.2 เพิ่ม 12 TC: TC-RBAC-5/6 · TC-R2-4/5 · TC-R4-8 · TC-G2-7/8 · TC-Q-2 · TC-G6-8/9/10 · TC-G8-6 (ทุกข้อมี spec ใน `e2e/tests/` — `02-rules` และ `07-plan-review`)

## 3. ตาราง Test Case ขั้นต่ำของไฟล์โจทย์ (§9) → TC

| ขั้นต่ำ | TC ในแผนนี้ |
|---|---|
| TC-R1-1…3 | TC-R1-1 TC-R1-2 TC-R1-3 |
| TC-R2-1 · TC-R2-2 | TC-R2-1 TC-R2-2 |
| TC-R3-1…6 | TC-R3-1 … TC-R3-6 |
| TC-R4-1…3 | TC-R4-1 TC-R4-2 TC-R4-3 |
| TC-R4-4 | TC-R4-4 |
| TC-PRI-1 | TC-PRI-1 |
| TC-MOCK-1 | TC-MOCK-1 |

## 4. Traceability: FR / BR → TC

| ข้อกำหนด | TC ที่ครอบคลุม | หมายเหตุ |
|---|---|---|
| FR-01 | TC-AUTH-1 TC-AUTH-2 | |
| FR-02 | TC-RBAC-1…6 | |
| FR-03 | TC-UI-1 TC-G2-6 | |
| FR-04 | TC-G2-3 TC-G2-4 TC-G2-5 TC-G1-1 | |
| FR-05 | TC-G1-1 TC-G1-4 TC-G2-1 TC-G2-2 TC-G2-3 TC-G3-2 | |
| FR-06 | TC-G6-3 TC-G6-4 TC-G6-6 TC-G6-8 TC-G6-9 TC-G6-10 | |
| FR-07 | TC-G1-2 TC-Q-1 TC-Q-2 | |
| FR-08 | TC-Q-1 TC-Q-2 TC-G4-1…5 | `SKIP LOCKED` พิสูจน์ทางอ้อมด้วย seq ต่อเนื่องไม่ซ้ำ + `request_id` ไม่ซ้ำ (TC-Q-2) · ล็อกระดับ transaction = MG-6 |
| FR-09 | TC-FO-1 TC-G5-1 | เห็นเฉพาะ `X-Upstream` `X-Request-Id` และ Bearer แบบผ่านได้ (nginx ตรวจ key) · การปฏิเสธ key ผิด/ไม่มี และ field ใน body = **MG-3** (ยังไม่ทำ) |
| FR-10 | TC-CONF-1 TC-R1-1…3 TC-R3-* + unit (E10) | การปัดลง/หลาย token ที่ unit |
| FR-11 | TC-G5-2 + unit (E10) | เส้นทาง HTTP ล้มเหลวที่ E2E · JSON เสีย/`content=null`/`label=null` ที่ unit `parseCompletion` · วงจรลองซ้ำเมื่อ JSON เสียแบบมี DB = MG-5 |
| FR-12 | TC-G5-1 TC-G5-2 TC-G5-3 | timeout 60 วินาที = MG-5 (ยังไม่ทำ) |
| FR-13 | TC-R1-* … TC-R4-* TC-PRI-* | |
| FR-14 | TC-RES-1 TC-G1-3 | |
| FR-15 | TC-G8-1…6 TC-RBAC-4 | ประวัติ (ตาราง overrides) ไม่เห็นผ่าน UI/API → **MG-7 (ตรวจ DB ยังไม่ทำ)** |
| FR-16 | TC-G9-1…7 | เส้นแบ่งวัน = MG-2 |
| FR-17 | TC-G11-1 | |
| FR-18 | TC-TEL-1 TC-G6-2 TC-FO-1 TC-FO-2 | |
| FR-19 | TC-UI-1 TC-AUTH-1 | |
| FR-20 | TC-API-1 TC-API-2 | |
| FR-21 | TC-API-1 | |
| FR-22 | TC-MOCK-1…3 TC-G5-1 TC-G5-2 | |
| FR-23 | TC-G5-4 | |
| FR-24 | TC-G2-2 TC-MOCK-2 + unit `effectiveLength` | |
| FR-25 | ทุก TC รันซ้ำที่ `BUG_MODE=1` (D5) → [BUG-HUNT.md](BUG-HUNT.md) | |
| G1 | TC-G1-1…4 | |
| G2 | TC-G2-1…8 | |
| G3 | TC-G3-1 TC-G3-2 | |
| G4 | TC-G4-1…5 | |
| G5 | TC-G5-1…4 | |
| G6 | TC-G6-1…10 | นับ `PROCESSING` ใน P = MG-8 |
| G7 | TC-PRI-1…3 TC-R4-6 | |
| G8 | TC-G8-1…6 | |
| G9 | TC-G9-1…7 | เส้นแบ่งวัน 23:59:59 → **MG-2 (ยังไม่ทำ)** · ลำดับ "เทียบหลังปัด" (59.95→60.0 ไม่แดง) ตาม DESIGN ตรวจที่ unit QA-34 |
| G10 | TC-G9-1 TC-G9-2 TC-G10-1 TC-G10-2 | 59.9 / 60.0 / 60.1 ครบ 3 จุด |
| G11 | TC-G11-1 | |
| G12 | TC-RBAC-1…6 TC-G8-5 TC-TEL-1 | |
| R1 | TC-R1-1…5 | |
| R2 | TC-R2-1…5 | |
| R3 | TC-R3-1…6 | |
| R4 | TC-R4-1…8 | |

NFR ที่ E2E แตะ: NFR-07 (TC-TEL-1 · เฉพาะหน้า telemetry) · NFR-09 (health ใน `run.sh`) · NFR-10 (TC-G1-3) · NFR-11 (TC-FO-1) · NFR-15 (TC-RBAC-1 TC-RBAC-5) · NFR-08 / NFR-14 / NFR-01…06,12,13 อยู่ใน §8 (ยังไม่ทำ)

## 5. การครอบคลุมโจทย์กลาง V1–V17

| V | TC |
|---|---|
| V1 | TC-AUTH-1 TC-AUTH-2 TC-API-1 TC-MOCK-1 |
| V2 R1 · V3 R2 · V4 R3 · V5 R4 | TC-R1-1…3 · TC-R2-1,2 · TC-R3-1…6 · TC-R4-1…4 |
| V6 G7 | TC-PRI-1 |
| V7 G1 G2 | TC-G1-3 TC-G1-4 TC-G2-1 TC-G2-2 |
| V8 G3 | TC-G3-1 TC-G3-2 |
| V9 G4 | TC-G4-1 |
| V10 G5 | TC-G5-1 TC-G5-2 TC-G5-3 |
| V11 G6 | TC-G6-3 TC-G6-6 TC-G6-8 (+ TC-G6-1,2) |
| V12 G8 | TC-G8-1…3 TC-G8-5 |
| V13 G9–G11 | TC-G9-1…5 TC-G10-1,2 TC-G11-1 |
| V14 G12 | TC-RBAC-1…6 TC-TEL-1 |
| V15 | TC-FO-1 |
| V16 | TC-FO-2 |
| V17 | รัน TC ทั้งหมดกับ `BUG_MODE=1` (D5) |

## 6. Exit Criteria (ตัวเลข)

| # | เงื่อนไข | เกณฑ์ |
|---|---|---|
| E1 | TC ระดับ P0 ที่ผ่าน (ในโหมด `BUG_MODE=0`) | **100%** |
| E2 | TC ทั้งหมดที่ผ่าน | **≥ 95%** (ข้อที่ไม่ผ่านต้องจัดสาเหตุครบ 100%) |
| E3 | ข้อบกพร่องของเว็บที่ยังเปิดและระดับสูง (ผิดกติกา R1–R4/G1–G12) | **0** |
| E4 | Test Case ขั้นต่ำของโจทย์ §9 (17 ข้อ) | **ผ่าน 17/17** |
| E5 | FR และ BR (G1–G12 · R1–R4) ที่มี TC อย่างน้อย 1 ข้อ | **100%** (25 FR + 16 BR) |
| E6 | ชุด 30 รายการได้สถานะสุดท้ายครบ | **≤ 60 วินาที** (TC-G1-3 · นิยามเวลา §1) |
| E7 | TC ที่มี GIF ใน `hw/evidence/gif/` | **100%** ของ TC ที่รัน · ไฟล์ละ ≤ 1.5 MB |
| E8 | รันซ้ำ 2 รอบติด ผลต้องเหมือนกัน (ไม่มีข้อ flaky) | **0 ข้อที่ผลต่างกัน** |
| E9 | `BUG_MODE=1`: จำนวนกลุ่มกติกา (R1–R4 · G3–G6) ที่ชุดนี้ไม่ผ่าน | **≥ 3** (V17) · ต้องเทียบกับรัน `BUG_MODE=0` ที่ผ่าน 100% ในสภาพแวดล้อมเดียวกัน · ทุก TC ที่ตกต้องจัดเข้ากลุ่มกติกาที่ถูกแก้ และตัดความล้มเหลวจากโครงสร้างพื้นฐานออก (QA-32 · ต้องบันทึกใน BUG-HUNT.md — ยังไม่ได้ตรวจว่าเอกสารเดิมทำครบ) |
| E10 | unit test `node --test hw/test/rules-explain.test.mjs` (ครอบ `rules` `confidence` `lines` `batches` `upstreams` · 63 ข้อ) | **ผ่าน 100%** — เกตของส่วนที่ E2E เห็นไม่ได้: FR-10 FR-11 (JSON เสีย) · D-CF-1…5 · G10 หลังปัด (QA-07/08/34) |
| E11 | เกตที่เลื่อน MG-1…MG-9 (§8) | ก่อนอ้างว่า "ครบทุก NFR" ต้องมีหลักฐานแนบต่อเกต · ยังไม่มี = รายงานเป็น **ยังไม่ทำ** ไม่นับเป็นผ่าน |

## 7. การตรวจแผนโดย CLI ต่างค่าย (D3)

ตรวจแล้ว: ผู้เขียนแผน = Claude Code (Anthropic · Sonnet 5.5) · ผู้ตรวจ = OpenAI Codex CLI 0.179.0 (login ChatGPT · read-only · 2026-12-22) → รายละเอียด คำตัดสินรายข้อ และสถานะการแก้ทั้ง 37 ข้อ ดู [PLAN-REVIEW.md](PLAN-REVIEW.md) · ต้นฉบับผลตรวจ [evidence/codex-review/review_raw.md](evidence/codex-review/review_raw.md) · แผนฉบับนี้ = rev.2 (หลังแก้)

## 8. เกตที่เลื่อน / ทำด้วยมือ (ยังไม่ทำ — ห้ามนับเป็นผ่าน)

เหตุผลรวม: ต้องแตะ DB/ docker / นาฬิกา / GPU ซึ่ง E2E black-box ผ่านพอร์ต 3450 ทำไม่ได้ · ยังไม่ได้รันข้อใดในตารางนี้ (planned, **not automated**)

| ID | ครอบคลุม | วิธี (ขั้นต่ำ) | หลักฐานที่ต้องแนบ | อ้าง |
|---|---|---|---|---|
| MG-1 | NFR-14 กู้ `PROCESSING` ค้าง | หยุด Dispatcher · ตั้ง `processing_since` ของรายการด้วย SQL เป็น now−89s / −90s / −91s · เปิด · ตรวจว่า 89 ไม่คืน, ≥91 คืนเป็น `QUEUED` แล้วจบ และ `attempts` ไม่เพิ่ม | ผล SQL + `/results` | QA-11 |
| MG-2 | G9 เส้นแบ่งวัน ICT | แทรกรายการ DONE ด้วย SQL ที่ `created_at` = 16:59:59Z และ 17:00:00Z ของวันติดกัน → ดู `/report?date=` และ CSV ของทั้งสองวัน | ผล SQL + 2 รายงาน | QA-14 |
| MG-3 | FR-09 / NFR-08 Bearer | `docker compose exec web` ยิง `/v1/chat/completions` ตรงไปที่ nginx: ไม่มี key · key ผิด · key ถูก (ต้อง 401/403 · 401/403 · 200) · ดู body ที่ `mock-ai` ล็อก: path · `temperature=0` · `max_tokens=16` · `logprobs` · `top_logprobs=1` | ผลคำสั่ง + ล็อก | QA-09 |
| MG-4 | NFR-07/08 ความเป็นส่วนตัว/key | `git grep` หา key ทุก branch · ตรวจ `docker-compose.yml` ว่าเปิดพอร์ตออกเฉพาะ 8080 (นอกชุดทดสอบ) · ตรวจว่าไม่มี URL ภายนอกใน env/โค้ด (`AI_BASE_URL` ชี้ภายใน) | ผล grep + `docker compose config` | QA-10 |
| MG-5 | FR-11/12 timeout + JSON เสีย + นับสาย | ตั้ง `AI_TIMEOUT` ให้สั้นใน compose ชั่วคราว หรือ mock โหมดตอบช้า · ตรวจ `attempts` และจำนวนสายต่อรายการใน `nginx_access.log` | ล็อก | QA-07 QA-21 |
| MG-6 | FR-08 `SKIP LOCKED` | integration: เปิด 2 transaction แย่งแถวเดียวกัน · แต่ละรายการถูก claim ครั้งเดียว | ผล SQL | QA-12 |
| MG-7 | FR-15 ประวัติการแก้ | แก้ผล 2 ครั้งโดย reviewer ต่างกัน (ถ้ามีบัญชี) แล้ว `SELECT` ตาราง overrides: ผู้แก้ · เวลา · สถานะก่อน/หลัง ต้องครบ 2 แถว | ผล SQL | QA-06 |
| MG-8 | G6 นับ `PROCESSING` ใน P | ตั้ง `MOCK_DELAY_MS` ยาว หรือ SQL ตั้ง 1 รายการเป็น `PROCESSING` + 199 `QUEUED` แล้วส่ง 1 (ต้อง 429) · โค้ดปัจจุบัน `lib/batches.js:21` ใช้ `state IN ('QUEUED','PROCESSING')` | ผล SQL + HTTP | QA-01 |
| MG-9 | NFR-01…06 · 12 · 13 (GPU) และการลบ instance | gate แยกต่อข้อ: `loadgen/summary.json` · `hw_checker` macro_f1 (≥0.450, ≥ +0.030 baseline) · `failover_timeline.json` · `train-log.csv` ≤ 60 นาที · คำนวณ split ซ้ำจาก seed เทียบ `split.json` (ทำได้โดยไม่ใช้ GPU) · หลักฐานลบ instance | ไฟล์ผลตามระยะ M/C | QA-31 |

**ขอบเขตที่ตั้งใจไม่ทดสอบ:** US-27 มุมมอง "ต้องจัดการก่อน" (Could · ไม่ได้ทำ · นอกขอบเขตเกณฑ์ตรวจ ตาม USER-STORIES) — ถ้าทำภายหลังต้องมี TC: ค่าเริ่มต้นปิด · เปิดแล้ว ALERT/WARN ขึ้นบน · ปิดแล้วกลับ "ใหม่อยู่บน" (QA-36)

**TC ที่ตรวจเฉพาะ implementation (ไม่ได้มาจาก FR/BR โดยตรง · อ้าง DESIGN — QA-35):** TC-G4-5 (FIFO ภายในกลุ่ม) · TC-MOCK-3 (ส่วนนำวงเล็บเดี่ยว = ข้อความธรรมดา · DESIGN §การตัดสินใจ) · TC-API-2 (`seq` กลับเป็น 1 หลัง reset) · TC-G8-5 ส่วน "ERROR แก้ไม่ได้ → 400" · TC-G2-5 (`\n\n` ท้ายปฏิเสธ · §8.5)
