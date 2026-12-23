# D2-2 · พรอมต์

> ไฟล์นี้เป็นสำเนาของ `D1-2` (พรอมต์/คำตอบชุดเดียวกัน ใช้กับหลายขั้น: D1, D2, D4, D5)

- ขั้น (รหัสเกณฑ์): D1, D2, D4, D5
- เวลา (UTC): 2026-12-22T08:33:59.256Z
- เครื่องมือ/โมเดล: Claude Code subagent general-purpose (claude-sonnet-5-5)
- ผู้เขียนพรอมต์: Claude (main session เป็นผู้เขียน)
- แหล่งที่มา: Agent tool_use ln 829 (session 787b703f) · agent ab9d4164
- การปกปิดข้อมูลลับ: ค่า nonce ถูกแทนด้วย `[NONCE-A-REDACTED]` หรือ `[NONCE-B-REDACTED]` · นอกนั้นเป็นข้อความตรงตัว

---

~~~~~~~~text
Task: Verification phase (D1, D2, D4, D5) for CWN Final Homework **Track B problem 2 VoiceOfCustomer** in `D:\workspace\videcode_exam\CWN_id40\cwn-id40-track-b\` (git repo; do NOT commit/push; write only inside this repo's `hw/test/`, `hw/evidence/gif/`, plus a new `hw/app/docker-compose.e2e.yml` and `hw/test/e2e/Dockerfile`; a sibling agent works on `..\cwn-id40-track-a` — never write there). The web app (Next.js + Postgres + mock-ai + nginx) already exists and passes unit/smoke tests. Read: `hw/docs/REQUIREMENTS.md`, `hw/docs/DESIGN.md` (esp. §8 testids, §8.5 interpretations, §11 implementation notes), `hw/docs/TEST-DATA.md`, `hw/test/smoke.mjs` (existing API-level checks), `_kit/README_central.md` sections "ข้อกำหนดของเว็บเพื่อการตรวจ" (V1–V17) and "งานที่ต้องทำ ระยะ D", `_kit/02_voice_of_customer.md` §9 (minimum test cases).

**IMPORTANT: do NOT open `hw/docs/BUGS-SECRET.md` and do NOT read the BUG_MODE branches in the source until you have finished the D5 bug hunt run and written `hw/test/BUG-HUNT.md` (the exercise is to find the seeded bugs blind). After that you may open it to score yourself.**

## Environment
Playwright must run in Docker (the host Playwright MCP is unavailable). Build an image from `mcr.microsoft.com/playwright:v1.49.1-jammy` (or the newest tag that pulls) + `apt-get install -y ffmpeg` with `@playwright/test` installed. Tests reach the stack at `http://host.docker.internal:3450` (Docker Desktop on Windows). Bring the app up with `cd hw/app && cp .env.example .env && WEB_PORT=3450 docker compose -p voc40b up -d --build`; for D5 restart with `BUG_MODE=1`. Always `docker compose -p voc40b down -v` at the end and delete the copied `.env`. Use port 3450 only. Docker Desktop may need starting; a transient `tls: bad record MAC` on build is fixed by retrying.

## Deliverables
1. D1: `hw/test/CHARTERS.md` (≥4 charters: Auth/RBAC, boundaries R1–R4/G7 + text length/blank-line rules, queue/priority/retry G1–G6, override/report/failover/privacy of /telemetry) and `hw/test/EXPLORATION.md` — only notes about exploration you actually performed (run an exploratory Playwright script in the container, record real observations). Do not invent findings.
2. D2: `hw/test/TEST-PLAN.md`: ≥30 test cases `TC-…` covering every FR and BR in REQUIREMENTS.md and ALL minimum cases of problem file §9 (TC-R1-1..3, TC-R2-1..2, TC-R3-1..6, TC-R4-1..3, TC-R4-4, TC-PRI-1, TC-MOCK-1) plus central-rule cases (G1–G12, V1–V16 coverage), FR/BR → TC mapping table, numeric Exit Criteria.
3. D4: Playwright specs in `hw/test/e2e/` — one test per TC, use data-testid, reset via `POST /api/test/reset` (X-Test-Key) before each, dispatcher pause API for G4/G6. Record video per TC; script converts to `hw/evidence/gif/TC-<id>.gif` (ffmpeg palettegen, ≤ ~10 fps, width ≤ 800, small files). Run all; write `hw/test/TEST-REPORT.md` with pass/fail per TC; classify every failure as web defect / plan defect / script defect (fix plan and script defects; report web defects, fix only if trivial and clearly wrong versus REQUIREMENTS and state exactly what you changed). Provide a one-command runner (`hw/test/e2e/run.sh` or compose service `e2e`).
4. D5: restart with `BUG_MODE=1`, run the same suite WITHOUT looking at BUGS-SECRET.md, write `hw/test/BUG-HUNT.md` (failed TCs, inferred bug each, evidence under `hw/test/evidence/bughunt/`), then open BUGS-SECRET.md and append a truthful section: how many of the 3 seeded bugs you detected.
5. Do not fabricate PLAN-REVIEW.md (D3 needs a different vendor's CLI) — omit and say so.

## Final report (concise, honest)
files created, TC count, pass/fail numbers, GIF count and total size, bug-hunt score, defects found, anything not done. Leave no containers running.
~~~~~~~~
