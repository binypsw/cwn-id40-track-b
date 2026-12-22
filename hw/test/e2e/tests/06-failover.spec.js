// CH-4 · FR-09 · V15 V16 · NFR-11
const fs = require('fs');
const { test, expect, L } = require('../base');
const LOG = process.env.NGINX_LOG || '/app-logs/nginx_access.log';

test('TC-FO-1 · ส่ง 30 รายการ → upstream-row 2 แถว count>0 ทั้งคู่ · nginx_access.log มี 2 upstream · request_id ตรงล็อก (V15 NFR-11 FR-09)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(30, (i) => `กระจายโหลด ${i}`));
  await L.openResults(page); await L.waitRows(page, 30, 60000);
  const rows = await L.rowsInfo(page);
  expect(rows.every((r) => r.requestId && r.upstream)).toBeTruthy();   // (QA-29 ด้านล่างนับเฉพาะ request_id ของรอบนี้)
  await L.switchUser(page, 'admin1'); await page.goto(L.BASE + '/telemetry');
  await expect(page.getByTestId('upstream-row')).toHaveCount(2);
  const ups = await page.$$eval('[data-testid="upstream-row"]', (rs) => rs.map((r) => ({ addr: r.dataset.upstream, state: r.dataset.state, count: +r.dataset.count })));
  expect(ups.every((u) => u.count > 0 && u.state === 'up'), JSON.stringify(ups)).toBeTruthy();
  expect(ups.reduce((a, u) => a + u.count, 0)).toBe(30);
  expect(new Set(rows.map((r) => r.upstream)).size).toBe(2);
  expect(fs.existsSync(LOG), `ไม่พบ ${LOG}`).toBeTruthy();
  const log = fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean);
  const addrs = new Set(log.map((l) => l.split('|')[2]).filter((x) => x && x !== '-'));
  expect(addrs.size).toBeGreaterThanOrEqual(2);
  const ids = new Set(log.map((l) => l.split('|')[0]));
  expect(rows.every((r) => ids.has(r.requestId))).toBeTruthy();
  for (const r of rows) expect(log.filter((l) => l.split('|')[0] === r.requestId).length, `request_id ${r.requestId}`).toBe(1);   // QA-29 1:1 เฉพาะของรอบนี้
  expect(log.every((l) => l.endsWith('|hw-40b-0f4bd9'))).toBeTruthy();
  expect(log[0].split('|').length).toBe(9);
  void s1;
});

// ต้องให้ run.sh หยุด mock-ai-1 ก่อน (FAILOVER=1) · ถ้าไม่ตั้ง จะ skip
test('TC-FO-2 · หยุด mock-ai-1 รอ 10 วินาที ส่ง 20 → ไม่มี ERROR ครบ 20 · upstream ที่หยุด down (V16)', async ({ page }) => {
  test.skip(process.env.FAILOVER !== '1', 'ต้องรันผ่าน run.sh (หยุด mock-ai-1 ก่อน)');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(20, (i) => `หลังหยุดหนึ่งตัว ${i}`));
  await L.openResults(page); await L.waitRows(page, 20, 90000);
  const rows = await L.rowsInfo(page);
  expect(rows.length).toBe(20);
  expect(rows.filter((r) => r.status === 'ERROR').length).toBe(0);
  await L.switchUser(page, 'admin1'); await page.goto(L.BASE + '/telemetry');
  await expect(page.getByTestId('upstream-row').first()).toBeVisible();
  const ups = await page.$$eval('[data-testid="upstream-row"]', (rs) => rs.map((r) => ({ addr: r.dataset.upstream, state: r.dataset.state, count: +r.dataset.count })));
  expect(ups.some((u) => u.state === 'down'), JSON.stringify(ups)).toBeTruthy();
  // QA-13 ทั้ง 20 รายการต้องถูกตอบโดยตัวที่เหลือตัวเดียว (ที่อยู่สุดท้ายของ X-Upstream) และ count รวม ≥ 20
  const finalUp = new Set(rows.map((r) => r.upstream.split(',').pop().trim()));
  expect(finalUp.size, JSON.stringify([...finalUp])).toBe(1);
  expect(ups.filter((u) => u.state !== 'down').reduce((a, u) => a + u.count, 0)).toBeGreaterThanOrEqual(20);
});
