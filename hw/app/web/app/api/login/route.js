import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { query } from '../../../lib/db';
import { COOKIE, makeToken, homeFor } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let b = {};
  try { b = await req.json(); } catch (e) { /* ว่าง */ }
  const username = String(b.username || '').trim();
  const password = String(b.password || '');
  const r = await query('SELECT username, password_hash, role, unit FROM users WHERE username=$1', [username]);
  const u = r.rows[0];
  if (!u || !bcrypt.compareSync(password, u.password_hash)) {
    return NextResponse.json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, role: u.role, unit: u.unit, home: homeFor(u) });
  res.cookies.set(COOKIE, makeToken(u), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 12 * 3600 });
  return res;
}
