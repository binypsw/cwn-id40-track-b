'use strict';
const { cfg } = require('./config');
const { parseSubmission } = require('./lines');

const CEILING = 200;

function retryAfterFor(p, n) {
  return Math.max(60, Math.ceil((p + n - CEILING) / 8) * 60);
}

// สร้างชุด: ตรวจ G1 G2 G3 แล้ว G6 (advisory lock) แล้ว INSERT ทั้งชุดใน transaction เดียว
// คืน {status, body, headers?}
async function createBatch(user, input, urgent) {
  const parsed = parseSubmission(input, { mockMode: cfg().AI_MODE === 'mock', urgent });
  if (!parsed.ok) return { status: 400, body: { error: parsed.message, code: parsed.code } };
  const n = parsed.lines.length;
  const { tx } = require('./db');
  return tx(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(6)');
    if (!urgent) {
      const p = (await c.query(`SELECT count(*)::int AS p FROM items WHERE NOT urgent AND state IN ('QUEUED','PROCESSING')`)).rows[0].p;
      if (p + n > CEILING) {
        const ra = retryAfterFor(p, n);
        return {
          status: 429,
          body: { error: `คิวเต็ม (ค้าง ${p} + ส่ง ${n} เกิน ${CEILING}) ลองใหม่ใน ${ra} วินาที (G6)`, code: 'G6', retry_after: ra },
          headers: { 'Retry-After': String(ra) },
        };
      }
    }
    const b = (await c.query('INSERT INTO batches (submitted_by, unit, urgent, size) VALUES ($1,$2,$3,$4) RETURNING id', [user.username, user.unit, urgent, n])).rows[0];
    const ids = [];
    for (let i = 0; i < n; i++) {
      const l = parsed.lines[i];
      const r = await c.query(
        'INSERT INTO items (batch_id, item_no, body, length, unit, urgent) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [b.id, i + 1, l.body, l.length, user.unit, urgent]);
      ids.push(r.rows[0].id);
    }
    return { status: 201, body: { batch_id: b.id, size: n, urgent, item_ids: ids } };
  });
}

module.exports = { createBatch, retryAfterFor, CEILING };
