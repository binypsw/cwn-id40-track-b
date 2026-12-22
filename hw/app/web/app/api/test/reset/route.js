import { cfg } from '../../../../lib/config';
import { tx } from '../../../../lib/db';
import { json } from '../../../../lib/apiauth';

export const dynamic = 'force-dynamic';

function testGuard(req) {
  const c = cfg();
  if (!c.ENABLE_TEST_API) return json({ error: 'disabled' }, 404);
  if (req.headers.get('x-test-key') !== c.TEST_KEY) return json({ error: 'forbidden' }, 403);
  return null;
}

export async function POST(req) {
  const bad = testGuard(req);
  if (bad) return bad;
  // ล็อก dispatch_state ก่อนเสมอ (ลำดับเดียวกับ claim) แล้วลบด้วย DELETE (ไม่ใช้ TRUNCATE กัน deadlock) · ลองซ้ำเมื่อชน deadlock
  for (let i = 0; ; i++) {
    try {
      await tx(async (c) => {
        await c.query('SELECT 1 FROM dispatch_state WHERE id=1 FOR UPDATE');
        await c.query('DELETE FROM batches');
        await c.query('UPDATE dispatch_state SET urgent_streak=0, next_seq=1, paused=false WHERE id=1');
        await c.query('UPDATE upstreams SET count=0, last_ok=NULL, last_fail=NULL');
      });
      break;
    } catch (e) {
      if (e && e.code === '40P01' && i < 5) continue;
      throw e;
    }
  }
  return json({ ok: true });
}
