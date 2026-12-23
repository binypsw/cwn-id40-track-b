# D2-2 · คำตอบของ AI

> ไฟล์นี้เป็นสำเนาของ `D1-2` (พรอมต์/คำตอบชุดเดียวกัน ใช้กับหลายขั้น: D1, D2, D4, D5)

- ขั้น: D1, D2, D4, D5
- ผู้ตอบ: Claude Code subagent general-purpose (claude-sonnet-5-5)
- พรอมต์ที่ตอบ: [D2-2-prompt.md](D2-2-prompt.md)
- ข้อความด้านล่างคือคำตอบ/รายงานฉบับสุดท้ายของ AI ตรงตัว (ปกปิดเฉพาะ nonce)
- ไฟล์ที่ส่งมอบ (อยู่ที่อื่นใน repo): `../../test/CHARTERS.md` · `../../test/EXPLORATION.md` · `../../test/TEST-PLAN.md` · `../../test/e2e/` · `../../test/TEST-REPORT.md` · `../../test/BUG-HUNT.md`

---

ระยะ D (D1, D2, D4, D5) ของแทร็ก B ข้อ 2 เสร็จแล้ว ชุดหลักผ่าน 85 จาก 85 TC ไม่พบ defect ของเว็บ และไม่ได้แก้ซอร์สเว็บ ตอนจบไม่มี container ของ voc40b เหลืออยู่ และลบ `hw/app/.env` แล้ว

**ไฟล์ที่สร้าง** (ใต้ `D:\workspace\videcode_exam\CWN_id40\cwn-id40-track-b\hw\`)
- `test/CHARTERS.md` มี 4 ใบ (CH-1 ถึง CH-4) เขียนผลที่คาดไว้ก่อนสำรวจ
- `test/EXPLORATION.md` และ `test/exploration-raw.json` มาจากการรัน `explore.js` ใน docker จริง ไม่พบ defect บันทึกข้อสังเกต 5 ข้อ
- `test/TEST-PLAN.md` มี 85 TC (P0 64, P1 20, P2 1) พร้อมตาราง FR/BR → TC, การครอบคลุม V1–V17 และ Exit Criteria E1–E9 ที่เป็นตัวเลข รวม TC ขั้นต่ำ §9 ครบ 17 ข้อ
- `test/e2e/` มี:
  - `Dockerfile` (image `mcr.microsoft.com/playwright:v1.49.1-jammy` + ffmpeg), `package.json`, `playwright.config.js`
  - `lib.js`, `base.js`, `tests/01..06*.spec.js` (หนึ่ง test ต่อหนึ่ง TC), `explore.js`
  - `make-gifs.js` (ffmpeg palettegen, 8 fps, กว้าง 800 px), `report.js`, `report-notes.md`
  - `run.sh` (ตัวรันคำสั่งเดียว), `in-container.sh`
- `app/docker-compose.e2e.yml` เป็น service `e2e`
- `test/TEST-REPORT.md` สร้างอัตโนมัติ มีผลรายข้อ ลิงก์ GIF ประวัติการแก้สคริปต์ และผลเทียบ Exit Criteria
- `test/BUG-HUNT.md`, `test/evidence/bughunt/` (JSON, log และ GIF ของข้อที่ไม่ผ่าน), และส่วนต่อท้ายใน `docs/BUGS-SECRET.md`

**วิธีรัน:** `bash hw/test/e2e/run.sh` เปิดระบบที่พอร์ต 3450, รัน Playwright ใน docker, ทำ GIF, สร้าง TEST-REPORT.md แล้วปิดระบบ (`down -v`) ใช้ `BUG_MODE=1 bash hw/test/e2e/run.sh` สำหรับ D5

**ผลการรัน**
- **TC:** 85 ผ่าน 85, ไม่ผ่าน 0, ข้าม 0 TC-FO-2 รันแยกหลัง `run.sh` หยุด `mock-ai-1` 10 วินาที ชุด 30 รายการจบใน 3.8 วินาที (TC-G1-3)
- **GIF:** 85 ไฟล์ ครบทุก TC รวม 17.4 MB ใหญ่สุด 624 KB อยู่ที่ `hw/evidence/gif/`
- **D5 (`BUG_MODE=1`):** ผ่าน 80 ไม่ผ่าน 5 ก่อนเปิดเฉลย ผมอนุมานบั๊กไว้ 3 ข้อ แล้วเทียบกับ `BUGS-SECRET.md` ตรงทั้งหมด จับได้ **3 จาก 3** และไม่มี false positive:

  | บั๊กที่อนุมาน | TC ที่ไม่ผ่าน |
  |---|---|
  | R1 ค่าเท่ากับเส้น 80 ได้ WARN (`> 80` แทน `≥ 80`) | TC-R1-2 |
  | R3 ค่าเท่ากับเส้น 50 ได้ WARN (`> 50` แทน `≥ 50`) | TC-R3-2, TC-R3-5 |
  | G5 ลองซ้ำครั้งที่ 4 (`poison` ได้ attempts=4) | TC-G5-2, TC-G5-3 |

  ชุดนี้เขียนโดยรู้ว่าบั๊กอยู่ที่ค่าขอบ ผล 3/3 จึงไม่ได้แปลว่าจับบั๊กนอกค่าขอบได้ ผมเขียนไว้ใน BUG-HUNT.md แล้ว

**ข้อบกพร่องที่พบระหว่างทาง (ทั้งหมดเป็นสคริปต์ผิด ไม่ใช่เว็บ)**
1. รอบแรกไม่ผ่าน 6 ข้อ (TC-CONF-1, G1-1, G4-1, G8-1, G9-5, FO-1) เพราะ `test.beforeEach(reset)` ใน `base.js` ผูกกับไฟล์ spec แรกเท่านั้น ข้อมูลข้อก่อนหน้าจึงรั่วเข้าข้อถัดไป แก้เป็น auto fixture ยืนยันแล้วว่า `/api/test/reset` ของเว็บทำงานถูกต้อง
2. 11 TC ไม่มีวิดีโอเพราะใช้ `browser.newContext()` หรือเรียก API ล้วน แก้ให้ใช้ `page` เดียวและเพิ่ม `narrate()` แสดงผล API บนหน้าเว็บ
3. TC-FO-1 และ TC-FO-2 ล้มเพราะผมพิมพ์ `$eval` แทน `$$eval` ตอนแก้ข้อ 2

ทั้งหมดอยู่ใน "ประวัติการแก้" ของ TEST-REPORT.md

**สิ่งที่ยังไม่ได้ทำหรือมีข้อจำกัด**
- ไม่ได้ทำ D3 / `PLAN-REVIEW.md` ตามที่สั่ง ต้องใช้ CLI ต่างค่ายและบันทึกใน ledger
- E2E พิสูจน์ไม่ได้ในส่วนต่อไปนี้ (ระบุใน TEST-PLAN §1 และ report-notes):
  - NFR-14 (`PROCESSING` ค้างเกิน 90 วินาทีคืน `QUEUED`)
  - timeout 60 วินาทีของ G5
  - JSON โมเดลเสียแล้วเป็น ERROR
  - พารามิเตอร์ใน body ที่ Dispatcher ส่งไป AI
  - ประวัติการแก้ผล (FR-15 "เก็บประวัติ") เพราะไม่เห็นผ่าน UI หรือ API
  - เส้นแบ่งวัน 23:59:59/00:00:00 ICT
- E8 (รันซ้ำ 2 รอบผลเหมือนกัน) ผ่านเต็มทั้งชุด 2 รอบ (รอบ 3 มี 84 TC ไม่รวม TC-FO-2, รอบ 6 มี 85 TC) แต่รอบ 4–5 มีการแก้สคริปต์คั่น จึงไม่ได้ติดกัน ผมระบุเป็น ⚠️ ใน TEST-REPORT.md
- ระหว่างทางผมเผลอเปิดชุดทดสอบซ้อนกัน 2 ชุดอยู่ช่วงสั้น ๆ จึงไม่ใช้ผลช่วงนั้นเป็นหลักฐาน ใช้เฉพาะรอบที่รันเดี่ยว
- `app/.env` มีอยู่แล้วก่อนผมเริ่ม (เนื้อหาเหมือน `.env.example`) ผมลบทิ้งตามคำสั่ง ถ้าต้องใช้ ให้ `cp .env.example .env` ใหม่
- container `sg40a-e2e-run-*` ของ sibling agent ผมไม่ได้แตะ
