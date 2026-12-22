import { guard, json } from '../../../lib/apiauth';
import { createBatch } from '../../../lib/batches';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const g = guard(req, 'submit');
  if (g.res) return g.res;
  const ct = (req.headers.get('content-type') || '').toLowerCase();
  let input;
  let urgent = false;
  if (ct.includes('multipart/form-data')) {
    return json({ error: 'รับเฉพาะข้อความ ไม่รับไฟล์ (G2)', code: 'G2' }, 415);
  } else if (ct.includes('application/json')) {
    let b;
    try { b = await req.json(); } catch (e) { return json({ error: 'JSON ไม่ถูกต้อง' }, 400); }
    urgent = b.urgent === true || b.urgent === 'true' || b.urgent === 1;
    if (Array.isArray(b.lines)) input = b.lines;
    else if (typeof b.text === 'string') input = b.text;
    else if (typeof b.texts === 'string') input = b.texts;
    else return json({ error: 'ต้องมีช่อง text', code: 'G1' }, 400);
  } else if (ct.includes('text/plain')) {
    input = await req.text();
    urgent = req.nextUrl.searchParams.get('urgent') === 'true';
  } else {
    return json({ error: 'unsupported content-type' }, 415);
  }
  const r = await createBatch(g.user, input, urgent);
  return json(r.body, r.status, r.headers);
}
