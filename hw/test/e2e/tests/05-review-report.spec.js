// CH-4 · FR-15 FR-16 FR-17 FR-18 · G8 G9 G10 G11 · NFR-07 · V12 V13
const fs = require('fs');
const { test, expect, L } = require('../base');

const OKT = (i) => `[[pos:90]] โอเค ${i}`;
const WARNT = (i) => `[[neg:50]] เตือน ${i}`;
const ALERTT = (i) => `[[neg:90]] แย่ ${i}`;
// สร้างข้อมูล U1 ตามจำนวน แล้วรอจนจบ
async function seed(who, { ok = 0, warn = 0, alert = 0, invalid = 0, error = 0 }) {
  const all = [
    ...Array.from({ length: ok }, (_, i) => OKT(i)), ...Array.from({ length: warn }, (_, i) => WARNT(i)),
    ...Array.from({ length: alert }, (_, i) => ALERTT(i)), ...Array.from({ length: invalid }, (_, i) => `[[xx:90]] ผิด ${i}`),
    ...Array.from({ length: error }, (_, i) => `[[neg:90]] เสีย poison ${i}`),
  ];
  for (let i = 0; i < all.length; i += 30) { const r = await who.submit(all.slice(i, i + 30).join('\n')); if (r.status !== 201) throw new Error('seed ' + r.status); }
  const rv = await L.as('reviewer1');
  const ok2 = await L.settle(rv, all.length, 120000);
  if (!ok2) throw new Error('seed ไม่จบ');
  return ok2;
}
async function reportOf(page, unit, date) {
  await page.goto(L.BASE + '/report');
  if (date) await page.getByTestId('report-date').fill(date);
  await page.waitForSelector('[data-testid="report-row"]');
  await page.waitForTimeout(300);
  return page.$$eval('[data-testid="report-row"]', (rs, u) => { const r = rs.find((x) => x.dataset.unit === u); return r ? { ...r.dataset } : null; }, unit);
}
const bangkokToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

async function pickItem(page, text) { return page.locator('[data-testid="result-row"]', { hasText: text }); }
async function doOverride(page, rowText, status, reason) {
  await (await pickItem(page, rowText)).getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption(status);
  await page.getByTestId('override-reason').fill(reason);
  await page.getByTestId('override-submit').click();
}

test('TC-G8-1 · เหตุผล 9 ตัวปฏิเสธ แสดง override-error สถานะเดิมคงอยู่ (G8 V12)', async ({ page }) => {
  await (await L.as('staff1')).submit('[[neg:90]] แย่มากเลย');
  await L.settle(await L.as('reviewer1'), 1, 15000);
  await L.loginOk(page, 'reviewer1'); await L.openResults(page); await L.waitRows(page, 1);
  await doOverride(page, 'แย่มากเลย', 'OK', '123456789');
  await expect(page.getByTestId('override-error')).toBeVisible();
  const row = page.getByTestId('result-row');
  await expect(row).toHaveAttribute('data-status', 'ALERT');
  await expect(row).toHaveAttribute('data-original-status', 'ALERT');
});

test('TC-G8-2 · เหตุผล 10 ตัวรับ data-original-status = ค่าเดิม status ใหม่ (G8 V12 FR-15)', async ({ page }) => {
  await (await L.as('staff1')).submit('[[neg:90]] แย่มากเลย');
  await L.settle(await L.as('reviewer1'), 1, 15000);
  await L.loginOk(page, 'reviewer1'); await L.openResults(page); await L.waitRows(page, 1);
  await doOverride(page, 'แย่มากเลย', 'OK', '1234567890');
  const row = page.getByTestId('result-row');
  await expect(row).toHaveAttribute('data-status', 'OK');
  await expect(row).toHaveAttribute('data-original-status', 'ALERT');
  await expect(page.getByTestId('override-error')).toHaveCount(0);
});

test('TC-G8-3 · เหตุผล 11 ตัวรับ · แก้ซ้ำ original_status ยังเป็นค่าแรกจากโมเดล (G8 V12)', async ({ page }) => {
  await (await L.as('staff1')).submit('[[neg:90]] แย่มากเลย');
  await L.settle(await L.as('reviewer1'), 1, 15000);
  await L.loginOk(page, 'reviewer1'); await L.openResults(page); await L.waitRows(page, 1);
  await doOverride(page, 'แย่มากเลย', 'WARN', '12345678901');
  const row = page.getByTestId('result-row');
  await expect(row).toHaveAttribute('data-status', 'WARN');
  await doOverride(page, 'แย่มากเลย', 'OK', 'แก้รอบที่สองด้วยเหตุผลยาว');
  await expect(row).toHaveAttribute('data-status', 'OK');
  await expect(row).toHaveAttribute('data-original-status', 'ALERT');
});

test('TC-G8-4 · เหตุผลช่องว่างหัวท้าย (8+ช่องว่าง) และ "ประชดค่ะ" 8 code point ปฏิเสธ · ไทย 24 รับ (G8 D-G8-4/5/6)', async ({ page }) => {
  await (await L.as('staff1')).submit('[[neg:90]] แย่มากเลย');
  await L.settle(await L.as('reviewer1'), 1, 15000);
  await L.loginOk(page, 'reviewer1'); await L.openResults(page); await L.waitRows(page, 1);
  const row = page.getByTestId('result-row');
  await doOverride(page, 'แย่มากเลย', 'OK', '   12345678   ');
  await expect(page.getByTestId('override-error')).toBeVisible();
  await page.getByTestId('override-reason').fill('ประชดค่ะ');
  await page.getByTestId('override-submit').click();
  await expect(page.getByTestId('override-error')).toBeVisible();
  await expect(row).toHaveAttribute('data-status', 'ALERT');
  await page.getByTestId('override-reason').fill('ประชดแซวเล่นไม่ได้บ่นจริง');
  await page.getByTestId('override-submit').click();
  await expect(row).toHaveAttribute('data-status', 'OK');
});

test('TC-G8-5 · staff/admin แก้ผลไม่ได้ (403) · ไม่แก้รายการ ERROR/สถานะที่ไม่มี (G8 G12 V12)', async ({ page }) => {
  const s1 = await L.as('staff1'); const rv = await L.as('reviewer1');
  await s1.submit(['[[neg:90]] แย่มากเลย', '[[neg:90]] เสีย poison'].join('\n'));
  const it = await L.settle(rv, 2, 20000);
  const tgt = it.find((i) => i.status === 'ALERT'); const err = it.find((i) => i.status === 'ERROR');
  expect((await s1.override(tgt.id, 'OK', '1234567890')).status).toBe(403);
  expect((await (await L.as('admin1')).override(tgt.id, 'OK', '1234567890')).status).toBe(403);
  expect((await rv.override(tgt.id, 'BOGUS', '1234567890')).status).toBe(400);
  expect((await rv.override(err.id, 'OK', '1234567890')).status).toBe(400);
  const now = (await rv.results()).find((i) => i.id === tgt.id);
  expect(now.status).toBe('ALERT');
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 2);
  expect(await page.getByTestId('override-open').count()).toBe(0);
  await L.narrate(page, 'TC-G8-5 · สิทธิ์แก้ผล', ['staff1 override -> 403', 'admin1 override -> 403', 'reviewer1 สถานะ BOGUS -> 400', 'reviewer1 แก้รายการ ERROR -> 400', 'สถานะรายการยัง ALERT · staff ไม่เห็นปุ่ม override-open']);
});

test('TC-G9-1 · OK 3 WARN 1 ALERT 1 → 60.0 ไม่แดง (G9 G10 เท่ากับเส้น V13)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 3, warn: 1, alert: 1 });
  await L.loginOk(page, 'reviewer1');
  const r = await reportOf(page, 'U1');
  expect(r).toMatchObject({ okRate: '60.0', alert: 'none', total: '5', nOk: '3', nWarn: '1', nAlert: '1', nInvalid: '0', nError: '0' });
});

test('TC-G9-2 · OK 29 ALERT 21 → 58.0 แดง (G10 ต่ำกว่าเส้น)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 29, alert: 21 });
  await L.loginOk(page, 'reviewer1');
  const r = await reportOf(page, 'U1');
  expect(r).toMatchObject({ okRate: '58.0', alert: 'red', total: '50' });
  await expect(page.locator('[data-testid="report-row"][data-unit="U1"]')).toHaveAttribute('data-alert', 'red');
});

test('TC-G9-3 · INVALID 4 + ERROR 2 เท่านั้น → NA ไม่แดง total=6 (G9 หาร 0)', async ({ page }) => {
  await seed(await L.as('staff1'), { invalid: 4, error: 2 });
  await L.loginOk(page, 'reviewer1');
  const r = await reportOf(page, 'U1');
  expect(r).toMatchObject({ okRate: 'NA', alert: 'none', total: '6', nInvalid: '4', nError: '2', nOk: '0' });
});

test('TC-G9-4 · OK 2 + INVALID 4 + ERROR 2 → 100.0 (ไม่นับ INVALID/ERROR) (G9 V13)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 2, invalid: 4, error: 2 });
  await L.loginOk(page, 'reviewer1');
  const r = await reportOf(page, 'U1');
  expect(r).toMatchObject({ okRate: '100.0', alert: 'none', total: '8' });
});

test('TC-G9-5 · ก่อนแก้ 30.0 แดง → reviewer แก้ ALERT 3 รายการเป็น OK ผ่าน UI → 60.0 ไม่แดง (G9 G10 V13)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 3, alert: 7 });
  await L.loginOk(page, 'reviewer1');
  expect(await reportOf(page, 'U1')).toMatchObject({ okRate: '30.0', alert: 'red' });
  await L.openResults(page); await L.waitRows(page, 10);
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-testid="result-row"][data-status="ALERT"]').first().getByTestId('override-open').click();
    await page.getByTestId('override-status').selectOption('OK');
    await page.getByTestId('override-reason').fill('ตรวจทานแล้วไม่ใช่เรื่องร้ายแรง');
    await page.getByTestId('override-submit').click();
    await expect(page.getByTestId('override-submit')).toHaveCount(0);
    // รอให้รายการเพิ่งแก้ออกจากชุด ALERT ก่อนแก้รายการถัดไป (กันแก้แถวเดิมซ้ำเมื่อ UI ยังไม่รีเฟรช · พบ flaky รอบ rev.2 2026-12-23)
    await expect(page.locator('[data-testid="result-row"][data-status="ALERT"]')).toHaveCount(6 - i);
  }
  expect(await reportOf(page, 'U1')).toMatchObject({ okRate: '60.0', alert: 'none', nOk: '6', nAlert: '4' });
});

test('TC-G9-6 · ปัดครึ่งขึ้น: 1/3 → 33.3 แดง · 1/16 = 6.25 → 6.3 แดง (G9)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 1, alert: 2 });
  await seed(await L.as('staff2'), { ok: 1, alert: 15 });
  await L.loginOk(page, 'reviewer1');
  expect(await reportOf(page, 'U1')).toMatchObject({ okRate: '33.3', alert: 'red' });
  expect(await reportOf(page, 'U2')).toMatchObject({ okRate: '6.3', alert: 'red', total: '16' });
});

test('TC-G10-1 · ใต้เส้น: OK 118 ALERT 79 = 59.898 → 59.9 แดง (G10 ต่ำกว่า 0.1)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 118, alert: 79 });
  await L.loginOk(page, 'reviewer1');
  expect(await reportOf(page, 'U1')).toMatchObject({ okRate: '59.9', alert: 'red', total: '197' });
});

test('TC-G10-2 · เหนือเส้น: OK 95 ALERT 63 = 60.127 → 60.1 ไม่แดง (G10 สูงกว่า 0.1)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 95, alert: 63 });
  await L.loginOk(page, 'reviewer1');
  expect(await reportOf(page, 'U1')).toMatchObject({ okRate: '60.1', alert: 'none', total: '158' });
});

test('TC-G9-7 · วันของรายงาน: report-date เริ่มวันนี้ Asia/Bangkok · วันอื่นไม่มีข้อมูล NA · มีแถว U1 U2 เสมอ (FR-16 G9)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 2 });
  await L.loginOk(page, 'reviewer1'); await page.goto(L.BASE + '/report');
  await expect(page.getByTestId('report-date')).toHaveValue(bangkokToday());
  const units = await page.$$eval('[data-testid="report-row"]', (rs) => rs.map((r) => r.dataset.unit).sort());
  expect(units).toEqual(['U1', 'U2']);
  expect(await reportOf(page, 'U1')).toMatchObject({ total: '2', okRate: '100.0' });
  for (const d of ['2020-01-01', '2099-12-31']) expect(await reportOf(page, 'U1', d), d).toMatchObject({ total: '0', okRate: 'NA', alert: 'none' });
  expect(await reportOf(page, 'U2')).toMatchObject({ total: '0', okRate: 'NA' });
  const csv = await L.http('GET', '/api/report/csv?date=2020-01-01', { cookie: (await L.as('reviewer1')).cookie });
  expect(csv.text).toContain('2020-01-01,U1,0,0,0,0,0,0,NA');
});

test('TC-G11-1 · ปุ่ม report-export-csv: หัวคอลัมน์ครบตามลำดับ ตัวเลขตรง report-row (G11 FR-17 V13)', async ({ page }) => {
  await seed(await L.as('staff1'), { ok: 3, warn: 1, alert: 1 });
  await seed(await L.as('staff2'), { invalid: 2, error: 1 });
  await L.loginOk(page, 'reviewer1'); await page.goto(L.BASE + '/report');
  const u1 = await reportOf(page, 'U1'); const u2 = await reportOf(page, 'U2');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-export-csv').click()]);
  const text = fs.readFileSync(await dl.path(), 'utf8').replace(/\r/g, '').trim().split('\n');
  expect(text[0]).toBe('date,unit,total,ok,warn,alert,invalid,error,ok_rate');
  const row = (u, n) => `${bangkokToday()},${u},${n.total},${n.nOk},${n.nWarn},${n.nAlert},${n.nInvalid},${n.nError},${n.okRate}`;
  expect(text[1]).toBe(row('U1', u1)); expect(text[2]).toBe(row('U2', u2));
  expect(text[1]).toBe(`${bangkokToday()},U1,5,3,1,1,0,0,60.0`);
  expect(text[2]).toBe(`${bangkokToday()},U2,3,0,0,0,2,1,NA`);
  expect(dl.suggestedFilename()).toMatch(/\.csv$/);
});

test('TC-TEL-1 · /telemetry: pending นับเฉพาะปกติ (ไม่นับด่วน) และไม่แสดงเนื้อหาข้อความลูกค้า (FR-18 NFR-07 V14)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.pause(true);
  await s1.submit(L.lines(3, (i) => `ข้อความลับลูกค้าปกติ ${i}`));
  await s1.submit(L.lines(2, (i) => `ข้อความลับลูกค้าด่วน ${i}`), true);
  await L.loginOk(page, 'admin1'); await page.goto(L.BASE + '/telemetry');
  await expect(page.getByTestId('telemetry-pending')).toHaveText('3');
  await L.pause(false);
  await L.settle(s1, 5, 20000);
  await expect(page.getByTestId('telemetry-pending')).toHaveText('0');
  await expect(page.getByTestId('upstream-row').first()).toBeVisible();
  const body = await page.locator('body').innerText();
  expect(body).not.toContain('ข้อความลับลูกค้า');
  const api = JSON.stringify((await (await L.as('admin1')).get('/api/telemetry')).data);
  expect(api).not.toContain('ข้อความลับลูกค้า');
  expect(await page.content()).not.toContain('ข้อความลับลูกค้า');
});
