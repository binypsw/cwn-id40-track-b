'use strict';
const { query } = require('./db');
const { computeOkRate, isRed } = require('./rules');

const UNITS = ['U1', 'U2'];

function todayBangkok() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function itemView(r) {
  return {
    id: r.id,
    batch_id: r.batch_id,
    item_no: r.item_no,
    text: r.body,
    length: r.length,
    unit: r.unit,
    urgent: r.urgent,
    state: r.state,
    label: r.label,
    conf_pct: r.conf_pct,
    status: r.status || r.state,
    original_status: r.original_status || '',
    seq: r.seq,
    attempts: r.attempts,
    upstream: r.upstream || '',
    request_id: r.request_id || '',
    created_at: r.created_at,
  };
}

async function listResults(user) {
  const where = user.role === 'staff' ? 'WHERE unit = $1' : '';
  const params = user.role === 'staff' ? [user.unit] : [];
  const r = await query(`SELECT * FROM items ${where} ORDER BY ord DESC LIMIT 1000`, params);
  return r.rows.map(itemView);
}

// รายงานรายวันต่อทีม (G9) · นับเฉพาะรายการที่ได้สถานะสุดท้ายแล้ว · วันตาม Asia/Bangkok ของเวลาที่รับ
async function reportFor(date) {
  const r = await query(
    `SELECT unit, status, count(*)::int AS n FROM items
     WHERE state IN ('DONE','ERROR') AND (created_at AT TIME ZONE 'Asia/Bangkok')::date = $1::date
     GROUP BY unit, status`, [date]);
  return UNITS.map((u) => {
    const c = { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 };
    for (const row of r.rows) {
      if (row.unit !== u) continue;
      const k = String(row.status).toLowerCase();
      if (k in c) c[k] = row.n;
    }
    const total = c.ok + c.warn + c.alert + c.invalid + c.error;
    const ok_rate = computeOkRate(c);
    return { date, unit: u, total, ...c, ok_rate, red: isRed(ok_rate) };
  });
}

function csvOf(rows) {
  const head = 'date,unit,total,ok,warn,alert,invalid,error,ok_rate';
  const lines = rows.map((x) => [x.date, x.unit, x.total, x.ok, x.warn, x.alert, x.invalid, x.error, x.ok_rate].join(','));
  return [head, ...lines].join('\n') + '\n';
}

module.exports = { UNITS, todayBangkok, listResults, reportFor, csvOf, itemView };
