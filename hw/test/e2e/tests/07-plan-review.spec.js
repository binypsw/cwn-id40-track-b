// TC ที่เพิ่มจากผลตรวจแผนโดย Codex CLI (PLAN-REVIEW.md) · QA-01/02/03/04/05/12/15/16 · G2 G6 G8 G12 FR-08 FR-17
const { test, expect, L } = require('../base');

async function fillTo(P) { await L.pause(true); await L.fillNormal(await L.as('staff1'), P); }
const pendingOf = async () => (await (await L.as('admin1')).get('/api/telemetry')).data.pending;

test('TC-G6-8 · P=199 + ด่วน 5 แล้วปกติ 1 → รับ (ด่วนไม่นับใน P) · ปกติตัวถัดไป 429 (G6 V11 QA-02)', async ({ page }) => {
  await fillTo(199);
  const s2 = await L.as('staff2');
  expect((await s2.submit(L.lines(5, (i) => `ด่วนไม่นับ ${i}`), true)).status).toBe(201);
  expect((await s2.submit('ปกติตัวที่สองร้อย')).status).toBe(201);        // ถ้าด่วนถูกนับใน P (204+1) จะได้ 429
  expect(await pendingOf()).toBe(200);
  const r = await s2.submit('ปกติเกินเพดาน');
  expect(r.status).toBe(429); expect(r.headers.get('retry-after')).toBe('60');
  await L.loginOk(page, 'staff2'); await L.openResults(page);
  await L.narrate(page, 'TC-G6-8 · ด่วนไม่นับใน P', ['P=199 (ปกติ) · ส่งด่วน 5 -> 201', 'ส่งปกติ 1 (P+n=200) -> 201', 'telemetry-pending = 200', 'ส่งปกติ 1 (201) -> 429 Retry-After 60']);
});

test('TC-G6-9 · P นับรวมทุกทีม: U1 100 + U2 100 แล้วทั้งสองทีมส่งปกติ 1 → 429 (G6 FR-06 QA-01)', async ({ page }) => {
  await L.pause(true);
  const s1 = await L.as('staff1'); const s2 = await L.as('staff2');
  await L.fillNormal(s1, 100, 'ทีมหนึ่ง'); await L.fillNormal(s2, 100, 'ทีมสอง');
  expect(await pendingOf()).toBe(200);
  expect((await s1.submit('U1 เกินเพดานรวม')).status).toBe(429);
  expect((await s2.submit('U2 เกินเพดานรวม')).status).toBe(429);
  expect((await s1.results()).length).toBe(100); expect((await s2.results()).length).toBe(100);
  await L.loginOk(page, 'staff1'); await L.sendUI(page, 'ทางหน้าเว็บ U1');
  await expect(page.getByTestId('submit-error')).toBeVisible();
});

test('TC-G6-10 · ส่งพร้อมกัน 20 คำขอที่ P=190 → รับ 10 ปฏิเสธ 10 P=200 พอดี (G6 FR-06 QA-03)', async ({ page }) => {
  await fillTo(190);
  const s1 = await L.as('staff1'); const s2 = await L.as('staff2');
  const res = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? s1 : s2).submit(`แข่งกันส่ง ${i}`)));
  const codes = res.map((r) => r.status);
  expect(codes.filter((c) => c === 201).length, JSON.stringify(codes)).toBe(10);
  expect(codes.filter((c) => c === 429).length, JSON.stringify(codes)).toBe(10);
  expect(await pendingOf()).toBe(200);
  await L.narrate(page, 'TC-G6-10 · คำขอพร้อมกัน', ['P=190 · 20 คำขอพร้อมกัน (ทีมละ 10)', 'สถานะ: ' + [...codes].sort().join(','), 'telemetry-pending = 200 (ไม่เกินเพดาน)']);
});

test('TC-RBAC-5 · ส่งงานโดยปลอม unit/team ในคำขอไม่ได้ · staff2 ส่งใหม่/แก้ผลรายการของ U1 ไม่ได้ (G12 NFR-15 QA-04)', async ({ page }) => {
  const s1 = await L.as('staff1'); const s2 = await L.as('staff2'); const rv = await L.as('reviewer1');
  const forged = await s1.post('/api/batches', { text: '[[neg:90]] ปลอมทีมสอง poison', urgent: false, unit: 'U2', team: 'U2', unit_id: 'U2' });
  expect(forged.status).toBe(201);
  const it = (await L.settle(rv, 1, 30000))[0];
  expect(it.unit).toBe('U1'); expect(it.status).toBe('ERROR');
  expect((await s2.results()).length).toBe(0);
  const rs = await s2.post(`/api/items/${it.id}/resubmit`, {});
  expect([403, 404], 'resubmit ข้ามทีม ' + rs.status).toContain(rs.status);
  expect((await s2.override(it.id, 'OK', '1234567890')).status).toBe(403);
  expect((await s2.results()).length).toBe(0);
  expect((await rv.results()).filter((i) => i.unit === 'U2').length).toBe(0);
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 1);
  expect((await L.rowsInfo(page)).every((r) => r.unit === 'U1')).toBeTruthy();
  expect(JSON.stringify(await s1.results())).not.toContain('U2');
});

test('TC-RBAC-6 · เมทริกซ์ endpoint × บทบาท: results/report/csv/telemetry/batches/override (G12 FR-02 FR-17 QA-05)', async ({ page }) => {
  const who = { staff1: await L.as('staff1'), staff2: await L.as('staff2'), reviewer1: await L.as('reviewer1'), admin1: await L.as('admin1') };
  await who.staff1.submit('[[pos:90]] สำหรับเมทริกซ์สิทธิ์');
  await L.settle(who.reviewer1, 1, 20000);
  const NIL = '00000000-0000-0000-0000-000000000000';
  const lines = [];
  const check = (label, got, want) => { lines.push(`${label} -> ${got}`); expect(got, label).toBe(want); };
  // [method, path, staff, reviewer, admin, unauth]
  const M = [
    ['GET', '/api/results', 200, 200, 403, 401],
    ['GET', '/api/report', 403, 200, 403, 401],
    ['GET', '/api/report/csv', 403, 200, 403, 401],
    ['GET', '/api/telemetry', 403, 403, 200, 401],
  ];
  for (const [, p, st, rv, ad, un] of M) {
    check(`staff1 GET ${p}`, (await who.staff1.get(p)).status, st);
    check(`staff2 GET ${p}`, (await who.staff2.get(p)).status, st);
    check(`reviewer1 GET ${p}`, (await who.reviewer1.get(p)).status, rv);
    check(`admin1 GET ${p}`, (await who.admin1.get(p)).status, ad);
    check(`ไม่ล็อกอิน GET ${p}`, (await L.http('GET', p)).status, un);
  }
  const csv = await who.reviewer1.get('/api/report/csv');
  expect(csv.headers.get('content-type') || '').toMatch(/csv/i);
  expect(csv.text.split('\n')[0].replace(/\r/, '')).toBe('date,unit,total,ok,warn,alert,invalid,error,ok_rate');
  check('ไม่ล็อกอิน POST /api/batches', (await L.http('POST', '/api/batches', { body: { text: 'xx' } })).status, 401);
  check('ไม่ล็อกอิน POST override', (await L.http('POST', `/api/items/${NIL}/override`, { body: { status: 'OK', reason: '1234567890' } })).status, 401);
  check('reviewer1 POST /api/batches', (await who.reviewer1.submit('ผู้ตรวจส่ง')).status, 403);
  check('admin1 POST /api/batches', (await who.admin1.submit('แอดมินส่ง')).status, 403);
  await L.loginOk(page, 'reviewer1'); await L.openResults(page);
  await L.narrate(page, 'TC-RBAC-6 · เมทริกซ์ endpoint × บทบาท', lines);
});

test('TC-Q-2 · เปิด Dispatcher เมื่อมีคิว 30 ต้องไม่หยิบซ้ำ: seq 1–30 ไม่ซ้ำ · attempts=1 · request_id ไม่ซ้ำ (FR-08 QA-12)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.pause(true);
  expect((await s1.submit(L.lines(30, (i) => `แย่งกันหยิบ ${i}`))).status).toBe(201);
  await L.pause(false);
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 30, 60000);
  const rows = await L.rowsInfo(page);
  expect(rows.map((r) => r.seq).sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  expect(rows.every((r) => r.attempts === 1 && r.status === 'OK')).toBeTruthy();
  expect(new Set(rows.map((r) => r.requestId)).size).toBe(30);
});

test('TC-G2-7 · ขอบล่าง G2: ยาว 1 ตัวรับ (แล้ว INVALID) · 499 ตัวรับ OK · 0 ตัวปฏิเสธ (G2 R4 QA-15)', async ({ page }) => {
  const s1 = await L.as('staff1');
  expect((await s1.submit('')).status).toBe(400);
  expect((await s1.submit('   ')).status).toBe(400);
  expect((await s1.submit('ก')).status).toBe(201);
  expect((await s1.submit('ข'.repeat(499))).status).toBe(201);
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 2, 30000);
  const rows = await L.rowsInfo(page);
  expect(rows.find((r) => r.text === 'ก').status).toBe('INVALID');
  expect(rows.find((r) => r.text === 'ข'.repeat(499)).status).toBe('OK');
});

test('TC-G2-8 · นับเป็น code point: อีโมจิ 500 ตัวรับ · 501 ตัวปฏิเสธทั้งชุด (G2 QA-16)', async ({ page }) => {
  const s1 = await L.as('staff1');
  const E = '\u{1F600}';
  expect([...E.repeat(500)].length).toBe(500); expect(E.repeat(500).length).toBe(1000);   // UTF-16 = 1000
  expect((await s1.submit(E.repeat(500))).status).toBe(201);
  expect((await s1.submit(['ดีนะ', E.repeat(501)].join('\n'))).status).toBe(400);
  expect((await s1.results()).length).toBe(1);
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 1, 30000);
  expect((await L.rowsInfo(page))[0].status).toBe('OK');
});

test('TC-R4-8 · อีโมจิ 😀ก = 2 code point (UTF-16 = 3) → INVALID · 😀กข = 3 → OK (R4 G2 QA-16)', async ({ page }) => {
  await L.loginOk(page, 'staff1');
  const a = await L.statusOf(page, '\u{1F600}\u0e01');
  expect(a.status).toBe('INVALID');
  const b = await L.statusOf(page, '\u{1F600}\u0e01\u0e02');
  expect(b.status).toBe('OK');
});

test('TC-G8-6 · เหตุผลแก้ผลนับ code point: อีโมจิ 9 ตัวปฏิเสธ · 10 ตัวรับ (G8 QA-16)', async ({ page }) => {
  const s1 = await L.as('staff1'); const rv = await L.as('reviewer1');
  await s1.submit('[[neg:90]] แย่มากเลย');
  const it = (await L.settle(rv, 1, 15000))[0];
  const E = '\u{1F600}';
  expect((await rv.override(it.id, 'OK', E.repeat(9))).status).toBe(400);
  expect((await rv.results())[0].status).toBe('ALERT');
  expect((await rv.override(it.id, 'OK', E.repeat(10))).status).toBe(200);
  expect((await rv.results())[0].status).toBe('OK');
  await L.loginOk(page, 'reviewer1'); await L.openResults(page); await L.waitRows(page, 1);
  await expect(page.getByTestId('result-row')).toHaveAttribute('data-original-status', 'ALERT');
});
