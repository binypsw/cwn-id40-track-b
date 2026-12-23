# D4-3 · พรอมต์

> ไฟล์นี้เป็นสำเนาของ `D3-5` (พรอมต์/คำตอบชุดเดียวกัน ใช้กับหลายขั้น: D3, D2, D4)

- ขั้น (รหัสเกณฑ์): D3, D2, D4
- เวลา (UTC): 2026-12-22T10:11:47.974Z
- เครื่องมือ/โมเดล: Claude Code subagent general-purpose (claude-sonnet-5-5)
- ผู้เขียนพรอมต์: Claude (main session เป็นผู้เขียน)
- แหล่งที่มา: Agent tool_use ln 321 (session ff896715) · agent a9f7d47d
- การปกปิดข้อมูลลับ: ค่า nonce ถูกแทนด้วย `[NONCE-A-REDACTED]` หรือ `[NONCE-B-REDACTED]` · นอกนั้นเป็นข้อความตรงตัว

---

~~~~~~~~text
Context: CWN Final Homework, Track B (VoiceOfCustomer), repo `D:\workspace\videcode_exam\CWN_id40\cwn-id40-track-b\`. Rubric D3: `hw/test/PLAN-REVIEW.md` must name the reviewer account + CLI which is a DIFFERENT vendor from the Test Plan author, and every HIGH-severity finding must have a recorded resolution. The author of `hw/test/TEST-PLAN.md` is Claude (Anthropic, model Sonnet 5.5, Claude Code). The independent reviewer was OpenAI Codex CLI v0.179.0 (`codex exec`, logged in via ChatGPT account, model reported as gpt-6.3-astra, sandbox read-only, docs passed via stdin, no tools used), run on 2026-12-22. Raw review (do not edit): `D:\workspace\videcode_exam\CWN_id40\_workspace\codex_review\review_b.md` (37 findings QA-01..QA-37, 14 high). Raw run log: `run_b.log` in the same folder; input fed: `in_b.txt`.

Your job:
1. Read review_b.md, hw/test/TEST-PLAN.md, hw/docs/REQUIREMENTS.md, USER-STORIES.md, TEST-DATA.md, and (for feasibility only) existing E2E specs under hw/test/e2e and hw/docs/DESIGN.md. Do NOT open hw/docs/BUGS-SECRET.md.
2. Triage EVERY finding honestly: Valid / Partly valid / Invalid, with evidence from the docs. Verify yourself: QA-33 (recount TC inventory: reviewer claims 87 cases vs declared 85 — count unique TC IDs in the plan and the spec files), QA-37 (D-CF-1 numbers), QA-15 (G2 min length), QA-34 rounding. Reviewer can be wrong; reject with reasoning when so.
3. Resolve: for each Valid/Partly-valid finding either (a) fix TEST-PLAN.md / TEST-DATA.md (keep TC IDs, mapping tables, totals and Exit Criteria consistent), and where cheap add/adjust the matching Playwright spec in hw/test/e2e/tests (follow conventions, one test() per TC), or (b) defer/accept with a written reason (needs GPU/manual/out of spec). All 14 HIGH findings must end as Fixed, Rejected-with-evidence, or Deferred-with-justification. If you add TCs to the plan, either implement them or mark clearly "planned, not automated".
4. If you change specs, re-run with the existing runner (`bash hw/test/e2e/run.sh`; compose project `voc40b`, port 3450; first check `docker ps`, and do not touch containers named sg40a*, dash40*, or *-gpu*). If you can't run it, say so and don't claim the new specs pass. Clean up containers you start.
5. Write `hw/test/PLAN-REVIEW.md` (Thai prose OK): header with plan author (Claude Code · Anthropic · Sonnet 5.5) vs reviewer (OpenAI Codex CLI 0.179.0 · ChatGPT account login · model gpt-6.3-astra · read-only, 2026-12-22 UTC), how the review was run, a table of ALL findings (ID, severity, verdict, resolution status, where changed), detailed section per HIGH finding, rejected findings with reasons, summary counts, and a "Limitations" section: agent-team `ledger.jsonl` does not exist for this run (no agent-team skill/multi-account container on this machine) so the ledger cross-reference cannot be provided — do not fabricate ledger entries. Copy the raw review verbatim to `hw/test/evidence/codex-review/review_raw.md` and the run command (no secrets) to `.../RUN.md`.
Constraints: do not commit/push; don't touch hw/app/web, hw/app/mock-ai, hw/app/ai, hw/app/dashboard; no secrets in files. Final report: counts by verdict, files changed, what you ran + real results, what's still open.
~~~~~~~~
