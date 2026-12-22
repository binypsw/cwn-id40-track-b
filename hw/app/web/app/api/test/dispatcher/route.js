import { cfg } from '../../../../lib/config';
import { query } from '../../../../lib/db';
import { json } from '../../../../lib/apiauth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const c = cfg();
  if (!c.ENABLE_TEST_API) return json({ error: 'disabled' }, 404);
  if (req.headers.get('x-test-key') !== c.TEST_KEY) return json({ error: 'forbidden' }, 403);
  let b = {};
  try { b = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  if (typeof b.paused !== 'boolean') return json({ error: 'paused must be boolean' }, 400);
  await query('UPDATE dispatch_state SET paused=$1 WHERE id=1', [b.paused]);
  return json({ ok: true, paused: b.paused });
}
