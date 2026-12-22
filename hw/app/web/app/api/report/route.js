import { guard, json } from '../../../lib/apiauth';
import { reportFor, todayBangkok } from '../../../lib/queries';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const g = guard(req, 'report');
  if (g.res) return g.res;
  const date = req.nextUrl.searchParams.get('date') || todayBangkok();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'bad date' }, 400);
  return json({ date, rows: await reportFor(date) });
}
