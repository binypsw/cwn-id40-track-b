import { NextResponse } from 'next/server';
import { COOKIE, verifyToken, can } from './auth';

export function userFromRequest(req) {
  const c = req.cookies.get(COOKIE);
  return verifyToken(c && c.value);
}

// คืน {user} หรือ {res} (401/403)
export function guard(req, action) {
  const user = userFromRequest(req);
  if (!user) return { res: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) };
  if (!can(user, action)) return { res: NextResponse.json({ error: 'forbidden' }, { status: 403 }) };
  return { user };
}

export function json(body, status, headers) {
  return NextResponse.json(body, { status: status || 200, headers: headers || {} });
}
