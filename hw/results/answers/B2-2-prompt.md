# B2-2 · พรอมต์

> ไฟล์นี้เป็นสำเนาของ `B1-2` (พรอมต์/คำตอบชุดเดียวกัน ใช้กับหลายขั้น: B1, B2)

- ขั้น (รหัสเกณฑ์): B1, B2
- เวลา (UTC): 2026-12-22T07:33:45.642Z
- เครื่องมือ/โมเดล: Claude Code subagent general-purpose (claude-sonnet-5-5)
- ผู้เขียนพรอมต์: Claude (main session เป็นผู้เขียน)
- แหล่งที่มา: Agent tool_use ln 641 (session 787b703f) · agent ae3eb31f
- การปกปิดข้อมูลลับ: ค่า nonce ถูกแทนด้วย `[NONCE-A-REDACTED]` หรือ `[NONCE-B-REDACTED]` · นอกนั้นเป็นข้อความตรงตัว

---

~~~~~~~~text
You are building the web app and plan for CWN Final Homework **Track B, problem 2 VoiceOfCustomer** in `D:\workspace\videcode_exam\CWN_id40\cwn-id40-track-b\` (git repo, do NOT commit/push, do NOT touch any other directory except reading `D:\workspace\videcode_exam\CWN_id40\_kit\`). A sibling agent is building Track A in `..\cwn-id40-track-a` at the same time: never write there.

## Read first (source of truth)
- `hw/docs/REQUIREMENTS.md`, `hw/docs/DESIGN.md` (architecture, ER, API contract to vLLM with logprobs, conf_pct formula, Outbox/Dispatcher algorithm, NGINX, data-testid spec, §8.5 interpretation choices), `hw/docs/TEST-DATA.md`, `hw/docs/BUGS-SECRET.md` — all already written in the repo; implement exactly these.
- `_kit/README_central.md` sections "ข้อกำหนดของเว็บเพื่อการตรวจ", "รูปแบบล็อก NGINX", "กติกากลาง", "รูปแบบของไฟล์ผล", "การวัด Serving"; `_kit/02_voice_of_customer.md`.
- Do NOT read or copy from `CWN_AI_By_Problem` (another student's work; cross-student similarity is checked). Write your own implementation.

## Deliverables (all under `hw/`)
1. `app/docker-compose.yml` with services exactly `web`, `db`, `nginx`, `mock-ai-0`, `mock-ai-1`; web host port `${WEB_PORT:-3430}`→3430; nginx log mounted to `hw/app/logs/nginx_access.log` with log_format `hw` tag `hw-40b-0f4bd9`; `least_conn`, `proxy_buffering off`, `proxy_next_upstream error timeout non_idempotent`; NGINX checks `Authorization: Bearer` (key from env via template, not hardcoded in committed conf); adds `X-Request-Id`, `X-Upstream`.
2. `app/.env.example` (AI_MODE=mock, AI_BASE_URL=http://nginx:8080, AI_API_KEY=mock-dev-key, AI_MODEL=voc, ENABLE_TEST_API=1, TEST_KEY=hw-test-key, BUG_MODE=0, MOCK_DELAY_MS=200, STUDENT_TAG=hw-40b-0f4bd9, DATABASE_URL…). Root `.gitignore` excluding `.env`, node_modules, .next, hidden_eval/, weights/adapter archives, logs (create/merge).
3. `app/web/` Next.js on 3430: /login /submit (textarea `submit-text`, no file upload) /results /report /telemetry; all APIs; 4 accounts (`Hw-test-pass`, hashed), cookie session, RBAC; `lib/rules.js` (R1–R4+G7 pure functions per REQUIREMENTS §2.2, computeOkRate int math half-up, isRed <60.0); `lib/confidence.js` (parse `{"label":...}`, pick the logprob tokens that make up the label value by character position, `conf_pct=floor(exp(sum)*100+1e-9)`); line splitting per DESIGN §8.5 (one trailing "\n" allowed, other blank lines reject; mock prefix `[[label:conf]] ` not counted in L nor 500 cap, mock mode only); Dispatcher worker pool per DESIGN §6 (G3–G6, 4:1, seq, retries ≤3, 60 s timeout, G6 advisory lock + Retry-After, 90 s sweeper, JSON/label parse failure counts as failure → ERROR answer null); call `/v1/chat/completions` with model from AI_MODEL, temperature 0, max_tokens 16, logprobs true, top_logprobs 1, system prompt loaded from `hw/results/train/prompt.md` (create a first draft of that file: Thai-aware instruction to answer exactly `{"label":"pos|neu|neg|q"}`); test API; /api/health; build-stamp; every data-testid/data-* per DESIGN §8.4; /telemetry must not show customer text; BUG_MODE hooks per BUGS-SECRET.md (B1 R1, B2 R3, B3 G5 attempts) off by default behind one flag.
4. `app/mock-ai/` implementing the vLLM-style response in DESIGN §7: read `[[label:conf]]` prefix from the user message (none → neu 90), return JSON content `{"label": "<label>"}` and logprobs so that exp(sum of label-token logprobs)=conf/100 (use ln(conf/100); conf 0 → very negative number), usage.completion_tokens, `poison` → 500 always, `fail2` → 500 first two times for that text (stable key), delay MOCK_DELAY_MS. Support `stream:true` minimally (SSE chunks + [DONE]) because loadgen will use it.
5. `app/nginx/` config/template.
6. `test/rules-explain.test.mjs` (node --test) covering every row in TEST-DATA.md §1, §8 (unit-level G9/G10), and §11 confidence cases; plus `test/smoke.mjs` (plain Node fetch, no Playwright) against the running stack: login 4 accounts, 30-line batch completes <60 s, G1/G2/G3 rejects incl. 500/501 chars and blank line, G6 429+Retry-After via paused dispatcher, G4 seq check (10 normal + 5+5 urgent), fail2/poison attempts=3, override G8 9/10/11, report values & CSV header, RBAC denials, both upstream-row counts >0.
7. `plan/blocks.json` (10–14 blocks; id,title,size,depends_on,skill,output,done; ≥4 skills; ≥1 `review`; acyclic) and `plan/PLAN.md` (riskiest block + reason, What-if "one account quota exhausted"). Be honest: set done=true only for blocks this build actually executed; do not fabricate `agent-team/` logs.
8. GPU-side draft scripts in `app/ai/` (cannot be run here): `train/train_qwen.py` (Qwen/Qwen3-4B-Instruct-2507 + LoRA/QLoRA via transformers+peft, SEED=int(sha256("[NONCE-B-REDACTED]")[:8],16), data selection exactly `sorted(random.Random(SEED).sample(range(21628),8000))` / `range(2404),800` from `pythainlp/wisesight_sentiment` (labels 0 pos 1 neu 2 neg 3 q), truncate to 500 chars, never touch the test split, ≤60 min wall-clock guard, write split.json ({id,sha256 of utf-8 text}), train-config.json, train-log.csv (`tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb`), val-log.csv, model-card.json, pack adapter.tar.gz), `serve/launch_vllm_2gpu.sh` (vLLM per GPU ports 8001/8002 with `--enable-lora --lora-modules voc=…`), `serve/nginx.conf` template per README_central, `eval/run_eval.py` (hidden_eval txt files via http://127.0.0.1:8080 in ORDER, 4 concurrent, baseline model = base model name, trained = `voc`, schema with raw.text/raw.logprobs/completion_tokens, conf_pct computed by the same logic, null answer on failure counted as wrong), `loadgen/run_loadgen.py` (closed-loop stream, levels 1,2,4,8,16,32,64,128,256,512, 10 s warm-up + 60 s measure, stop after 2 consecutive SLO fails, ttft_ms/speed_tps/completion_tokens/stream_broken, loadgen_raw.jsonl, summary.json nearest-rank percentiles, failover mode). Also a `eval/metrics.py` computing macro_f1/recall_neg/accuracy_pct exactly per `_kit/02_voice_of_customer.md` §6 with a unit test reproducing the 8-sample hand example (macro_f1 0.683, recall_neg 0.667, accuracy 62.5). `python -m py_compile` everything and run the metrics test; mark scripts clearly as unrun drafts.

## Verification you MUST do (report real output)
- `cd hw/app && cp .env.example .env && WEB_PORT=3450 docker compose -p voc40b up -d --build`; wait for `http://127.0.0.1:3450/api/health`; run `node --test hw/test/rules-explain.test.mjs` and `node hw/test/smoke.mjs` (base URL via env, default 3450 for your run); fix failures; then `docker compose -p voc40b down -v` to free everything. Use port 3450 only (sibling uses 3440). Leave no containers running.
- No real keys in files; `.env` gitignored.

## Rules
- Thai for docs; code identifiers in English; no emojis in code.
- If DESIGN.md is ambiguous/impossible, choose the most conservative reading and note it in `hw/docs/DESIGN.md` under a short "Implementation notes" section.
- Final report (concise): files created, what you ran and its actual results (pass/fail counts), anything not working, deviations from docs.
~~~~~~~~
