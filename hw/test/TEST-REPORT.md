# TEST REPORT · VoiceOfCustomer (แทร็ก B · ข้อ 2)

สร้างอัตโนมัติโดย `hw/test/e2e/report.js` · 2026-12-22T18:02:28.349Z · โหมด AI_MODE=mock BUG_MODE=0 · Playwright 1.49.1 (chromium ใน docker)

**สรุป: 97 TC · ผ่าน 97 · ไม่ผ่าน 0 · ข้าม 0**

GIF ใน hw/evidence/gif: 97 ไฟล์ · รวม 16.42 MB · ใหญ่สุด 665 KB

| TC | ทดสอบ | ผล | เวลา (s) | GIF | หมายเหตุ/สาเหตุ |
|---|---|---|---|---|---|
| TC-AUTH-1 | เข้าสู่ระบบ 4 บัญชีผ่าน UI ได้หน้าแรกตามบทบาท (V1) | ✅ ผ่าน | 4.4 | [gif](../evidence/gif/TC-AUTH-1.gif) |  |
| TC-AUTH-2 | รหัสผ่านผิดเข้าไม่ได้ แสดง login-error (FR-01) | ✅ ผ่าน | 0.9 | [gif](../evidence/gif/TC-AUTH-2.gif) |  |
| TC-RBAC-1 | staff2 ไม่เห็นรายการของ U1 ทั้ง UI และ API (G12 NFR-15 V14) | ✅ ผ่าน | 2.0 | [gif](../evidence/gif/TC-RBAC-1.gif) |  |
| TC-RBAC-2 | admin1 เข้า /submit /results /report ไม่ได้ ส่งงาน/แก้ผลไม่ได้ (G12 V14) | ✅ ผ่าน | 2.0 | [gif](../evidence/gif/TC-RBAC-2.gif) |  |
| TC-RBAC-3 | staff1 เข้า /telemetry /report ไม่ได้ · reviewer เข้า /submit /telemetry ไม่ได้ (G12 V14) | ✅ ผ่าน | 3.1 | [gif](../evidence/gif/TC-RBAC-3.gif) |  |
| TC-RBAC-4 | reviewer เห็น U1+U2 และมี override-open · staff ไม่มี (G12 FR-15) | ✅ ผ่าน | 1.7 | [gif](../evidence/gif/TC-RBAC-4.gif) |  |
| TC-UI-1 | /submit มี submit-text/urgent/send ไม่มีช่องไฟล์ · ทุกหน้ามี build-stamp (FR-03 FR-19) | ✅ ผ่าน | 2.3 | [gif](../evidence/gif/TC-UI-1.gif) |  |
| TC-API-1 | /api/health 200 {"status":"ok"} · test API ต้องมี X-Test-Key (FR-20 FR-21) | ✅ ผ่าน | 2.0 | [gif](../evidence/gif/TC-API-1.gif) |  |
| TC-API-2 | reset ล้างรายการ+รายงาน คงบัญชี ตั้ง seq กลับ 0 และเปิด Dispatcher (FR-20) | ✅ ผ่าน | 3.4 | [gif](../evidence/gif/TC-API-2.gif) |  |
| TC-R1-1 | "[[neg:79]] ส่งช้า" → WARN | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R1-1.gif) |  |
| TC-R1-2 | "[[neg:80]] ส่งช้า" → ALERT | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R1-2.gif) |  |
| TC-R1-3 | "[[neg:81]] ส่งช้า" → ALERT | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R1-3.gif) |  |
| TC-R1-4 | "[[neg:0]] ส่งช้า" → WARN | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R1-4.gif) |  |
| TC-R1-5 | "[[neg:100]] ส่งช้า" → ALERT | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R1-5.gif) |  |
| TC-R2-1 | "[[q:10]] มีสีดำไหม" → WARN | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R2-1.gif) |  |
| TC-R2-2 | "[[q:99]] มีสีดำไหม" → WARN | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R2-2.gif) |  |
| TC-R2-3 | "[[q:80]] ส่งต่างจังหวัดได้ไหม" → WARN | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R2-3.gif) |  |
| TC-R2-4 | "[[q:0]] คำถาม" → WARN | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R2-4.gif) |  |
| TC-R2-5 | "[[q:100]] คำถาม" → WARN | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R2-5.gif) |  |
| TC-R3-1 | "[[pos:49]] ใช้ได้" → WARN | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R3-1.gif) |  |
| TC-R3-2 | "[[pos:50]] ใช้ได้" → OK | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R3-2.gif) |  |
| TC-R3-3 | "[[pos:51]] ใช้ได้" → OK | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R3-3.gif) |  |
| TC-R3-4 | "[[neu:49]] ใช้ได้" → WARN | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-R3-4.gif) |  |
| TC-R3-5 | "[[neu:50]] ใช้ได้" → OK | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-R3-5.gif) |  |
| TC-R3-6 | "[[neu:51]] ใช้ได้" → OK | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R3-6.gif) |  |
| TC-R4-1 | "ดี" → INVALID | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-R4-1.gif) |  |
| TC-R4-2 | "ดีๆ" → OK | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R4-2.gif) |  |
| TC-R4-3 | "ดีนะ" → OK | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R4-3.gif) |  |
| TC-R4-4 | "[[xx:90]] ส่งช้า" → INVALID | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R4-4.gif) |  |
| TC-R4-5 | "55" → INVALID | ✅ ผ่าน | 2.5 | [gif](../evidence/gif/TC-R4-5.gif) |  |
| TC-R4-6 | "[[q:90]] ?!" → INVALID | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-R4-6.gif) |  |
| TC-PRI-1 | "[[neg:95]] แย" → INVALID | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-PRI-1.gif) |  |
| TC-PRI-2 | "[[neg:70]] แย" → INVALID | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-PRI-2.gif) |  |
| TC-PRI-3 | "[[q:50]] ใช่" → WARN | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-PRI-3.gif) |  |
| TC-MOCK-1 | "สินค้าถึงแล้ว" → OK | ✅ ผ่าน | 3.0 | [gif](../evidence/gif/TC-MOCK-1.gif) |  |
| TC-MOCK-2 | "[[pos:85]]  สองช่องว่าง" → OK | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-MOCK-2.gif) |  |
| TC-R4-7 | "ดีๆ" ประกอบด้วย ด+ี+ๆ นับเป็น 3 code point ไม่ใช่ grapheme → OK (G2 note · D-THAI-1) | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-R4-7.gif) |  |
| TC-CONF-1 | conf_pct = ⌊exp(logprob)×100⌋ ตรงกับค่าที่ mock ตั้ง 30 ค่า ไม่คลาดเพราะทศนิยม (FR-10) | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-CONF-1.gif) |  |
| TC-MOCK-3 | ส่วนนำที่ไม่ตรงรูปแบบถือเป็นข้อความธรรมดา neu 90 → OK (FR-22 DESIGN §11) | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-MOCK-3.gif) |  |
| TC-G1-1 | ข้อความว่าง (0 รายการ) ปฏิเสธ แสดง submit-error (G1 FR-05) | ✅ ผ่าน | 1.0 | [gif](../evidence/gif/TC-G1-1.gif) |  |
| TC-G1-2 | 1 รายการรับ (G1 FR-07) | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-G1-2.gif) |  |
| TC-G1-3 | 30 รายการรับ และได้สถานะสุดท้ายครบภายใน 60 วินาที (G1 NFR-10 V7) | ✅ ผ่าน | 4.3 | [gif](../evidence/gif/TC-G1-3.gif) |  |
| TC-G1-4 | 31 รายการปฏิเสธทั้งชุด ไม่มี result-row เพิ่ม (G1 FR-05 V7) | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-G1-4.gif) |  |
| TC-G2-1 | 500 ตัวอักษรรับ ได้ OK · 501 ปฏิเสธทั้งชุด (G2 V7) | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-G2-1.gif) |  |
| TC-G2-2 | ส่วนนำ [[neg:90]] ไม่นับใน 500: +500 รับ ได้ ALERT · +501 ปฏิเสธ (FR-24 G2) | ✅ ผ่าน | 2.8 | [gif](../evidence/gif/TC-G2-2.gif) |  |
| TC-G2-3 | บรรทัดว่างตรงกลาง และบรรทัดช่องว่างล้วน → ปฏิเสธทั้งชุด 0 รายการเข้า (G2 FR-04) | ✅ ผ่าน | 0.9 | [gif](../evidence/gif/TC-G2-3.gif) |  |
| TC-G2-4 | \n ท้ายสุด 1 ตัวถูกตัด รับ 5 รายการ · ช่องว่างหัวท้ายถูกตัด L นับหลัง trim (FR-04 D-G2-7/8/9) | ✅ ผ่าน | 1.8 | [gif](../evidence/gif/TC-G2-4.gif) |  |
| TC-G2-5 | \n\n ท้ายสุด 2 ตัว (เหลือบรรทัดว่าง) ปฏิเสธ ตามการตีความ §8.5 (FR-04) | ✅ ผ่าน | 0.8 | [gif](../evidence/gif/TC-G2-5.gif) |  |
| TC-G2-6 | ส่งไฟล์แบบ multipart ที่ /api/batches ถูกปฏิเสธ (FR-03 D-G2-10) | ✅ ผ่าน | 2.1 | [gif](../evidence/gif/TC-G2-6.gif) |  |
| TC-G3-1 | ชุดด่วน 4 และ 5 รับ data-urgent=true · ปกติ 6 รับ data-urgent=false (G3 V8) | ✅ ผ่าน | 3.3 | [gif](../evidence/gif/TC-G3-1.gif) |  |
| TC-G3-2 | ชุดด่วน 6 ปฏิเสธทั้งชุด ไม่บันทึกรายการใด (G3 FR-05 V8) | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-G3-2.gif) |  |
| TC-Q-1 | Dispatcher หยุด: รายการรอคิว (ยังไม่มี seq attempts=0) → เปิดแล้วจบครบ (FR-07 FR-08) | ✅ ผ่าน | 4.3 | [gif](../evidence/gif/TC-Q-1.gif) |  |
| TC-G4-1 | ปกติ 10 + ด่วน 5 + ด่วน 5: ด่วนไม่ติดกันเกิน 4 ขณะมีปกติรอ และด่วนทุกตัวก่อนปกติตัวที่ 3 (G4 V9) | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-G4-1.gif) |  |
| TC-G4-2 | ด่วนติดกัน 3 แล้วมีปกติรอ → ตัวถัดไปเป็นด่วนได้ (G4) | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-G4-2.gif) |  |
| TC-G4-3 | ด่วนติดกัน 4 แล้วมีปกติรอ → ตัวถัดไปต้องเป็นปกติ (G4) | ✅ ผ่าน | 2.5 | [gif](../evidence/gif/TC-G4-3.gif) |  |
| TC-G4-4 | ไม่มีปกติรอ → ด่วน 5 หยิบต่อเนื่อง seq 1-5 (G4) | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-G4-4.gif) |  |
| TC-G4-5 | กลุ่มเดียวกันเรียงตามเวลารับ (FIFO) ทั้งปกติและด่วน (G4) | ✅ ผ่าน | 2.7 | [gif](../evidence/gif/TC-G4-5.gif) |  |
| TC-G5-1 | fail2: ล้มเหลว 2 ครั้งแล้วสำเร็จครั้งที่ 3 → ผลปกติ attempts=3 (G5 V10 FR-12) | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-G5-1.gif) |  |
| TC-G5-2 | poison: ล้มเหลวครบ 3 → ERROR attempts=3 ไม่มีคำตอบ (G5 FR-11 V10) | ✅ ผ่าน | 7.2 | [gif](../evidence/gif/TC-G5-2.gif) |  |
| TC-G5-3 | ชุดผสม fail2 + poison + ปกติ 5: รายการอื่นได้ผลครบ attempts=1 (G5 V10 D-G5-3) | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-G5-3.gif) |  |
| TC-G5-4 | ส่งรายการ ERROR ใหม่ได้เป็นรายการใหม่ (G5 FR-23) | ✅ ผ่าน | 4.9 | [gif](../evidence/gif/TC-G5-4.gif) |  |
| TC-G6-1 | P=180 ส่ง 19 (P+n=199) รับ (G6 V11) | ✅ ผ่าน | 1.2 | [gif](../evidence/gif/TC-G6-1.gif) |  |
| TC-G6-2 | P=170 ส่ง 30 (P+n=200) รับ · telemetry-pending = 200 (G6 FR-18) | ✅ ผ่าน | 1.6 | [gif](../evidence/gif/TC-G6-2.gif) |  |
| TC-G6-3 | P=200 ส่ง 1 (201) → 429 Retry-After 60 · submit-error · ไม่บันทึก (G6 V11 FR-06) | ✅ ผ่าน | 1.2 | [gif](../evidence/gif/TC-G6-3.gif) |  |
| TC-G6-4 | P=180 ส่ง 30 (210) → 429 Retry-After 120 ไม่บันทึกอะไร (G6) | ✅ ผ่าน | 1.2 | [gif](../evidence/gif/TC-G6-4.gif) |  |
| TC-G6-5 | สูตร Retry-After: P+n=208 → 60 · 209 → 120 · 217 → 180 (G6) | ✅ ผ่าน | 2.4 | [gif](../evidence/gif/TC-G6-5.gif) |  |
| TC-G6-6 | P=200 ชุดด่วน 5 ยังรับ · ปกติ 1 ยัง 429 แม้มีด่วนค้าง (G6 V11) | ✅ ผ่าน | 1.3 | [gif](../evidence/gif/TC-G6-6.gif) |  |
| TC-G6-7 | หลังคิวระบาย (เปิด Dispatcher) ส่งปกติได้อีก (G6 FR-06) | ✅ ผ่าน | 15.4 | [gif](../evidence/gif/TC-G6-7.gif) |  |
| TC-RES-1 | /results หน้าเดียวไม่แบ่งหน้า แสดง ≥ 300 แถว ใหม่อยู่บน (FR-14) | ✅ ผ่าน | 21.3 | [gif](../evidence/gif/TC-RES-1.gif) |  |
| TC-G8-1 | เหตุผล 9 ตัวปฏิเสธ แสดง override-error สถานะเดิมคงอยู่ (G8 V12) | ✅ ผ่าน | 1.4 | [gif](../evidence/gif/TC-G8-1.gif) |  |
| TC-G8-2 | เหตุผล 10 ตัวรับ data-original-status = ค่าเดิม status ใหม่ (G8 V12 FR-15) | ✅ ผ่าน | 1.7 | [gif](../evidence/gif/TC-G8-2.gif) |  |
| TC-G8-3 | เหตุผล 11 ตัวรับ · แก้ซ้ำ original_status ยังเป็นค่าแรกจากโมเดล (G8 V12) | ✅ ผ่าน | 1.7 | [gif](../evidence/gif/TC-G8-3.gif) |  |
| TC-G8-4 | เหตุผลช่องว่างหัวท้าย (8+ช่องว่าง) และ "ประชดค่ะ" 8 code point ปฏิเสธ · ไทย 24 รับ (G8 D-G8-4/5/6) | ✅ ผ่าน | 1.8 | [gif](../evidence/gif/TC-G8-4.gif) |  |
| TC-G8-5 | staff/admin แก้ผลไม่ได้ (403) · ไม่แก้รายการ ERROR/สถานะที่ไม่มี (G8 G12 V12) | ✅ ผ่าน | 3.4 | [gif](../evidence/gif/TC-G8-5.gif) |  |
| TC-G9-1 | OK 3 WARN 1 ALERT 1 → 60.0 ไม่แดง (G9 G10 เท่ากับเส้น V13) | ✅ ผ่าน | 1.8 | [gif](../evidence/gif/TC-G9-1.gif) |  |
| TC-G9-2 | OK 29 ALERT 21 → 58.0 แดง (G10 ต่ำกว่าเส้น) | ✅ ผ่าน | 4.7 | [gif](../evidence/gif/TC-G9-2.gif) |  |
| TC-G9-3 | INVALID 4 + ERROR 2 เท่านั้น → NA ไม่แดง total=6 (G9 หาร 0) | ✅ ผ่าน | 2.4 | [gif](../evidence/gif/TC-G9-3.gif) |  |
| TC-G9-4 | OK 2 + INVALID 4 + ERROR 2 → 100.0 (ไม่นับ INVALID/ERROR) (G9 V13) | ✅ ผ่าน | 2.4 | [gif](../evidence/gif/TC-G9-4.gif) |  |
| TC-G9-5 | ก่อนแก้ 30.0 แดง → reviewer แก้ ALERT 3 รายการเป็น OK ผ่าน UI → 60.0 ไม่แดง (G9 G10 V13) | ✅ ผ่าน | 3.5 | [gif](../evidence/gif/TC-G9-5.gif) |  |
| TC-G9-6 | ปัดครึ่งขึ้น: 1/3 → 33.3 แดง · 1/16 = 6.25 → 6.3 แดง (G9) | ✅ ผ่าน | 3.2 | [gif](../evidence/gif/TC-G9-6.gif) |  |
| TC-G10-1 | ใต้เส้น: OK 118 ALERT 79 = 59.898 → 59.9 แดง (G10 ต่ำกว่า 0.1) | ✅ ผ่าน | 13.9 | [gif](../evidence/gif/TC-G10-1.gif) |  |
| TC-G10-2 | เหนือเส้น: OK 95 ALERT 63 = 60.127 → 60.1 ไม่แดง (G10 สูงกว่า 0.1) | ✅ ผ่าน | 11.2 | [gif](../evidence/gif/TC-G10-2.gif) |  |
| TC-G9-7 | วันของรายงาน: report-date เริ่มวันนี้ Asia/Bangkok · วันอื่นไม่มีข้อมูล NA · มีแถว U1 U2 เสมอ (FR-16 G9) | ✅ ผ่าน | 3.3 | [gif](../evidence/gif/TC-G9-7.gif) |  |
| TC-G11-1 | ปุ่ม report-export-csv: หัวคอลัมน์ครบตามลำดับ ตัวเลขตรง report-row (G11 FR-17 V13) | ✅ ผ่าน | 3.4 | [gif](../evidence/gif/TC-G11-1.gif) |  |
| TC-TEL-1 | /telemetry: pending นับเฉพาะปกติ (ไม่นับด่วน) และไม่แสดงเนื้อหาข้อความลูกค้า (FR-18 NFR-07 V14) | ✅ ผ่าน | 3.4 | [gif](../evidence/gif/TC-TEL-1.gif) |  |
| TC-FO-1 | ส่ง 30 รายการ → upstream-row 2 แถว count>0 ทั้งคู่ · nginx_access.log มี 2 upstream · request_id ตรงล็อก (V15  | ✅ ผ่าน | 5.1 | [gif](../evidence/gif/TC-FO-1.gif) |  |
| TC-G6-8 | P=199 + ด่วน 5 แล้วปกติ 1 → รับ (ด่วนไม่นับใน P) · ปกติตัวถัดไป 429 (G6 V11 QA-02) | ✅ ผ่าน | 3.1 | [gif](../evidence/gif/TC-G6-8.gif) |  |
| TC-G6-9 | P นับรวมทุกทีม: U1 100 + U2 100 แล้วทั้งสองทีมส่งปกติ 1 → 429 (G6 FR-06 QA-01) | ✅ ผ่าน | 1.4 | [gif](../evidence/gif/TC-G6-9.gif) |  |
| TC-G6-10 | ส่งพร้อมกัน 20 คำขอที่ P=190 → รับ 10 ปฏิเสธ 10 P=200 พอดี (G6 FR-06 QA-03) | ✅ ผ่าน | 2.5 | [gif](../evidence/gif/TC-G6-10.gif) |  |
| TC-RBAC-5 | ส่งงานโดยปลอม unit/team ในคำขอไม่ได้ · staff2 ส่งใหม่/แก้ผลรายการของ U1 ไม่ได้ (G12 NFR-15 QA-04) | ✅ ผ่าน | 1.7 | [gif](../evidence/gif/TC-RBAC-5.gif) |  |
| TC-RBAC-6 | เมทริกซ์ endpoint × บทบาท: results/report/csv/telemetry/batches/override (G12 FR-02 FR-17 QA-05) | ✅ ผ่าน | 3.1 | [gif](../evidence/gif/TC-RBAC-6.gif) |  |
| TC-Q-2 | เปิด Dispatcher เมื่อมีคิว 30 ต้องไม่หยิบซ้ำ: seq 1–30 ไม่ซ้ำ · attempts=1 · request_id ไม่ซ้ำ (FR-08 QA-12) | ✅ ผ่าน | 2.6 | [gif](../evidence/gif/TC-Q-2.gif) |  |
| TC-G2-7 | ขอบล่าง G2: ยาว 1 ตัวรับ (แล้ว INVALID) · 499 ตัวรับ OK · 0 ตัวปฏิเสธ (G2 R4 QA-15) | ✅ ผ่าน | 0.9 | [gif](../evidence/gif/TC-G2-7.gif) |  |
| TC-G2-8 | นับเป็น code point: อีโมจิ 500 ตัวรับ · 501 ตัวปฏิเสธทั้งชุด (G2 QA-16) | ✅ ผ่าน | 0.8 | [gif](../evidence/gif/TC-G2-8.gif) |  |
| TC-R4-8 | อีโมจิ 😀ก = 2 code point (UTF-16 = 3) → INVALID · 😀กข = 3 → OK (R4 G2 QA-16) | ✅ ผ่าน | 4.5 | [gif](../evidence/gif/TC-R4-8.gif) |  |
| TC-G8-6 | เหตุผลแก้ผลนับ code point: อีโมจิ 9 ตัวปฏิเสธ · 10 ตัวรับ (G8 QA-16) | ✅ ผ่าน | 1.1 | [gif](../evidence/gif/TC-G8-6.gif) |  |
| TC-FO-2 | หยุด mock-ai-1 รอ 10 วินาที ส่ง 20 → ไม่มี ERROR ครบ 20 · upstream ที่หยุด down (V16) | ✅ ผ่าน | 3.2 | [gif](../evidence/gif/TC-FO-2.gif) |  |

## การจัดสาเหตุของข้อที่ไม่ผ่าน

ไม่มีข้อที่ไม่ผ่านในรอบสุดท้าย (ข้อที่เคยไม่ผ่านระหว่างการพัฒนาชุดทดสอบอยู่ใน "ประวัติการแก้" ด้านล่าง)

## ประวัติการแก้ระหว่างพัฒนาชุดทดสอบ (ก่อนรอบสุดท้าย)

| รอบ | ผล | สาเหตุ | ประเภท | การแก้ |
|---|---|---|---|---|
| 1–2 (รัน 84 TC) | ไม่ผ่าน 6 ข้อ: TC-CONF-1 · TC-G1-1 · TC-G4-1 · TC-G8-1 · TC-G9-5 · TC-FO-1 (ลักษณะ: มีแถวจากข้อก่อนหน้าค้างอยู่ เช่น `result-row` 23 แทน 20, 301 แทน 1) | `test.beforeEach(reset)` ใน `base.js` ถูกผูกกับไฟล์ spec แรกที่โหลดเท่านั้น (Playwright ผูก hook ตามไฟล์ที่เรียก ไม่ใช่ตาม module) ไฟล์ spec อื่นจึงไม่ reset ก่อนแต่ละ TC → ข้อมูลข้อก่อนหน้ารั่วเข้าข้อถัดไป · ข้อที่ผ่านในรอบนี้ผ่านเพราะอ่านแค่แถวแรก | **สคริปต์ผิด** (ไม่ใช่เว็บ) | เปลี่ยนเป็น auto fixture `resetSystem` ใน `base.js` ทำงานก่อนทุก TC ในทุกไฟล์ · ยืนยันด้วยการเรียก `POST /api/test/reset` ด้วยมือและสคริปต์วินิจฉัย: reset เว็บทำงานถูกต้อง (ล้างแถว คืน `seq`=1 และเปิด Dispatcher) |
| 3 | ผ่านครบ 84/84 (ไม่รวม TC-FO-2 ที่รันแยกหลังหยุด mock-ai-1) | — | — | — |
| 4 (`run.sh` ทั้งชุด) | ผ่าน 85/85 แต่มี GIF เพียง 74 ข้อ: 11 TC (AUTH-1 · RBAC-3/4 · UI-1 · API-1/2 · G2-6 · G6-4/5/7 · G8-5) ไม่มีวิดีโอ เพราะใช้ `browser.newContext()` หรือเรียก API ล้วน ไม่ได้ใช้ `page` ที่ Playwright อัด | ข้อมูลไม่ครบตามเกณฑ์ D4a | **สคริปต์ผิด** | ให้ทุก TC ใช้ `page` เดียว (สลับผู้ใช้ด้วย `switchUser`) และเพิ่ม `narrate()` แสดงผลของ TC ที่เป็น API ล้วนบนหน้าเว็บ |
| 5 | ผ่าน 83/85: TC-FO-1 และ TC-FO-2 ไม่ผ่าน (`rs.map is not a function`) | ตอนแก้ข้อ 4 ด้วยสคริปต์แทนข้อความ พิมพ์ `page.$eval` แทน `page.$eval` (`$` ถูกตีความเป็น `## ประวัติการแก้ระหว่างพัฒนาชุดทดสอบ (ก่อนรอบสุดท้าย)

| รอบ | ผล | สาเหตุ | ประเภท | การแก้ |
|---|---|---|---|---|
| 1–2 (รัน 84 TC) | ไม่ผ่าน 6 ข้อ: TC-CONF-1 · TC-G1-1 · TC-G4-1 · TC-G8-1 · TC-G9-5 · TC-FO-1 (ลักษณะ: มีแถวจากข้อก่อนหน้าค้างอยู่ เช่น `result-row` 23 แทน 20, 301 แทน 1) | `test.beforeEach(reset)` ใน `base.js` ถูกผูกกับไฟล์ spec แรกที่โหลดเท่านั้น (Playwright ผูก hook ตามไฟล์ที่เรียก ไม่ใช่ตาม module) ไฟล์ spec อื่นจึงไม่ reset ก่อนแต่ละ TC → ข้อมูลข้อก่อนหน้ารั่วเข้าข้อถัดไป · ข้อที่ผ่านในรอบนี้ผ่านเพราะอ่านแค่แถวแรก | **สคริปต์ผิด** (ไม่ใช่เว็บ) | เปลี่ยนเป็น auto fixture `resetSystem` ใน `base.js` ทำงานก่อนทุก TC ในทุกไฟล์ · ยืนยันด้วยการเรียก `POST /api/test/reset` ด้วยมือและสคริปต์วินิจฉัย: reset เว็บทำงานถูกต้อง (ล้างแถว คืน `seq`=1 และเปิด Dispatcher) |
| 3 | ผ่านครบ 84/84 (ไม่รวม TC-FO-2 ที่รันแยกหลังหยุด mock-ai-1) | — | — | — |
 ในตัวแทนที่) | **สคริปต์ผิด** | แก้เป็น `$eval` |
| 6 (`run.sh` ทั้งชุด รอบสุดท้าย) | ดูตารางด้านบน | — | — | — |

ผลของรอบ 1–2 ที่เห็นในช่วง 78 TC ปนกับการที่ผู้เขียนเผลอเปิดชุดทดสอบซ้อนกัน 2 ชุดชั่วขณะ (ข้อมูลปนกันอีกชั้น) จึงไม่ใช้ผลช่วงนั้นเป็นหลักฐาน · ใช้เฉพาะรอบ 3–4 ที่รันเดี่ยว

## ข้อบกพร่องของเว็บที่พบ

**ไม่พบ** ในโหมด `BUG_MODE=0` (ทุก TC ผ่านเมื่อสคริปต์ถูกต้อง) · ไม่ได้แก้ซอร์สของเว็บแม้แต่บรรทัดเดียว

## สิ่งที่ TC ชุดนี้ไม่ได้พิสูจน์ (ตั้งใจ)

- NFR-14 (`PROCESSING` ค้าง 90 วินาทีถูกคืน `QUEUED`) · timeout 60 วินาทีของ G5 · JSON โมเดลเสียหาย (mock สร้างไม่ได้) · พารามิเตอร์ body ที่ Dispatcher ส่งไป AI · ตารางประวัติการแก้ผล (FR-15 "เก็บประวัติ") · เส้นแบ่งวัน 23:59:59/00:00:00 ICT (ต้องคุมนาฬิกา) — ส่วนที่ทำได้ที่ระดับ unit อยู่ใน `hw/test/rules-explain.test.mjs`
- TC-G9-7 ตรวจ "วัน" ด้วยการเลือกวันอื่นเท่านั้น
- ผลนี้เป็นผลของโหมดจำลอง ไม่ใช่ผลบน GPU จริง

## วิธีรันซ้ำ

```bash
bash hw/test/e2e/run.sh                 # ทั้งชุด · เปิดระบบพอร์ต 3450 · รัน · GIF · TEST-REPORT.md · ปิดระบบ (down -v)
BUG_MODE=1 bash hw/test/e2e/run.sh      # D5 · ผลไปที่ hw/test/evidence/bughunt/
# หรือใช้ compose service e2e ตรง ๆ (เว็บต้องเปิดอยู่แล้ว):
cd hw/app && WEB_PORT=3450 docker compose -p voc40b -f docker-compose.yml -f docker-compose.e2e.yml run --rm e2e bash in-container.sh main
```

## ผลเทียบ Exit Criteria ของ TEST-PLAN §6

| # | เกณฑ์ | ผล |
|---|---|---|
| E1 | P0 ผ่าน 100% | ✅ 64/64 |
| E2 | ผ่านรวม ≥ 95% | ✅ 85/85 = 100% |
| E3 | web defect ระดับสูงที่เปิดอยู่ = 0 | ✅ 0 (ไม่พบ defect ของเว็บ) |
| E4 | ขั้นต่ำของโจทย์ §9 ผ่าน 17/17 | ✅ (TC-R1-1…3 · R2-1,2 · R3-1…6 · R4-1…4 · PRI-1 · MOCK-1) |
| E5 | FR/BR มี TC ≥ 1 | ✅ 100% (ตาราง Traceability ใน TEST-PLAN §4) |
| E6 | ชุด 30 รายการจบ < 60 วินาที | ✅ TC-G1-3 ใช้เวลาตามตารางด้านบน (≈ 4 วินาที รวมขั้นตอน UI) |
| E7 | GIF ครบทุก TC · ≤ 1.5 MB ต่อไฟล์ | ✅ 85/85 ไฟล์ (ดูสรุปด้านบน) |
| E8 | รันซ้ำ 2 รอบผลเหมือนกัน | ⚠️ ผ่านเต็มทั้งชุดแล้ว 2 รอบ (รอบ 3 = 84 TC และรอบ 6 = 85 TC) แต่ไม่ได้รันติดกัน เพราะรอบ 4–5 มีการแก้สคริปต์คั่น · ไม่พบ TC ที่ผลสลับไปมาโดยไม่มีการแก้สคริปต์ |
| E9 | BUG_MODE=1 ไม่ผ่าน ≥ 3 กติกา | ✅ 3 กลุ่ม (R1 · R3 · G5) ดู [BUG-HUNT.md](BUG-HUNT.md) |

## rev.2 หลังผลตรวจแผนโดย Codex CLI (PLAN-REVIEW.md)

รัน `bash hw/test/e2e/run.sh` ครั้งเดียวหลังเพิ่ม/ปรับ spec: **97 TC · ผ่าน 97 · ไม่ผ่าน 0 · ข้าม 0** (main 96 + failover 1) · GIF 97 ไฟล์ · unit `node --test hw/test/rules-explain.test.mjs` 63/63 ผ่าน · ตัวเลข 85 ในตารางด้านบนเป็นของ rev.1 · E8 (รันซ้ำ 2 รอบติด) ของ rev.2 ยังไม่ได้ทำ


## รัน rev.2 ซ้ำ 2026-12-23 (D5 ตรวจซ้ำ)

- รอบแรก `BUG_MODE=0`: 96/97 — **TC-G9-5 ล้ม (flaky)** · rerun 5 ครั้งแยกผ่านเพียง 2/5 → จัดเป็น **script ผิด** (race ในสคริปต์: ลูปแก้ ALERT ทีละรายการเลือก `.first()` โดยไม่รอให้รายการที่เพิ่งแก้ออกจากชุด ALERT → บางครั้งแก้แถวเดิมซ้ำ ได้ OK 5 แทน 6) · แก้ใน `e2e/tests/05-review-report.spec.js` (รอจำนวนแถว ALERT ลดทุกรอบ) · ไม่ได้แก้เว็บ · หลังแก้ rerun 10/10 ผ่าน
- รอบเต็มหลังแก้: **97 TC · ผ่าน 97 · ไม่ผ่าน 0** (main 96 + failover 1 · ตารางด้านบนเป็นผลรอบนี้) · log `evidence/run-rev2-normal.log` (รอบแรกที่มี flaky เก็บเป็น `evidence/run-rev2-normal-run1-flaky.log`, `evidence/TEST-REPORT-run1-flaky.md`) · stderr มี ffmpeg error ชั่วคราว 1 ครั้งสำหรับ GIF ของ TC-UI-1 แต่ GIF ครบ 97 ไฟล์และรายงานสร้างสำเร็จ
