# D4-3 · คำตอบของ AI

> ไฟล์นี้เป็นสำเนาของ `D3-5` (พรอมต์/คำตอบชุดเดียวกัน ใช้กับหลายขั้น: D3, D2, D4)

- ขั้น: D3, D2, D4
- ผู้ตอบ: Claude Code subagent general-purpose (claude-sonnet-5-5)
- พรอมต์ที่ตอบ: [D4-3-prompt.md](D4-3-prompt.md)
- ข้อความด้านล่างคือคำตอบ/รายงานฉบับสุดท้ายของ AI ตรงตัว (ปกปิดเฉพาะ nonce)
- ไฟล์ที่ส่งมอบ (อยู่ที่อื่นใน repo): `../../test/PLAN-REVIEW.md` · `../../test/TEST-PLAN.md` · `../../test/TEST-REPORT.md` · `../../test/evidence/codex-review/`

---

## รายงานผลตรวจแผน (Codex) → แก้แผน/spec แล้ว

**ทำครบทุกข้อที่สั่ง ยกเว้นที่ระบุว่ายังเปิดอยู่ด้านล่าง ไม่ได้ commit/push และไม่ได้แตะ hw/app/web, mock-ai, ai, dashboard (อ่าน `lib/batches.js`, `queries.js`, `rules.js`, `lines.js`, `confidence.js` และ route ของ API เพื่อยืนยันข้อเท็จจริงเท่านั้น) ไม่ได้เปิด BUGS-SECRET.md และไม่ได้เปิด BUG-HUNT.md**

### คำตัดสิน 37 ข้อ
- Valid 18 (high 5 · medium 10 · low 3)
- Partly valid 18 (high 9 · medium 8 · low 1)
- Invalid 1 (QA-33)
- ตารางดิบของ Codex มี high 14 · medium 19 (QA-15…33) · low 4 (QA-34…37) แต่สรุปท้ายของ Codex เขียน 14/20/3 (ผิด 1 ข้อ) บันทึกไว้ใน PLAN-REVIEW §6 ส่วนไฟล์ดิบไม่ได้แก้

### ข้อที่ตรวจเอง
- **QA-33 Invalid:** นับ TC ID ไม่ซ้ำได้ 85 (P0 64 · P1 20 · P2 1) ตรงที่แผนประกาศ ตรงกับ spec 60 `test()` + 25 ข้อจากลูป `CASES` ใน 02-rules และผลรันเดิม 85/85 ส่วน 87 (67/19/1) ของ Codex ไม่ตรง E4 = 17 ข้อ ถูกต้อง
- **QA-37 Valid แต่ตัวเลขของ Codex ก็ไม่แม่น:** `exp(-0.0726)` = 0.929973 ผลคาด 92 ถูกอยู่แล้ว แก้ข้อความใน D-CF-1
- **QA-15 Partly:** ขาด L=1 และ 499 จริง เพิ่ม TC-G2-7
- **QA-34 Partly:** 1199/2000 = 59.95 ถูก แต่ DESIGN กำหนดไว้แล้วว่าเทียบหลังปัด (59.95 → 60.0 → ไม่แดง) เพิ่ม unit ยืนยัน และบันทึกว่านี่เป็นการตีความของผู้ออกแบบ
- **QA-14:** คำอ้างเดิมในแผนว่า "ครอบที่ระดับ unit" **ผิด** (unit ไม่มีเคสเส้นแบ่งวัน และการแบ่งวันอยู่ใน SQL) แก้คำอ้างในแผน แต่ตัวทดสอบยังไม่ทำ
- **QA-02 Valid:** TC-G6-6 ได้ 429 ทั้งกรณีด่วนนับและไม่นับใน P จึงพิสูจน์ไม่ได้ตามที่เขียน
- **QA-13:** Valid บางส่วน (เพิ่มการตรวจว่า upstream ที่เหลือตอบทั้ง 20) ส่วนที่ผิด: `waitRows(20)` รอทุกแถวจบและเช็คจำนวนแถวอยู่แล้ว และ `run.sh` มี trap `down -v` อยู่แล้ว
- **QA-24, QA-27, QA-23:** ส่วนใหญ่มี spec ครอบอยู่แล้ว (Codex ไม่เห็น spec) ระบุเหตุผลใน PLAN-REVIEW §5

### สถานะ 14 HIGH
- **Fixed ครบ 5:** QA-02 03 04 05 08
- **Fixed บางส่วน + Deferred ส่วนที่เหลือ 5:** QA-01 07 12 13 14 (ส่วนผิดของ QA-13 ปฏิเสธพร้อมหลักฐาน)
- **Deferred ทั้งข้อ 4:** QA-06 (ต้องอ่านตารางประวัติใน DB) · QA-09 (nginx ไม่เปิดพอร์ต) · QA-10 (เช็คลิสต์ ยังไม่รัน) · QA-11 (NFR-14 ต้องจัดอายุ 89/90/91 วินาทีด้วย SQL)
- Deferred ทั้งหมดอยู่ใน TEST-PLAN §8 เป็น MG-1…MG-9 พร้อมวิธีและหลักฐานที่ต้องแนบ ทุกข้อ **planned, not automated ยังไม่ได้รันสักข้อ** และห้ามนับเป็นผ่าน (E11)

### ไฟล์ที่แก้/สร้าง (ใต้ `D:\workspace\videcode_exam\CWN_id40\cwn-id40-track-b\hw\`)
- **สร้างใหม่:**
  - `test\PLAN-REVIEW.md`
  - `test\evidence\codex-review\review_raw.md` (สำเนาตรงตัวของ review_b.md ตรวจด้วย `cmp` แล้ว)
  - `test\evidence\codex-review\RUN.md` (ไม่มี secret)
  - `test\e2e\tests\07-plan-review.spec.js`
- **แก้ไข:**
  - `test\TEST-PLAN.md` (rev.2: รวม 97 TC = P0 70 · P1 26 · P2 1, traceability, Exit Criteria E6/E9 แก้ถ้อยคำ และเพิ่ม E10/E11, §7, §8)
  - `docs\TEST-DATA.md`
  - `test\rules-explain.test.mjs` (+5 unit)
  - `test\e2e\tests\01`, `02`, `03`, `04`, `06` (เพิ่ม/เข้มขึ้นเฉพาะที่เกี่ยวกับ QA)
  - `test\e2e\report-notes.md` (ต่อท้ายหมายเหตุ rev.2)
  - `test\TEST-REPORT.md` และ `evidence\gif\*` ถูกสร้างใหม่โดย `run.sh`
- **TC ใหม่ 12 ข้อ (ทุกข้อมี spec):** TC-RBAC-5/6 · TC-R2-4/5 · TC-R4-8 · TC-G2-7/8 · TC-Q-2 · TC-G6-8/9/10 · TC-G8-6
- **เสริมสมมติฐานใน TC เดิม:** TC-Q-1 (QUEUED พอดี) · TC-G5-3 · TC-G5-4 · TC-RES-1 (=300 และเรียงย้อนครบ) · TC-UI-1 (stamp 4 ส่วน) · TC-FO-1 (นับ request_id ครั้งเดียว) · TC-FO-2 · TC-G1-3 (≤60) · TC-RBAC-1

### สิ่งที่รันจริง
- `node --test hw/test/rules-explain.test.mjs` → **63 ผ่าน / 0 ไม่ผ่าน**
- `bash hw/test/e2e/run.sh` (voc40b พอร์ต 3450) รอบเดียว → **97 TC ผ่าน 97 · ไม่ผ่าน 0 · ข้าม 0** (main 96 + failover 1) GIF 97 ไฟล์ ใหญ่สุด 703 KB
- ก่อนรันเช็ค `docker ps` แล้ว ไม่แตะ `sg40a*` หรือ `*-gpu*` หลังรันไม่มี container `voc40b-*` (ยกเว้น `voc40b-gpu-nginx-1` ซึ่งเป็นของเดิม ไม่ได้แตะ)

### ที่ยังเปิดอยู่ / ข้อจำกัด
- **MG-1…9 ยังไม่ได้ทำ** (กู้ PROCESSING · เส้นแบ่งวัน ICT · Bearer · เช็คลิสต์ความปลอดภัย · timeout/JSON เสียผ่าน DB · ล็อก SKIP LOCKED · ประวัติ override · นับ PROCESSING ใน P · NFR GPU)
- รัน E2E เต็มชุดเพียง 1 ครั้ง ดังนั้น E8 (รันซ้ำ 2 รอบ) ของ rev.2 ยังไม่ได้ทำ
- spec ใหม่ยังไม่ได้พิสูจน์ด้วยการใส่บั๊ก (`BUG_MODE=1` ไม่ได้รันสำหรับ rev.2) ว่าตกจริงเมื่อ implementation ผิด เหตุผลเชิงตรรกะอยู่ใน PLAN-REVIEW §4 เท่านั้น
- การตัดสินว่าข้อไหน Valid/Invalid ทำโดย Claude ซึ่งเป็นผู้เขียนแผนเอง Codex ยังไม่ได้ตรวจผลแก้ rev.2 ซ้ำ บันทึกไว้ใน Limitations
- **ไม่มี `ledger.jsonl`:** `hw/agent-team/` มีแค่ `.gitkeep` ไม่ได้สร้าง ledger ปลอม ระบุไว้ใน PLAN-REVIEW §8
- คำสั่ง `codex exec` เต็มบรรทัดไม่ได้ถูกบันทึกไว้ RUN.md ระบุว่าเป็นรูปแบบโดยประมาณ และยืนยันเฉพาะข้อมูลจาก header ของ `run_b.log`
- ตรวจแล้วว่า E9 ที่เขียนเพิ่มไว้ในแผน ("ต้องบันทึกใน BUG-HUNT.md") ยังไม่ได้ตรวจว่า BUG-HUNT.md เดิมทำครบหรือไม่ (QA-32)
