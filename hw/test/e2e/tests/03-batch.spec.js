// CH-2 · FR-03 FR-04 FR-05 FR-07 FR-24 · G1 G2 G3 · V7 V8 · NFR-10
const { test, expect, L } = require('../base');

async function expectRejected(page, who, before, textFragment) {
  await expect(page.getByTestId('submit-error')).toBeVisible();
  expect((await who.results()).length, 'ไม่มีรายการถูกบันทึก').toBe(before);
}

test('TC-G1-1 · ข้อความว่าง (0 รายการ) ปฏิเสธ แสดง submit-error (G1 FR-05)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1'); await page.goto(L.BASE + '/submit');
  await L.sendUI(page, '');
  await expectRejected(page, s1, 0);
  await L.sendUI(page, '\n');   // บรรทัดว่าง 1 บรรทัด ก็ไม่รับ
  expect((await s1.results()).length).toBe(0);
  expect((await s1.submit('')).status).toBeGreaterThanOrEqual(400);
});

test('TC-G1-2 · 1 รายการรับ (G1 FR-07)', async ({ page }) => {
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, 'สินค้าส่งช้ามาก');
  await expect(page.getByTestId('submit-ok')).toBeVisible();
  await L.openResults(page); await L.waitRows(page, 1);
  const rows = await L.rowsInfo(page);
  expect(rows.length).toBe(1); expect(rows[0].item).toBe(1);
});

test('TC-G1-3 · 30 รายการรับ และได้สถานะสุดท้ายครบภายใน 60 วินาที (G1 NFR-10 V7)', async ({ page }) => {
  await L.loginOk(page, 'staff1');
  const text = L.lines(30, (i) => `ข้อความที่ ${i + 1} สินค้าถึงแล้ว`);
  const t0 = Date.now();
  await L.sendUI(page, text);
  await expect(page.getByTestId('submit-ok')).toContainText('30');
  await L.openResults(page);
  await L.waitRows(page, 30, 60000);
  const dt = (Date.now() - t0) / 1000;
  expect(dt, `ใช้ ${dt}s`).toBeLessThanOrEqual(60);   // นับจากกดส่ง (t0) ถึงทุกแถวมีสถานะสุดท้าย · NFR-10 "ภายใน 60 วินาที"
  const rows = await L.rowsInfo(page);
  expect(rows.length).toBe(30);
  expect(new Set(rows.map((r) => r.item)).size).toBe(30);
  expect(Math.min(...rows.map((r) => r.item))).toBe(1);
  expect(rows.every((r) => r.status === 'OK')).toBeTruthy();
});

test('TC-G1-4 · 31 รายการปฏิเสธทั้งชุด ไม่มี result-row เพิ่ม (G1 FR-05 V7)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(31, (i) => `ข้อความที่ ${i + 1}`));
  await expectRejected(page, s1, 0);
  await L.openResults(page);
  await page.waitForTimeout(1500);
  expect(await page.getByTestId('result-row').count()).toBe(0);
  expect((await s1.submit(L.lines(31, (i) => `ซ้ำ ${i}`))).status).toBe(400);
});

test('TC-G2-1 · 500 ตัวอักษรรับ ได้ OK · 501 ปฏิเสธทั้งชุด (G2 V7)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, 'ก'.repeat(500));
  await expect(page.getByTestId('submit-ok')).toBeVisible();
  await L.openResults(page); await L.waitRows(page, 1);
  const r = (await L.rowsInfo(page))[0];
  expect(r.status).toBe('OK'); expect(r.text.length).toBe(500);
  // 501 ปนกับข้อความดี → ปฏิเสธทั้งชุด
  await L.sendUI(page, 'ข้อความดีรายการแรก\n' + 'ก'.repeat(501) + '\nข้อความดีรายการสาม');
  await expect(page.getByTestId('submit-error')).toBeVisible();
  expect((await s1.results()).length).toBe(1);
});

test('TC-G2-2 · ส่วนนำ [[neg:90]] ไม่นับใน 500: +500 รับ ได้ ALERT · +501 ปฏิเสธ (FR-24 G2)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, '[[neg:90]] ' + 'ก'.repeat(500));
  await expect(page.getByTestId('submit-ok')).toBeVisible();
  await L.openResults(page); await L.waitRows(page, 1);
  expect((await L.rowsInfo(page))[0].status).toBe('ALERT');
  await L.sendUI(page, '[[neg:90]] ' + 'ก'.repeat(501));
  await expect(page.getByTestId('submit-error')).toBeVisible();
  expect((await s1.results()).length).toBe(1);
});

test('TC-G2-3 · บรรทัดว่างตรงกลาง และบรรทัดช่องว่างล้วน → ปฏิเสธทั้งชุด 0 รายการเข้า (G2 FR-04)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, 'หนึ่งสอง\nสามสี่ห้า\n\nหกเจ็ดแปด\nเก้าสิบ\nสิบเอ็ด');
  await expectRejected(page, s1, 0);
  await L.sendUI(page, 'หนึ่งสอง\n     \nสามสี่ห้า');
  await expectRejected(page, s1, 0);
  await L.sendUI(page, '   ');
  await expectRejected(page, s1, 0);
});

test('TC-G2-4 · \\n ท้ายสุด 1 ตัวถูกตัด รับ 5 รายการ · ช่องว่างหัวท้ายถูกตัด L นับหลัง trim (FR-04 D-G2-7/8/9)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(5, (i) => `ข้อความ ${i + 1}`) + '\n');
  await expect(page.getByTestId('submit-ok')).toContainText('5');
  await L.sendUI(page, '   ดีนะ   ');
  await expect(page.getByTestId('submit-ok')).toContainText('1');
  await L.sendUI(page, '          ' + 'ก'.repeat(500) + '          ');
  await expect(page.getByTestId('submit-ok')).toContainText('1');
  const items = await L.settle(s1, 7, 30000);
  expect(items.length).toBe(7);
  const dee = items.find((i) => i.text.trim() === 'ดีนะ');
  expect(dee.length).toBe(4); expect(dee.status).toBe('OK');
  expect(items.filter((i) => i.length === 500).length).toBe(1);
});

test('TC-G2-5 · \\n\\n ท้ายสุด 2 ตัว (เหลือบรรทัดว่าง) ปฏิเสธ ตามการตีความ §8.5 (FR-04)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(5, (i) => `ข้อความ ${i + 1}`) + '\n\n');
  await expectRejected(page, s1, 0);
});

test('TC-G2-6 · ส่งไฟล์แบบ multipart ที่ /api/batches ถูกปฏิเสธ (FR-03 D-G2-10)', async ({ page }) => {
  const s1 = await L.as('staff1');
  const r = await L.http('POST', '/api/batches', { cookie: s1.cookie, headers: { 'Content-Type': 'multipart/form-data; boundary=x' }, body: '--x\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\n\r\nhello\r\n--x--\r\n', raw: true });
  expect(r.status).toBeGreaterThanOrEqual(400); expect(r.status).toBeLessThan(500);
  expect((await s1.results()).length).toBe(0);
  await L.narrate(page, 'TC-G2-6 · multipart ไฟล์ที่ /api/batches', ['POST multipart/form-data (ไฟล์ a.txt) -> ' + r.status, 'ผลของ staff1 = 0 รายการ']);
});

test('TC-G3-1 · ชุดด่วน 4 และ 5 รับ data-urgent=true · ปกติ 6 รับ data-urgent=false (G3 V8)', async ({ page }) => {
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(4, (i) => `ด่วนสี่ ${i}`), { urgent: true });
  await expect(page.getByTestId('submit-ok')).toContainText('4');
  await L.sendUI(page, L.lines(5, (i) => `ด่วนห้า ${i}`), { urgent: true });
  await expect(page.getByTestId('submit-ok')).toContainText('5');
  await L.sendUI(page, L.lines(6, (i) => `ปกติหก ${i}`), { urgent: false });
  await expect(page.getByTestId('submit-ok')).toContainText('6');
  await L.openResults(page); await L.waitRows(page, 15);
  const rows = await L.rowsInfo(page);
  expect(rows.filter((r) => r.urgent).length).toBe(9);
  expect(rows.filter((r) => !r.urgent).length).toBe(6);
  expect(rows.filter((r) => r.urgent).every((r) => r.text.startsWith('ด่วน'))).toBeTruthy();
});

test('TC-G3-2 · ชุดด่วน 6 ปฏิเสธทั้งชุด ไม่บันทึกรายการใด (G3 FR-05 V8)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(6, (i) => `ด่วนหก ${i}`), { urgent: true });
  await expectRejected(page, s1, 0);
  await L.openResults(page); await page.waitForTimeout(1500);
  expect(await page.getByTestId('result-row').count()).toBe(0);
});
