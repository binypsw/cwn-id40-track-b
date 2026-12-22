import { NextResponse } from 'next/server';
import { guard, json } from '../../../../lib/apiauth';
import { reportFor, todayBangkok, csvOf } from '../../../../lib/queries';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const g = guard(req, 'report');
  if (g.res) return g.res;
  const date = req.nextUrl.searchParams.get('date') || todayBangkok();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'bad date' }, 400);
  const csv = csvOf(await reportFor(date));
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="report_${date}.csv"`,
    },
  });
}
