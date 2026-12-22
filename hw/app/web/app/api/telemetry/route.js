import { guard, json } from '../../../lib/apiauth';
import { query } from '../../../lib/db';
import { upstreamState } from '../../../lib/upstreams';

export const dynamic = 'force-dynamic';

// ไม่ส่งเนื้อหาข้อความลูกค้าออกจาก endpoint นี้
export async function GET(req) {
  const g = guard(req, 'telemetry');
  if (g.res) return g.res;
  const p = await query(`SELECT count(*)::int AS n FROM items WHERE NOT urgent AND state IN ('QUEUED','PROCESSING')`);
  const s = await query(`SELECT state, count(*)::int AS n FROM items GROUP BY state`);
  const d = await query('SELECT paused, next_seq FROM dispatch_state WHERE id=1');
  const u = await query('SELECT addr, count, last_ok, last_fail FROM upstreams ORDER BY addr');
  const now = Date.now();
  const upstreams = u.rows.map((r) => ({
    addr: r.addr,
    count: r.count,
    state: upstreamState(r, u.rows.filter((o) => o.addr !== r.addr), now),
  }));
  const byState = {};
  for (const r of s.rows) byState[r.state] = r.n;
  return json({ pending: p.rows[0].n, by_state: byState, paused: d.rows[0].paused, upstreams });
}
