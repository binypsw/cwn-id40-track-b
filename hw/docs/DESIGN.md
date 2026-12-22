# Design · VoiceOfCustomer (แทร็ก B · ข้อ 2)

tag: `hw-40b-0f4bd9` · อ้างอิง [REQUIREMENTS.md](REQUIREMENTS.md)

## 1. การตัดสินใจหลัก

| เรื่อง | การตัดสินใจ | เหตุผล |
|---|---|---|
| เว็บ | Next.js พอร์ต 3430 | สเปกโจทย์ |
| คิว | PostgreSQL ตาราง `items` เป็น Outbox · `FOR UPDATE SKIP LOCKED` | ไม่ต้องมีโบรกเกอร์ |
| Dispatcher | loop ใน process เว็บ + worker pool | ลดชิ้นส่วน · `seq` เรียงได้ |
| ใครคิดสถานะและ `conf_pct` | เว็บ (`lib/rules.js`, `lib/confidence.js`) | ฝั่ง GPU ส่งเฉพาะผลโมเดลและ logprobs |
| โมเดล | `Qwen3-4B-Instruct-2507` + LoRA (`voc`) | แทร็ก B |
| Serving | vLLM 1 replica ต่อ GPU (DP) พอร์ต GPU 0 = 8001 · GPU 1 = 8002 | ตารางแทร็ก B |
| Load balancer | NGINX `least_conn` · `proxy_buffering off` · `proxy_next_upstream error timeout non_idempotent` | สเปกโจทย์ |
| Baseline | โมเดลฐานไม่ใส่ adapter · เปิดพร้อม adapter ในครั้งเดียวด้วย `--lora-modules voc=<path>` เลือกด้วยช่อง `model` | วัดทั้งคู่โดยไม่ปิดเปิด replica |
| `max_tokens` | 16 | โจทย์ |

## 2. สถาปัตยกรรม

```mermaid
flowchart LR
  subgraph OURS["เครื่องเรา (docker compose)"]
    B["เบราว์เซอร์"] -->|HTTP 3430| W["web (Next.js)<br>rules · confidence · auth"]
    W <--> DB[("db PostgreSQL<br>items = Outbox")]
    D["Dispatcher<br>(loop ใน web)"] <--> DB
    NM["nginx (mock mode)"]
    M0["mock-ai-0"]
    M1["mock-ai-1"]
    NM --> M0
    NM --> M1
  end
  subgraph RENT["เครื่องเช่า 1 โหนด × 2 GPU (AI_MODE=gpu)"]
    NG["NGINX :8080<br>ตรวจ API key · least_conn · failover"]
    V0["vLLM GPU 0 :8001<br>base + LoRA voc"]
    V1["vLLM GPU 1 :8002<br>base + LoRA voc"]
    NG --> V0
    NG --> V1
  end
  D -- "mock: http://nginx:8080" --> NM
  D -- "gpu: http://&lt;ip เช่า&gt;:8080 · Bearer AI_API_KEY" --> NG
```

- เครื่องเช่าเรียกกลับเครื่องเราไม่ได้ → Dispatcher เป็นฝ่ายเรียก
- สลับโหมดด้วย `.env`: `AI_MODE` · `AI_BASE_URL` · `AI_API_KEY` · `AI_MODEL` (`voc`)
- ข้อความลูกค้าไม่ออกนอก 2 เครื่องนี้ (NFR-07)

## 3. ER Diagram

```mermaid
erDiagram
  USERS ||--o{ BATCHES : submits
  BATCHES ||--|{ ITEMS : contains
  ITEMS ||--o{ ITEM_ATTEMPTS : "tried as"
  ITEMS ||--o{ OVERRIDES : "edited by"
  USERS ||--o{ OVERRIDES : makes
  USERS {
    text username PK
    text password_hash
    text role "staff|reviewer|admin"
    text unit "U1|U2|null"
  }
  BATCHES {
    uuid id PK
    text submitted_by FK
    text unit
    bool urgent
    int size
    timestamptz created_at
  }
  ITEMS {
    uuid id PK
    uuid batch_id FK
    int item_no "ลำดับบรรทัด เริ่ม 1"
    text body "ข้อความ (trim)"
    int length "L (ไม่รวมส่วนนำใน mock)"
    text unit
    bool urgent
    text state "QUEUED|PROCESSING|DONE|ERROR"
    text label "จากโมเดล"
    int conf_pct "0-100"
    text original_status "OK|WARN|ALERT|INVALID|ERROR"
    text status "หลังแก้ผล"
    int seq "เลขหยิบครั้งแรก"
    int attempts "0-3"
    text upstream
    text request_id
    jsonb raw "text · logprobs · completion_tokens"
    timestamptz created_at
    timestamptz processing_since
    timestamptz finished_at
  }
  ITEM_ATTEMPTS {
    bigint id PK
    uuid item_id FK
    int attempt_no
    int http_status
    text upstream
    text request_id
    int latency_ms
    timestamptz at
  }
  OVERRIDES {
    bigint id PK
    uuid item_id FK
    text old_status
    text new_status
    text reason
    text by_user FK
    timestamptz at
  }
  DISPATCH_STATE {
    int id PK "1 แถว"
    int urgent_streak
    int next_seq
    bool paused
  }
```

## 4. Sequence Diagram

```mermaid
sequenceDiagram
  actor U as staff1 (ทีม Facebook)
  participant W as web
  participant DB as PostgreSQL
  participant D as Dispatcher
  participant N as NGINX (least_conn)
  participant V as vLLM (GPU 0/1)
  U->>W: POST /api/batches {lines, urgent}
  W->>W: แยกบรรทัด · ตรวจ G1 G2 G3
  W->>DB: นับ P (ปกติ QUEUED+PROCESSING) [advisory lock]
  alt ปกติและ P+n > 200
    W-->>U: 429 + Retry-After
  else รับ
    W->>DB: INSERT items (QUEUED)
    W-->>U: 201
  end
  loop ทุกรายการ
    D->>DB: claim ตาม G4 → PROCESSING · seq
    D->>N: POST /v1/chat/completions (Bearer · ≤ 60 s)
    N->>V: least_conn
    V-->>N: {text, logprobs, usage}
    N-->>D: 200 + X-Upstream + X-Request-Id
    alt สำเร็จและ JSON ถูก
      D->>D: label · conf_pct = floor(exp(Σlogprob)×100)
      D->>DB: บันทึกผล · rules.js → status
    else ไม่ใช่ 200 / timeout / JSON เสีย
      D->>DB: attempts+1 · < 3 → QUEUED · = 3 → ERROR (answer = null)
    end
  end
  U->>W: GET /api/results
```

## 5. State Diagram

```mermaid
stateDiagram-v2
  [*] --> QUEUED: ชุดผ่าน G1–G3 G6
  QUEUED --> PROCESSING: Dispatcher หยิบ (G4)
  PROCESSING --> DONE: 200 + JSON แปลงได้ → R1–R4 G7
  PROCESSING --> QUEUED: ล้มเหลว และ attempts < 3
  PROCESSING --> ERROR: ล้มเหลวครั้งที่ 3
  PROCESSING --> QUEUED: ค้างเกิน 90 s
  DONE --> DONE: reviewer แก้ผล (G8)
  ERROR --> [*]: ส่งข้อความนั้นใหม่
  DONE --> [*]
```

## 6. Outbox และ Dispatcher

### 6.1 หยิบตาม G4
เหมือนข้อ 7 ในโครงเดียวกัน: transaction เดียวที่ล็อก `dispatch_state` (`FOR UPDATE`) ตัดสินว่าด่วนหรือปกติ:

```text
IF urgent_waiting AND (urgent_streak < 4 OR NOT normal_waiting) THEN pick oldest urgent; streak += 1
ELSE IF normal_waiting THEN pick oldest normal; streak = 0
pick ด้วย ORDER BY created_at, item_no FOR UPDATE SKIP LOCKED LIMIT 1
UPDATE state='PROCESSING', seq = COALESCE(seq, next_seq++), processing_since = now()
```
`seq` ตั้งครั้งแรกที่หยิบ ลองซ้ำไม่เปลี่ยน · `paused` = ไม่หยิบ

### 6.2 เพดาน G6
transaction เดียวกับ INSERT: `pg_advisory_xact_lock(6)` → นับ P → ถ้า P+n > 200 ปฏิเสธ 429 · `Retry-After = max(60, ceil((P+n−200)/8)*60)` · ชุดด่วนข้าม

### 6.3 ลองซ้ำ G5
ล้มเหลว = HTTP ≠ 200 · เกิน 60 s · JSON/`label` แปลงไม่ได้ · ทุกครั้งที่ส่ง `attempts += 1` + แถว `item_attempts` · attempts < 3 → `QUEUED` · = 3 → `ERROR`

### 6.4 กู้คืน
`PROCESSING` เกิน 90 s → `QUEUED` โดยไม่เพิ่ม attempts

## 7. API Contract: Dispatcher → NGINX → vLLM

**Request**

```http
POST /v1/chat/completions HTTP/1.1
Authorization: Bearer <AI_API_KEY>
Content-Type: application/json

{
  "model": "voc",
  "messages": [
    {"role": "system", "content": "<system prompt จาก results/train/prompt.md>"},
    {"role": "user",   "content": "<ข้อความลูกค้า (ตัดเหลือ 500 ตัวอักษรแรก)>"}
  ],
  "temperature": 0,
  "max_tokens": 16,
  "logprobs": true,
  "top_logprobs": 1
}
```
- `model` = `voc` (โมเดลที่เทรน) หรือชื่อโมเดลฐาน (Baseline) · prompt ชุดเดียวใช้ทั้ง Baseline · trained · Serving benchmark

**Response 200 (OpenAI-compatible)**

```json
{
  "choices": [{
    "message": {"content": "{\"label\": \"neg\"}"},
    "logprobs": {"content": [
      {"token": "{\"", "logprob": -0.0001},
      {"token": "label", "logprob": -0.0},
      {"token": "\":", "logprob": 0.0},
      {"token": " \"", "logprob": 0.0},
      {"token": "neg", "logprob": -0.0726},
      {"token": "\"}", "logprob": -0.0001}
    ]}
  }],
  "usage": {"completion_tokens": 6}
}
```

**การแปลงเป็น `answer`** (`lib/confidence.js`):
1. parse `message.content` เป็น JSON → `label` (lowercase, trim) · ไม่ได้ = ล้มเหลว
2. หา token ที่ประกอบเป็น **ค่าของ `label`** ในสตริง (นับตามตำแหน่งตัวอักษรของค่า) · `conf = exp(Σ logprob ของ token เหล่านั้น)`
3. `conf_pct = floor(conf × 100 + 1e-9)` (จำนวนเต็ม 0–100) → `answer = {"label", "conf_pct"}`
4. label นอก 4 ค่า → เก็บตามจริง (เข้า R4 = INVALID)

ในไฟล์ `predictions.jsonl`: `raw.text` = ข้อความเต็ม · `raw.logprobs` = รายการ `{token, logprob}` ของ token ค่า label · `raw.completion_tokens`

| กรณี | ผล |
|---|---|
| ไม่มี/ผิด key | NGINX 401 → ล้มเหลว นับ attempt |
| upstream ล่ม | NGINX ลอง upstream อื่น (ผู้เรียกไม่เห็น) |
| `poison` | mock 500 ทุกครั้ง |
| ช้าเกิน 60 s | timeout → ล้มเหลว |

**Mock** (`mock-ai-0/1`): อ่านส่วนนำ `[[label:conf]]` จากข้อความ (ไม่มี = `neu`, 90) → ตอบรูปแบบเดียวกัน โดยตั้ง logprob ของ token label = `ln(conf/100)` ให้ web คำนวณกลับได้ตรง (ใช้ epsilon ตามข้อ 3) · หน่วงตาม `MOCK_DELAY_MS`

### NGINX (สรุป)
```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-40b-0f4bd9';
upstream llm { least_conn; server 127.0.0.1:8001 max_fails=1 fail_timeout=30s; server 127.0.0.1:8002 max_fails=1 fail_timeout=30s; }
server { listen 8080; client_max_body_size 32m;
  # ตรวจ Bearer ด้วย map จาก include ที่ไม่ commit (<AI_API_KEY>)
  location /v1/ { proxy_pass http://llm; proxy_buffering off; proxy_http_version 1.1;
    proxy_next_upstream error timeout non_idempotent; proxy_read_timeout 60s;
    add_header X-Request-Id $request_id always; add_header X-Upstream $upstream_addr always; } }
```
โหมด mock: container `nginx` → `mock-ai-0` / `mock-ai-1` รูปแบบล็อกเดียวกัน ที่ `hw/app/logs/nginx_access.log`

## 8. ข้อกำหนดของเว็บเพื่อการตรวจ (จากโจทย์กลาง)

### 8.1 เปิดระบบ
```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```
- `GET http://127.0.0.1:3430/api/health` → 200 `{"status":"ok"}` ใน 600 วินาที
- `.env.example`: `AI_MODE=mock` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-40b-0f4bd9`
- service: `web` `db` `nginx` `mock-ai-0` `mock-ai-1`
- ชุด 30 ข้อความได้สถานะสุดท้ายครบใน 60 วินาที (30 × 0.2 s ÷ worker 4 ≈ 1.5 s)

### 8.2 บัญชี (รหัส `Hw-test-pass` เฉพาะ mock)
`staff1` (U1 · ทีม Facebook) · `staff2` (U2 · ทีม LINE) · `reviewer1` (ทุกทีม) · `admin1`

### 8.3 API ทดสอบ (`X-Test-Key: hw-test-key`)
`POST /api/test/reset` (ล้างทุกอย่าง คงผู้ใช้ · Dispatcher ทำงาน · seq=0) · `POST /api/test/dispatcher` `{"paused": bool}`

### 8.4 หน้าและ `data-testid`
| หน้า | เส้นทาง | `data-testid` |
|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` `login-password` `login-submit` `login-error` |
| ส่งงาน | `/submit` | **`submit-text`** (textarea) · `submit-urgent` · `submit-send` · `submit-error` |
| ผล | `/results` | `result-row` · `override-open` (เฉพาะ reviewer) |
| แก้ผล | dialog | `override-status` `override-reason` `override-submit` `override-error` |
| รายงาน | `/report` | `report-date` · `report-row` · `report-export-csv` |
| สถานะระบบ | `/telemetry` | `telemetry-pending` · `upstream-row` |
| ทุกหน้า | — | `build-stamp` |

| องค์ประกอบ | แอตทริบิวต์ |
|---|---|
| `result-row` | `data-item` (ลำดับบรรทัดในชุด เริ่ม 1) · `data-unit` · `data-urgent` · `data-status` · `data-original-status` · `data-seq` · `data-attempts` · `data-upstream` · `data-request-id` |
| `report-row` | `data-unit` · `data-ok-rate` · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` |
| `upstream-row` | `data-upstream` · `data-state` (`up`/`down`) · `data-count` |

- `/results` หน้าเดียว ≥ 300 แถว ใหม่อยู่บน · `/report` เริ่มวันนี้ Asia/Bangkok · `total` = OK+WARN+ALERT+INVALID+ERROR
- ปฏิเสธ → ข้อความใน `submit-error`/`override-error` ไม่บันทึกอะไร · G6 → 429 + `Retry-After`
- ไม่มีสิทธิ์ → `/login` หรือ 403
- `/telemetry` ไม่แสดงเนื้อหาข้อความ

### 8.5 การตีความที่เลือก (ความเสี่ยง)
| เรื่อง | ที่เลือก | ความเสี่ยง |
|---|---|---|
| บรรทัดว่างท้ายสุดของ textarea | ตัด `\n` ท้ายสุด 1 ตัวได้ · บรรทัดว่างอื่นทั้งหมดปฏิเสธ | ชุดทดสอบอาจถือบรรทัดว่างท้ายเป็นผิด |
| ส่วนนำ `[[…]]` | ไม่นับใน L และใน 500 เฉพาะ `AI_MODE=mock` | โหมด GPU ไม่มีส่วนนำ |
| ข้อความ 1–2 ตัวอักษร | รับเข้าคิว (G2 ผ่าน) แล้วได้ `INVALID` จาก R4 | — |

## 9. ฝั่ง GPU (AI_MODE=gpu)

- เทรน: QLoRA/LoRA บน `Qwen3-4B-Instruct-2507` ด้วย 8,000 ข้อความ · val 800 · แถวเลือกด้วย `sorted(random.Random(SEED).sample(range(N), k))` · ตัดข้อความเกิน 500 ตัวอักษร · ≤ 60 นาที · เลือก checkpoint จาก val เท่านั้น
- ผลลัพธ์ของโมเดลต้องเป็น JSON 1 ก้อน `{"label": "<pos|neu|neg|q>"}` (prompt เดียวกันทุกที่ → `results/train/prompt.md`)
- Serving: vLLM 1 replica ต่อ GPU (`CUDA_VISIBLE_DEVICES=0` พอร์ต 8001 · `=1` พอร์ต 8002) `--enable-lora --lora-modules voc=<adapter>` · `--max-num-seqs 256` `--gpu-memory-utilization 0.90`
- วัด 3 แบบ: `c1` (GPU 0 · `--max-num-seqs 1`) · `c2` (GPU 0 · continuous batching) · `c3` (2 GPU หลัง NGINX) · loadgen ยิง `http://127.0.0.1:8080` แบบ stream · `stream_options.include_usage`

## 10. ความเสี่ยงของการออกแบบ

| ความเสี่ยง | การลด |
|---|---|
| โมเดลตอบ JSON เสียหาย (4B + max_tokens 16) | system prompt เข้ม + เทรนด้วยรูปแบบเดียวกัน · นับเป็นล้มเหลวตาม G5 · ตรวจอัตรา parse ได้ใน M3 |
| `conf_pct` ผิดเพราะ token ไม่ตรงค่า label | ทดสอบหน่วยของ `confidence.js` ด้วย logprobs ตัวอย่าง |
| คลาส `q` น้อยมาก | สุ่มถ่วงคลาสตอนเทรน (ไม่ใช้ test) และรายงาน F1 รายคลาสใน COMPARE.md |
| race ของ G6 / ลำดับ seq | advisory lock + transaction เดียวที่ serialize ด้วย `FOR UPDATE` |

## 11. Implementation notes (ข้อตัดสินใจตอน build · เลือกการตีความที่ระมัดระวังที่สุด)

| เรื่อง | ที่ทำจริง | เหตุผล |
|---|---|---|
| Dispatcher | `web/server.js` (custom server) เปิด Next + worker pool 4 ตัวใน process เดียว · สถานะทั้งหมด (paused · streak · next_seq) อยู่ใน PostgreSQL | route handler ถูก bundle แยกจาก server จึงแชร์ตัวแปรในหน่วยความจำไม่ได้ |
| `attempts` | เพิ่มตอนจบการส่งแต่ละครั้ง (พร้อมแถว `item_attempts`) ไม่เพิ่มตอนหยิบ · sweeper 90 s ไม่แตะ `attempts` | ตรง "โดยไม่เพิ่ม attempts" |
| ตัวนับ G4 | `urgent_streak` นับเฉพาะการหยิบครั้งแรก (ตั้ง `seq` ใหม่) · การลองซ้ำไม่เปลี่ยนตัวนับ | ให้ลำดับ `data-seq` ที่ผู้ตรวจเห็นสอดคล้องกับกติกา 4:1 พอดี |
| `fail2` | web ส่ง header `X-Attempt` (เลขครั้งที่ส่ง) ให้ NGINX → mock ตอบ 500 เมื่อ `X-Attempt` ≤ 2 · ถ้าไม่มี header ใช้ตัวนับในหน่วยความจำของ replica นั้น | NGINX กระจายการลองซ้ำไปคนละ replica ได้ ตัวนับแยก replica จึงไม่ได้ "2 ครั้งแรกของข้อความนั้น" · vLLM จริงไม่สนใจ header นี้ |
| `X-Upstream` | `$upstream_addr` (IP:พอร์ตของ container) · เมื่อ NGINX ลองตัวอื่นจะเป็นรายการคั่นจุลภาค: ตัวสุดท้ายคือที่ตอบ ตัวก่อนหน้านับว่าล้มเหลว (ใช้ตัดสิน `data-state`) · ตาราง `upstreams` เก็บชื่อที่เคยเห็น (reset ล้างเฉพาะ count/เวลา) | ผู้เรียกไม่รู้ที่อยู่ upstream ล่วงหน้า |
| `data-state` | `down` เมื่อคำขอล่าสุดที่ส่งไปที่นั่นล้มเหลว (รวมที่ NGINX ข้ามไปตัวอื่น) หรือไม่มีคำตอบใน 30 s ขณะที่อีกตัวมี · แถวของ upstream ที่ไม่เคยตอบหลังเริ่มระบบจะยังไม่ปรากฏจนกว่าจะเห็นครั้งแรก | ตามนิยามในโจทย์กลาง |
| NGINX mock | `proxy_connect_timeout 2s` (container ที่หยุดไม่ตอบ ARP จะไม่ค้าง 60 s) · ใช้ `envsubst` ของ image แทนค่า `AI_API_KEY` เข้าแม่แบบ ล็อกที่ `hw/app/logs/nginx_access.log` | ไม่ฝังคีย์ในไฟล์ที่ commit |
| ลำดับ `/results` | `ORDER BY ord DESC` (รายการที่รับทีหลังอยู่บน แม้ในชุดเดียวกัน = `data-item` มากอยู่บน) ไม่เกิน 1,000 แถว | "ใหม่อยู่บน" ต่อรายการ |
| `/report` | วันตามเวลา **รับ** (`created_at`) ใน Asia/Bangkok · นับเฉพาะรายการที่จบแล้ว (`DONE`/`ERROR`) · แสดงครบ U1 และ U2 เสมอ (total 0 → `NA`) · แดงตัดสินจากค่า `ok_rate` ที่ปัดแล้ว (59.95 → `60.0` → ไม่แดง) | ให้ `data-ok-rate` กับ `data-alert` สอดคล้องกันบนหน้า |
| แก้ผล (G8) | แก้ได้เฉพาะรายการ `DONE` · สถานะใหม่เลือกจาก OK WARN ALERT INVALID · เหตุผลนับ code point หลัง trim · `original_status` ไม่เปลี่ยนเมื่อแก้ซ้ำ | `ERROR` ไม่มีผลโมเดลให้แก้ |
| `POST /api/batches` | รับ JSON `{"text": "...", "urgent": bool}` หรือ `{"lines":[...]}` หรือ `text/plain` · `multipart/form-data` → 415 · ข้อผิดพลาด 400 `{error, code}` (G1/G2/G3) · G6 → 429 + `Retry-After` | ช่องทางสำรองสำหรับชุดทดสอบที่เรียก API ตรง |
| ส่งใหม่ (FR-23) | ปุ่ม `resubmit` ในแถว `ERROR` และ `POST /api/items/:id/resubmit` สร้างชุดใหม่ขนาด 1 (ผ่าน G6 ตามปกติ) · การส่งข้อความเดิมซ้ำทาง `/submit` ก็ได้ผลเท่ากัน | — |
| `test/reset` | ลบด้วย `DELETE FROM batches` (cascade) หลังล็อก `dispatch_state` ก่อน (ลำดับเดียวกับ Dispatcher) | `TRUNCATE` ชน deadlock กับ worker ที่กำลังหยิบ (พบจริงตอนรัน smoke) |
| system prompt | ไฟล์ `results/train/prompt.md` mount เข้า container ที่ `/prompt/prompt.md` (อ่านบล็อกโค้ดแรกใต้ `## System prompt`) · ฝั่ง Python ใช้ตัวอ่านชุดเดียวกัน (`ai/common.py`) | prompt เดียวกันทุกที่ |
| `build-stamp` | `STUDENT_TAG · AI_MODE · commit สั้น (build arg GIT_COMMIT, ไม่ระบุ = unknown) · เวลา UTC` (+ `INSTANCE_ID` ถ้ามี) | — |
| `BUG_MODE` | อ่านที่ `lib/config.js` จุดเดียว: B1/B2 เข้า `rules.computeStatus(..., {bugMode})` · B3 เปลี่ยน `MAX_ATTEMPTS` ใน `dispatcher.js` · ค่าเริ่มต้น 0 ไม่มีผล | ตาม BUGS-SECRET.md |
| ข้อความ 1-2 ตัวอักษร / ส่วนนำ | ตาม §8.5 (รับแล้ว INVALID · ส่วนนำไม่นับเฉพาะ `AI_MODE=mock`) · ส่วนนำที่ไม่ตรงรูปแบบ `[[label:ตัวเลข 1-3 หลัก]]` ถือเป็นข้อความธรรมดา (`neu` 90) · conf เกิน 100 ถูก mock ปรับเป็น 100 | — |
