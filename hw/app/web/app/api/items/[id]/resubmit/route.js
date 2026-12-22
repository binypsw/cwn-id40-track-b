import { guard, json } from '../../../../../lib/apiauth';
import { query } from '../../../../../lib/db';
import { createBatch } from '../../../../../lib/batches';

export const dynamic = 'force-dynamic';

// ส่งข้อความที่เป็น ERROR ใหม่ (FR-23) เป็นรายการใหม่ในชุดใหม่ขนาด 1
export async function POST(req, { params }) {
  const g = guard(req, 'submit');
  if (g.res) return g.res;
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return json({ error: 'not found' }, 404);
  const r = await query('SELECT body, unit, urgent, state FROM items WHERE id=$1', [params.id]);
  const it = r.rows[0];
  if (!it || it.unit !== g.user.unit) return json({ error: 'not found' }, 404);
  if (it.state !== 'ERROR') return json({ error: 'ส่งใหม่ได้เฉพาะรายการ ERROR' }, 400);
  const out = await createBatch(g.user, [it.body], !!it.urgent);
  return json(out.body, out.status, out.headers);
}
