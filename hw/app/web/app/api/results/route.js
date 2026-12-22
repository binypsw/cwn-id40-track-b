import { guard, json } from '../../../lib/apiauth';
import { listResults } from '../../../lib/queries';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const g = guard(req, 'results');
  if (g.res) return g.res;
  return json({ items: await listResults(g.user) });
}
