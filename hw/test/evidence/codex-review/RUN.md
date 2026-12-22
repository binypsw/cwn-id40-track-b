# วิธีรันการตรวจแผน (Codex CLI) — บันทึกประกอบ PLAN-REVIEW.md

| รายการ | ค่า |
|---|---|
| วันที่รัน | 2026-12-22 (UTC) |
| ผู้ตรวจ | OpenAI Codex CLI v0.179.0 · `codex exec` (ไม่โต้ตอบ) · login ด้วยบัญชี ChatGPT · โมเดลที่รายงาน `gpt-6.3-astra` · provider `openai` |
| sandbox / approval | `read-only` / `on-request` (ถูกปฏิเสธอัตโนมัติเพราะ `codex exec` ไม่โต้ตอบ) · reasoning effort ที่ล็อกแสดง = none |
| ข้อมูลเข้า | ส่งทาง stdin ไฟล์เดียว `in_b.txt` (~71 KB) รวม 4 เอกสารต่อกัน: `test/TEST-PLAN.md` · `docs/REQUIREMENTS.md` · `docs/USER-STORIES.md` · `docs/TEST-DATA.md` (ตัวคั่น `===== FILE: <path> =====`) |
| เครื่องมือที่ผู้ตรวจใช้ | ไม่มี (prompt สั่ง "Do not use tools" · ผลระบุว่า static review) |
| ไม่ได้ส่งให้ผู้ตรวจ | โค้ดแอป · spec Playwright · BUGS-SECRET.md · ผลการรัน |
| ผลลัพธ์ดิบ | [review_raw.md](review_raw.md) = สำเนาตรงตัวของ `_workspace/codex_review/review_b.md` (ไม่แก้ไข · ตรวจด้วย `cmp` แล้วตรงกัน) |
| บันทึกการรันดิบ | `_workspace/codex_review/run_b.log` (header: เวอร์ชัน · โมเดล · sandbox · session id) |

## Prompt (คัดจาก 3 บรรทัดแรกของ `in_b.txt` ตรงตัว)

> You are an independent QA reviewer from a different AI vendor than the author. Below are 4 documents: TEST-PLAN (under review), REQUIREMENTS, USER-STORIES, TEST-DATA. Do not use tools. Find: requirements/business rules (G1-G12, R1-R4, FR, NFR) with no or weak test coverage; missing or wrong boundary values; test cases whose expected result contradicts the requirements; ambiguous steps; flaky-prone designs. Output Markdown: table of findings (ID, severity high/medium/low, TC or requirement affected, problem, suggested fix), then a short summary. Be concrete and concise.

## คำสั่ง

คำสั่งบรรทัดเต็ม (flag ที่ใช้จริง) **ไม่ได้ถูกบันทึกไว้** ใน `run_b.log` — บันทึกเฉพาะ header ของ Codex ข้างต้น รูปแบบที่สอดคล้องกับ header คือ

```bash
codex exec --sandbox read-only - < in_b.txt > review_b.md     # รูปแบบโดยประมาณ ไม่ใช่ข้อความที่บันทึกไว้
```

ไม่มี secret/token ในคำสั่งหรือไฟล์ในโฟลเดอร์นี้ (ตรวจ `run_b.log` ด้วย grep หา token/key/secret แล้วพบเฉพาะข้อความในเอกสารแผน ไม่ใช่ข้อมูลลับ)

## ข้อจำกัดของการตรวจ

- ผู้ตรวจเห็นเฉพาะเอกสาร ไม่เห็นโค้ด/spec/ผลรัน จึงมีข้อที่ผู้ตรวจเดาผิดเพราะไม่เห็น spec (เช่น QA-33 นับ TC ผิด · QA-13 · QA-27) — ดูคำตัดสินใน [PLAN-REVIEW.md](../../PLAN-REVIEW.md)
- ไม่มี `ledger.jsonl` ของ agent-team สำหรับรอบนี้ (ดู Limitations ใน PLAN-REVIEW.md)
