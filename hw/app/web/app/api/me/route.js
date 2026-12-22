import { userFromRequest, json } from '../../../lib/apiauth';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const u = userFromRequest(req);
  if (!u) return json({ error: 'unauthorized' }, 401);
  return json(u);
}
