import { guard, json } from '../../../../../lib/apiauth';
import { tx } from '../../../../../lib/db';
import { STATUSES, validOverrideReason } from '../../../../../lib/rules';

export const dynamic = 'force-dynamic';

export async function POST(req, { params }) {
  const g = guard(req, 'override');
  if (g.res) return g.res;
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return json({ error: 'not found' }, 404);
  let b = {};
  try { b = await req.json(); } catch (e) { return json({ error: 'JSON ไม่ถูกต้อง' }, 400); }
  if (!STATUSES.includes(b.status)) return json({ error: 'สถานะใหม่ไม่ถูกต้อง' }, 400);
  if (!validOverrideReason(b.reason)) return json({ error: 'เหตุผลต้องยาวอย่างน้อย 10 ตัวอักษร (G8)', code: 'G8' }, 400);
  const reason = b.reason.trim();
  const out = await tx(async (c) => {
    const r = await c.query('SELECT id, state, status, original_status FROM items WHERE id=$1 FOR UPDATE', [params.id]);
    const it = r.rows[0];
    if (!it) return { status: 404, body: { error: 'not found' } };
    if (it.state !== 'DONE') return { status: 400, body: { error: 'แก้ผลได้เฉพาะรายการที่ประมวลผลเสร็จ' } };
    await c.query('UPDATE items SET status=$2 WHERE id=$1', [it.id, b.status]);
    await c.query('INSERT INTO overrides (item_id, old_status, new_status, reason, by_user) VALUES ($1,$2,$3,$4,$5)', [it.id, it.status, b.status, reason, g.user.username]);
    return { status: 200, body: { ok: true, old_status: it.status, new_status: b.status, original_status: it.original_status } };
  });
  return json(out.body, out.status);
}
