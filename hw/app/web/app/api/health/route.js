import { NextResponse } from 'next/server';
import { query } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await query('SELECT 1');
  } catch (e) {
    return NextResponse.json({ status: 'db_unavailable' }, { status: 503 });
  }
  return NextResponse.json({ status: 'ok' });
}
