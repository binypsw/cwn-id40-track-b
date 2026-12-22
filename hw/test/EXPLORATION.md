# Exploration Notes · VoiceOfCustomer (แทร็ก B · ข้อ 2)

สำรวจจริงเมื่อ 2026-12-22 ด้วย `hw/test/e2e/explore.js` (Playwright/Chromium ใน docker + `fetch` ตรงที่ API) กับเว็บ `AI_MODE=mock BUG_MODE=0` พอร์ต 3450 · ผลดิบทั้งหมด [exploration-raw.json](exploration-raw.json)
ทุกข้อเขียน "ผลที่คาด" (จาก [CHARTERS.md](CHARTERS.md) ซึ่งเขียนก่อน) คู่กับ "ที่พบจริง" · ไม่มีข้อไหนที่เป็นการเดา

สรุป: **ไม่พบ defect** ในรอบสำรวจ (BUG_MODE=0) · พบ 5 ข้อสังเกต (ไม่ผิดกติกา) ที่ใช้ปรับสคริปต์/แผน ดูข้อ "ข้อสังเกต" ท้ายไฟล์

## CH-1 · Auth และ RBAC

| # | ผลที่คาด | ที่พบจริง | ตรง? |
|---|---|---|---|
| 1 | รหัสผิด → `login-error` อยู่ที่ `/login` ไม่มี cookie | ข้อความ "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" · URL `/login` · `ctx.cookies()` ว่าง | ✔ |
| 2 | staff1 login แล้วเข้า `/submit` ได้ · `/report` `/telemetry` กลับ `/login` | หน้าแรก `/submit` · `/submit` `/results` 200 · `/report` และ `/telemetry` redirect ไป `/login` | ✔ |
| 3 | admin1 เปิด `/submit` `/results` `/report` ไม่ได้ | หน้าแรก `/telemetry` · สามหน้านั้น redirect ไป `/login` · `/telemetry` เปิดได้ | ✔ |
| 3b | reviewer1 เปิด `/submit` `/telemetry` ไม่ได้ | หน้าแรก `/results` · `/submit` `/telemetry` → `/login` · `/results` `/report` เปิดได้ | ✔ |
| 4 | API ไม่ล็อกอิน → 401 | `/api/results` `/api/report` `/api/telemetry` `/api/report/csv` `/api/me` = 401 ทั้งหมด | ✔ |
| 5 | test API ไม่มี/key ผิด → ปฏิเสธ | ทั้งสองกรณี 403 | ✔ |
| 6 | staff ยิง override ตรง · admin ส่งงาน → 403 | 403 · 403 | ✔ |
| 7 | ทุกหน้ามี `build-stamp` `hw-40b-0f4bd9` · ไม่มีช่องไฟล์ | `hw-40b-0f4bd9 · mock · unknown · 2026-12-22T08:47:44.836Z` · `input[type=file]` = 0 | ✔ (commit = `unknown` เพราะ build ไม่ได้ส่ง `GIT_COMMIT`) |

## CH-2 · ค่าขอบการแยกบรรทัดและข้อความ

| # | ผลที่คาด | ที่พบจริง | ตรง? |
|---|---|---|---|
| 1 | ว่าง → ปฏิเสธ · 1 บรรทัด → รับ | 400 "ไม่มีข้อความ ชุดต้องมี 1-30 รายการ (G1)" · 201 | ✔ |
| 2 | 30 รับ · 31 ปฏิเสธไม่เพิ่ม | 201 · 400 "ชุดมี 31 รายการ เกิน 30 (G1)" added=0 | ✔ |
| 3 | 500 รับ · 501 ปฏิเสธ | 201 · 400 "บรรทัดที่ 1 ยาว 501 ตัวอักษร เกิน 500 (G2)" | ✔ |
| 4 | `[[neg:90]] `+500 รับ ได้ ALERT · +501 ปฏิเสธ | 201 และสถานะ ALERT · 400 | ✔ |
| 5 | ช่องว่าง 5+5 รอบ 500 ตัวอักษร รับ | 201 (ได้ OK, length 500) | ✔ |
| 6 | บรรทัดว่างกลาง → ปฏิเสธ · ช่องว่างล้วน → ปฏิเสธ | 400 "บรรทัดที่ 3 ว่าง (G2)" · ช่องว่างล้วนทั้งก้อน 400 ข้อความของ G1 (ถูก trim จนไม่มีบรรทัด) | ✔ |
| 7 | `\n` ท้าย 1 ตัว รับ 5 · `\n\n` ท้าย 2 ตัวปฏิเสธ | 201 size 5 · 400 "บรรทัดที่ 6 ว่าง (G2)" | ✔ |
| 8 | (ไม่ได้คาดไว้) CRLF | รับ 3 รายการ — เก็บเป็นข้อสังเกต | — |
| 9 | ด่วน 4/5 รับ · 6 ปฏิเสธ · ปกติ 6 รับ | 201 · 201 · 400 "ชุดด่วนมี 6 รายการ เกิน 5 (G3)" · 201 | ✔ |
| 10 | multipart → 4xx | 415 | ✔ |
| 11 | ข้อความ 1–2 ตัวอักษร รับแล้ว INVALID | `ดี` `55` `[[q:90]] ?!` `[[neg:70]] แย` = INVALID · `ดีๆ` = OK | ✔ |
| 12 | UI แสดง `submit-error` เมื่อ 501 | ข้อความ "บรรทัดที่ 1 ยาว 501 ตัวอักษร เกิน 500 (G2)" | ✔ |

## CH-3 · คิว · ลำดับ · ลองซ้ำ · เพดาน

| # | ผลที่คาด | ที่พบจริง | ตรง? |
|---|---|---|---|
| 1 | Dispatcher หยุด → รอ `seq` ว่าง attempts 0 | `status`/`state` = `QUEUED` · seq null · attempts 0 | ✔ |
| 2 | ลำดับหยิบ ปกติ10+ด่วน5+5 = `UUUUNUUUUNUUNNNNNNNN` | ตรงตัว | ✔ |
| 3 | fail2 → ผลปกติ attempts 3 · poison → ERROR attempts 3 ไม่มี label | ALERT/3 (neg) · ERROR/3 label null conf null · รายการปกติ attempts 1 · หลังรอ 4 s attempts ยัง `[1,1,3,3]` | ✔ |
| 4 | P=170: +30 รับ (200) · +30 อีก ถูกปฏิเสธ | 201 · 429 `Retry-After: 240` (230 → ⌈30÷8⌉×60 = 240 ตรงสูตร) | ✔ |
| 5 | P=200 +1 → 429 · `Retry-After: 60` · ด่วน 5 รับ | 429 `60` · 201 | ✔ |
| 6 | telemetry `pending` ไม่นับด่วน | `pending: 200` ขณะ QUEUED รวม 205 | ✔ |

## CH-4 · แก้ผล · รายงาน · CSV · telemetry · upstream

| # | ผลที่คาด | ที่พบจริง | ตรง? |
|---|---|---|---|
| 1 | reviewer เห็น `override-open` ทุกแถวที่ DONE | 2 ปุ่มจาก 2 แถว | ✔ |
| 2 | เหตุผล 9 ตัว ปฏิเสธ สถานะคงเดิม · "ประชดค่ะ" ปฏิเสธ | `override-error` "เหตุผลต้องยาวอย่างน้อย 10 ตัวอักษร (G8)" · สถานะยัง ALERT · "ประชดค่ะ" ข้อความเดียวกัน | ✔ |
| 3 | 10 ตัว รับ original คงเดิม | status OK, original ALERT | ✔ |
| 4 | `report-date` = วันนี้ · U1 และ U2 เสมอ | `2026-12-22` · U1 `100.0`/2 · U2 `NA`/0 | ✔ |
| 5 | CSV หัวและตัวเลขตรง | `report_2026-12-22.csv` · `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · `…,U1,2,2,0,0,0,0,100.0` · `…,U2,0,0,0,0,0,0,NA` | ✔ |
| 6 | `/telemetry` ไม่มีข้อความลูกค้า | หน้าไม่มี "ดีมาก"/"แย่มาก" · API keys = `pending by_state paused upstreams` เท่านั้น | ✔ |
| 7 | ส่ง 30 → 2 upstream count>0 | `172.18.0.2:9000` 16 · `172.18.0.4:9000` 14 · ทั้งคู่ `up` | ✔ |

## ข้อสังเกต (ไม่ใช่ defect)

1. สถานะของรายการที่ยังไม่ถูกประมวลผลคือ `QUEUED` (ใน `data-status` ด้วย) ไม่ใช่ค่าว่าง → TC-Q-1 ใช้ "ไม่อยู่ในกลุ่มสถานะสุดท้าย"
2. หน้าแรกหลัง login ต่างตามบทบาท: staff `/submit` · reviewer `/results` · admin `/telemetry` → TC-AUTH-1 ตรวจค่านี้
3. `GET /api/results` มี `state` (QUEUED/PROCESSING/DONE/ERROR) แต่ไม่มีประวัติการแก้ผล → ตรวจ "เก็บประวัติ" (FR-15) ผ่าน UI/API ไม่ได้ → ระบุเป็นช่องว่างใน TEST-PLAN §4
4. `build-stamp` แสดง commit เป็น `unknown` เมื่อ build โดยไม่ส่ง `GIT_COMMIT` (เป็นไปตาม DESIGN §11) · `/login` ก็มี `build-stamp` ด้วย
5. CRLF ถูกรับเป็นตัวแบ่งบรรทัดปกติ (ไม่นับ `\r` เป็นความยาว) — ไม่มีในกติกา จึงไม่ทำเป็น TC
