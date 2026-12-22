'use strict';
// Dispatcher: worker pool หยิบจากตาราง items (Outbox) ตาม G4 แล้วเรียก AI_BASE_URL
const { cfg, MAX_ATTEMPTS_NORMAL } = require('./config');
const { query, tx } = require('./db');
const { computeStatus } = require('./rules');
const { parseCompletion } = require('./confidence');
const { systemPrompt } = require('./prompt');
const { parseUpstreamHeader } = require('./upstreams');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function maxAttempts() {
  // B3 (BUG_MODE): อนุญาตครั้งที่ 4
  return cfg().BUG_MODE ? MAX_ATTEMPTS_NORMAL + 1 : MAX_ATTEMPTS_NORMAL;
}

// หยิบ 1 รายการใน transaction เดียวที่ล็อก dispatch_state (G4) · คืน item หรือ null
async function claim() {
  return tx(async (c) => {
    const st = (await c.query('SELECT urgent_streak, next_seq, paused FROM dispatch_state WHERE id=1 FOR UPDATE')).rows[0];
    if (!st || st.paused) return null;
    const w = (await c.query(
      `SELECT EXISTS (SELECT 1 FROM items WHERE state='QUEUED' AND urgent) AS u,
              EXISTS (SELECT 1 FROM items WHERE state='QUEUED' AND NOT urgent) AS n`)).rows[0];
    let wantUrgent;
    if (w.u && (st.urgent_streak < 4 || !w.n)) wantUrgent = true;
    else if (w.n) wantUrgent = false;
    else return null;
    const pick = (await c.query(
      `SELECT id, seq FROM items WHERE state='QUEUED' AND urgent=$1 ORDER BY ord FOR UPDATE SKIP LOCKED LIMIT 1`, [wantUrgent])).rows[0];
    if (!pick) return null;
    const first = pick.seq === null;
    const upd = (await c.query(
      `UPDATE items SET state='PROCESSING', processing_since=now(), seq = COALESCE(seq, $2)
       WHERE id=$1 RETURNING id, body, attempts, urgent, unit, length, seq`, [pick.id, st.next_seq])).rows[0];
    if (first) {
      // streak นับเฉพาะการหยิบครั้งแรก (seq ใหม่) เพื่อให้ตรงกับที่ตรวจจาก data-seq
      await c.query('UPDATE dispatch_state SET next_seq = next_seq + 1, urgent_streak = $1 WHERE id=1',
        [wantUrgent ? st.urgent_streak + 1 : 0]);
    }
    return upd;
  });
}

async function callModel(item) {
  const c = cfg();
  const text = c.AI_MODE === 'mock' ? item.body : [...item.body].slice(0, 500).join('');
  const body = {
    model: c.AI_MODEL,
    messages: [
      { role: 'system', content: systemPrompt() },
      { role: 'user', content: text },
    ],
    temperature: 0,
    max_tokens: 16,
    logprobs: true,
    top_logprobs: 1,
  };
  const headers = { 'Content-Type': 'application/json', 'X-Attempt': String(item.attempts + 1) };
  if (c.AI_API_KEY) headers.Authorization = `Bearer ${c.AI_API_KEY}`;
  const t0 = Date.now();
  let res;
  try {
    res = await fetch(`${c.AI_BASE_URL}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(c.AI_TIMEOUT_MS),
    });
  } catch (e) {
    return { http: 0, error: e && e.name === 'TimeoutError' ? 'timeout' : 'connect_error', latency: Date.now() - t0 };
  }
  const up = parseUpstreamHeader(res.headers.get('x-upstream'));
  const out = { http: res.status, upstream: up.final, failedUpstreams: up.failed, requestId: res.headers.get('x-request-id'), latency: 0 };
  let json = null;
  try {
    const txt = await res.text();
    if (res.status === 200) json = JSON.parse(txt);
  } catch (e) {
    out.error = e && e.name === 'TimeoutError' ? 'timeout' : 'bad_body';
  }
  out.latency = Date.now() - t0;
  if (res.status === 200 && json) {
    const p = parseCompletion(json);
    if (p.ok) out.parsed = p;
    else out.error = p.error;
  } else if (res.status !== 200) {
    out.error = `http_${res.status}`;
  }
  return out;
}

async function recordUpstreams(r) {
  try {
    for (const f of r.failedUpstreams || []) {
      await query(`INSERT INTO upstreams (addr, last_fail) VALUES ($1, now()) ON CONFLICT (addr) DO UPDATE SET last_fail = now()`, [f]);
    }
    if (r.upstream) {
      if (r.http === 200) {
        await query(`INSERT INTO upstreams (addr, count, last_ok) VALUES ($1, 1, now()) ON CONFLICT (addr) DO UPDATE SET count = upstreams.count + 1, last_ok = now()`, [r.upstream]);
      } else {
        await query(`INSERT INTO upstreams (addr, last_fail) VALUES ($1, now()) ON CONFLICT (addr) DO UPDATE SET last_fail = now()`, [r.upstream]);
      }
    }
  } catch (e) { /* ไม่ให้กระทบงานหลัก */ }
}

async function finish(item, r) {
  const attemptNo = item.attempts + 1;
  await recordUpstreams(r);
  try {
    await query(
      `INSERT INTO item_attempts (item_id, attempt_no, http_status, upstream, request_id, latency_ms) VALUES ($1,$2,$3,$4,$5,$6)`,
      [item.id, attemptNo, r.http, r.upstream || null, r.requestId || null, r.latency]);
  } catch (e) { return; } // รายการถูกล้างโดย reset
  if (r.parsed) {
    const status = computeStatus({ label: r.parsed.label, confPct: r.parsed.confPct, length: item.length }, { bugMode: cfg().BUG_MODE });
    await query(
      `UPDATE items SET state='DONE', label=$2, conf_pct=$3, original_status=$4, status=$4, attempts=attempts+1,
         upstream=$5, request_id=$6, raw=$7, finished_at=now(), processing_since=NULL
       WHERE id=$1 AND state='PROCESSING'`,
      [item.id, r.parsed.label, r.parsed.confPct, status, r.upstream || null, r.requestId || null, JSON.stringify(r.parsed.raw)]);
    return;
  }
  const final = attemptNo >= maxAttempts();
  if (final) {
    await query(
      `UPDATE items SET state='ERROR', label=NULL, conf_pct=NULL, original_status='ERROR', status='ERROR', attempts=attempts+1,
         upstream=$2, request_id=$3, raw=$4, finished_at=now(), processing_since=NULL
       WHERE id=$1 AND state='PROCESSING'`,
      [item.id, r.upstream || null, r.requestId || null, JSON.stringify({ error: r.error || 'failed', http: r.http })]);
  } else {
    await query(
      `UPDATE items SET state='QUEUED', attempts=attempts+1, upstream=$2, request_id=$3, processing_since=NULL
       WHERE id=$1 AND state='PROCESSING'`,
      [item.id, r.upstream || null, r.requestId || null]);
  }
}

async function workerLoop(idx, ctl) {
  while (ctl.running) {
    try {
      const item = await claim();
      if (!item) { await sleep(120); continue; }
      let r;
      try { r = await callModel(item); } catch (e) { r = { http: 0, error: 'exception', latency: 0 }; }
      await finish(item, r);
    } catch (e) {
      console.error(`[dispatcher ${idx}]`, e && e.message);
      await sleep(500);
    }
  }
}

async function sweep() {
  const s = cfg().STUCK_SECONDS;
  await query(
    `UPDATE items SET state='QUEUED', processing_since=NULL
     WHERE state='PROCESSING' AND processing_since < now() - make_interval(secs => $1)`, [s]);
}

function startDispatcher() {
  const ctl = { running: true };
  const n = cfg().DISPATCH_CONCURRENCY;
  for (let i = 0; i < n; i++) workerLoop(i, ctl);
  sweep().catch(() => {});
  ctl.timer = setInterval(() => sweep().catch(() => {}), 10000);
  return ctl;
}

module.exports = { startDispatcher, claim, sweep };
