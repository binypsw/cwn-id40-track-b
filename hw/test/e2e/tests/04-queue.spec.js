// CH-3 · FR-06 FR-07 FR-08 FR-11 FR-12 FR-14 FR-23 · G4 G5 G6 · V9 V10 V11
const { test, expect, L } = require('../base');

const kind = (rows) => [...rows].sort((a, b) => a.seq - b.seq).map((r) => (r.urgent ? 'U' : 'N')).join('');
async function runOrder(page, plan) {   // plan: [[count, urgent, tag]...] ส่งขณะ Dispatcher หยุด แล้วเปิด
  const s1 = await L.as('staff1');
  await L.pause(true);
  for (const [n, urgent, tag] of plan) expect((await s1.submit(L.lines(n, (i) => `${tag} ${i}`), urgent)).status).toBe(201);
  const total = plan.reduce((a, p) => a + p[0], 0);
  await L.loginOk(page, 'staff1'); await L.openResults(page);
  await expect(page.getByTestId('result-row')).toHaveCount(total);
  await L.pause(false);
  await L.waitRows(page, total, 40000);
  return L.rowsInfo(page);
}

test('TC-Q-1 · Dispatcher หยุด: รายการรอคิว (ยังไม่มี seq attempts=0) → เปิดแล้วจบครบ (FR-07 FR-08)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.pause(true);
  await s1.submit(L.lines(3, (i) => `รอคิว ${i}`));
  await L.loginOk(page, 'staff1'); await L.openResults(page);
  await expect(page.getByTestId('result-row')).toHaveCount(3);
  await page.waitForTimeout(2500);
  let rows = await L.rowsInfo(page);
  expect(rows.every((r) => !L.FINAL.includes(r.status)), JSON.stringify(rows.map((r) => r.status))).toBeTruthy();
  expect(rows.every((r) => r.status === 'QUEUED'), JSON.stringify(rows.map((r) => r.status))).toBeTruthy();   // QA-12 สถานะต้องเป็น QUEUED พอดี
  expect(rows.every((r) => r.seq === null && r.attempts === 0)).toBeTruthy();
  await L.pause(false);
  await L.waitRows(page, 3, 20000);
  rows = await L.rowsInfo(page);
  expect(rows.map((r) => r.seq).sort()).toEqual([1, 2, 3]);
});

test('TC-G4-1 · ปกติ 10 + ด่วน 5 + ด่วน 5: ด่วนไม่ติดกันเกิน 4 ขณะมีปกติรอ และด่วนทุกตัวก่อนปกติตัวที่ 3 (G4 V9)', async ({ page }) => {
  const rows = await runOrder(page, [[10, false, 'ปกติ'], [5, true, 'ด่วนแรก'], [5, true, 'ด่วนสอง']]);
  const by = [...rows].sort((a, b) => a.seq - b.seq);
  expect(by.map((r) => r.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  let run = 0;
  by.forEach((r, i) => {
    if (r.urgent) { run++; if (by.slice(i + 1).some((x) => !x.urgent)) expect(run, `ด่วนติดกัน ณ seq ${r.seq}`).toBeLessThanOrEqual(4); } else run = 0;
  });
  const normals = by.filter((r) => !r.urgent);
  expect(Math.max(...by.filter((r) => r.urgent).map((r) => r.seq))).toBeLessThan(normals[2].seq);
  expect(kind(rows)).toBe('UUUUNUUUUNUUNNNNNNNN');
});

test('TC-G4-2 · ด่วนติดกัน 3 แล้วมีปกติรอ → ตัวถัดไปเป็นด่วนได้ (G4)', async ({ page }) => {
  const rows = await runOrder(page, [[2, false, 'ปกติสอง'], [4, true, 'ด่วนสี่']]);
  expect(kind(rows)).toBe('UUUUNN');
});

test('TC-G4-3 · ด่วนติดกัน 4 แล้วมีปกติรอ → ตัวถัดไปต้องเป็นปกติ (G4)', async ({ page }) => {
  const rows = await runOrder(page, [[2, false, 'ปกติสอง'], [5, true, 'ด่วนห้า']]);
  expect(kind(rows)).toBe('UUUUNUN');
});

test('TC-G4-4 · ไม่มีปกติรอ → ด่วน 5 หยิบต่อเนื่อง seq 1-5 (G4)', async ({ page }) => {
  const rows = await runOrder(page, [[5, true, 'ด่วนล้วน']]);
  expect(kind(rows)).toBe('UUUUU');
  expect(rows.map((r) => r.seq).sort()).toEqual([1, 2, 3, 4, 5]);
});

test('TC-G4-5 · กลุ่มเดียวกันเรียงตามเวลารับ (FIFO) ทั้งปกติและด่วน (G4)', async ({ page }) => {
  const rows = await runOrder(page, [[3, false, 'ปกติA'], [3, true, 'ด่วนA'], [3, false, 'ปกติB'], [2, true, 'ด่วนB']]);
  const by = [...rows].sort((a, b) => a.seq - b.seq);
  expect(by.filter((r) => r.urgent).map((r) => r.text)).toEqual(['ด่วนA 0', 'ด่วนA 1', 'ด่วนA 2', 'ด่วนB 0', 'ด่วนB 1']);
  expect(by.filter((r) => !r.urgent).map((r) => r.text)).toEqual(['ปกติA 0', 'ปกติA 1', 'ปกติA 2', 'ปกติB 0', 'ปกติB 1', 'ปกติB 2']);
});

test('TC-G5-1 · fail2: ล้มเหลว 2 ครั้งแล้วสำเร็จครั้งที่ 3 → ผลปกติ attempts=3 (G5 V10 FR-12)', async ({ page }) => {
  await L.loginOk(page, 'staff1');
  const r = await L.statusOf(page, '[[neg:90]] ส่งช้า fail2');
  expect(r.status).toBe('ALERT'); expect(r.attempts).toBe(3);
  expect(r.label).toBe('neg'); expect(r.conf).toBe('90');
});

test('TC-G5-2 · poison: ล้มเหลวครบ 3 → ERROR attempts=3 ไม่มีคำตอบ (G5 FR-11 V10)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  const r = await L.statusOf(page, '[[neg:90]] ส่งช้า poison');
  expect(r.status).toBe('ERROR'); expect(r.attempts).toBe(3);
  expect(r.label).toBe(''); expect(r.conf).toBe('');
  await page.waitForTimeout(4000);   // ต้องไม่มีครั้งที่ 4
  const it = (await s1.results())[0];
  expect(it.attempts).toBe(3); expect(it.status).toBe('ERROR');
  expect(it.label).toBeNull();
});

test('TC-G5-3 · ชุดผสม fail2 + poison + ปกติ 5: รายการอื่นได้ผลครบ attempts=1 (G5 V10 D-G5-3)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await s1.submit(['[[neg:90]] ส่งช้า fail2', '[[neg:90]] ส่งช้า poison', ...Array.from({ length: 5 }, (_, i) => `ปกติธรรมดา ${i}`)].join('\n'));
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 7, 40000);
  const rows = await L.rowsInfo(page);
  expect(rows.filter((r) => !/fail2|poison/.test(r.text)).every((r) => r.status === 'OK' && r.attempts === 1)).toBeTruthy();
  expect(rows.find((r) => r.text.includes('poison')).status).toBe('ERROR');
  expect(rows.find((r) => r.text.includes('fail2')).attempts).toBe(3);
  expect(rows.find((r) => r.text.includes('fail2')).status).toBe('ALERT');   // QA-21 ผลสุดท้ายของ fail2
  expect(Math.max(...rows.map((r) => r.attempts))).toBeLessThanOrEqual(3);
});

test('TC-G5-4 · ส่งรายการ ERROR ใหม่ได้เป็นรายการใหม่ (G5 FR-23)', async ({ page }) => {
  await L.loginOk(page, 'staff1');
  const r = await L.statusOf(page, '[[neg:90]] ส่งช้า poison');
  expect(r.status).toBe('ERROR');
  await page.getByTestId('resubmit').click();       // ปุ่มส่งใหม่ในแถว ERROR
  await expect(page.getByTestId('result-row')).toHaveCount(2);
  // ส่งข้อความเดิมซ้ำทาง /submit ก็ต้องรับเป็นรายการใหม่
  await L.sendUI(page, '[[neg:90]] ส่งช้า poison');
  await expect(page.getByTestId('submit-ok')).toBeVisible();
  await L.openResults(page);
  await L.waitRows(page, 3, 30000);
  const all = await L.rowsInfo(page);
  expect(all.length).toBe(3);
  // QA-22 รายการใหม่ต้องเป็นคนละ id · ข้อความเดิมเป๊ะ · attempts นับใหม่ (ไม่สืบทอดจากแถวเดิม) · แถวต้นฉบับยัง ERROR
  const s1 = await L.as('staff1');
  const items = await s1.results();
  expect(new Set(items.map((i) => i.id)).size).toBe(3);
  expect(new Set(all.map((r) => r.text)).size).toBe(1);
  expect(new Set(all.map((r) => r.requestId)).size).toBe(3);
  expect(all.every((r) => r.status === 'ERROR' && r.attempts === 3 && r.original === 'ERROR')).toBeTruthy();
});

async function fillTo(P) { await L.pause(true); await L.fillNormal(await L.as('staff1'), P); }

test('TC-G6-1 · P=180 ส่ง 19 (P+n=199) รับ (G6 V11)', async ({ page }) => {
  await fillTo(180);
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(19, (i) => `ถึงหนึ่งร้อยเก้าสิบเก้า ${i}`));
  await expect(page.getByTestId('submit-ok')).toContainText('19');
  expect((await (await L.as('staff1')).results()).length).toBe(199);
});

test('TC-G6-2 · P=170 ส่ง 30 (P+n=200) รับ · telemetry-pending = 200 (G6 FR-18)', async ({ page }) => {
  await fillTo(170);
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(30, (i) => `ครบสองร้อย ${i}`));
  await expect(page.getByTestId('submit-ok')).toContainText('30');
  await L.switchUser(page, 'admin1'); await page.goto(L.BASE + '/telemetry');
  await expect(page.getByTestId('telemetry-pending')).toHaveText('200');
});

test('TC-G6-3 · P=200 ส่ง 1 (201) → 429 Retry-After 60 · submit-error · ไม่บันทึก (G6 V11 FR-06)', async ({ page }) => {
  await fillTo(200);
  const s1 = await L.as('staff1');
  const api = await s1.submit('เกินหนึ่ง');
  expect(api.status).toBe(429); expect(api.headers.get('retry-after')).toBe('60');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, 'เกินหนึ่งทาง UI');
  await expect(page.getByTestId('submit-error')).toBeVisible();
  expect((await s1.results()).length).toBe(200);
});

test('TC-G6-4 · P=180 ส่ง 30 (210) → 429 Retry-After 120 ไม่บันทึกอะไร (G6)', async ({ page }) => {
  await fillTo(180);
  const s2 = await L.as('staff2');
  const r = await s2.submit(L.lines(30, (i) => `เกิน ${i}`));
  expect(r.status).toBe(429); expect(r.headers.get('retry-after')).toBe('120');
  expect((await s2.results()).length).toBe(0);
  await L.loginOk(page, 'staff2'); await L.sendUI(page, L.lines(30, (i) => `เกินทาง UI ${i}`));
  await expect(page.getByTestId('submit-error')).toContainText('120');
});

test('TC-G6-5 · สูตร Retry-After: P+n=208 → 60 · 209 → 120 · 217 → 180 (G6)', async ({ page }) => {
  await fillTo(200);
  const s2 = await L.as('staff2');
  const ra = async (n) => { const r = await s2.submit(L.lines(n, (i) => `สูตร ${n}-${i}`)); expect(r.status).toBe(429); return r.headers.get('retry-after'); };
  expect(await ra(8)).toBe('60');
  expect(await ra(9)).toBe('120');
  expect(await ra(17)).toBe('180');
  expect(await ra(16)).toBe('120');
  await L.narrate(page, 'TC-G6-5 · สูตร Retry-After', ['P=200 · ส่ง 8 (208) -> 429 Retry-After 60', 'P=200 · ส่ง 9 (209) -> 429 Retry-After 120', 'P=200 · ส่ง 17 (217) -> 429 Retry-After 180', 'P=200 · ส่ง 16 (216) -> 429 Retry-After 120']);
});

test('TC-G6-6 · P=200 ชุดด่วน 5 ยังรับ · ปกติ 1 ยัง 429 แม้มีด่วนค้าง (G6 V11)', async ({ page }) => {
  await fillTo(200);
  const s1 = await L.as('staff1');
  await L.loginOk(page, 'staff1');
  await L.sendUI(page, L.lines(5, (i) => `ด่วนข้ามเพดาน ${i}`), { urgent: true });
  await expect(page.getByTestId('submit-ok')).toContainText('5');
  expect((await s1.results()).length).toBe(205);
  const r = await s1.submit('ปกติหนึ่งตัวหลังมีด่วนค้าง');
  expect(r.status).toBe(429); expect(r.headers.get('retry-after')).toBe('60');
});

test('TC-G6-7 · หลังคิวระบาย (เปิด Dispatcher) ส่งปกติได้อีก (G6 FR-06)', async ({ page }) => {
  await fillTo(200);
  const s1 = await L.as('staff1');
  expect((await s1.submit('ตอนเต็ม')).status).toBe(429);
  await L.pause(false);
  const ad = await L.as('admin1');
  expect(await L.waitFor(async () => (await ad.get('/api/telemetry')).data.pending === 0, 90000, 1000)).toBeTruthy();
  expect((await s1.submit('หลังระบายคิว')).status).toBe(201);
  await L.switchUser(page, 'admin1'); await page.goto(L.BASE + '/telemetry');
  await expect(page.getByTestId('telemetry-pending')).toBeVisible();
  await L.narrate(page, 'TC-G6-7 · คิวระบายแล้วส่งได้อีก', ['P=200 ส่ง 1 -> 429', 'เปิด Dispatcher → pending = 0', 'ส่ง 1 -> 201']);
});

test('TC-RES-1 · /results หน้าเดียวไม่แบ่งหน้า แสดง ≥ 300 แถว ใหม่อยู่บน (FR-14)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await L.fillNormal(s1, 150, 'รอบแรก');
  await L.settle(s1, 150, 60000);
  await L.fillNormal(s1, 150, 'รอบสอง');
  await L.settle(s1, 300, 90000);
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 300, 30000);
  const rows = await L.rowsInfo(page);
  expect(rows.length).toBe(300);   // QA-26 หลัง reset ส่งครบ 300 พอดี
  expect(new Set(rows.map((r) => r.text)).size).toBe(300);
  expect(await page.getByRole('link', { name: /ถัดไป|next|หน้า/i }).count()).toBe(0);
  const idxFirstNew = rows.findIndex((r) => r.text.startsWith('รอบสอง'));
  const idxLastOld = rows.map((r) => r.text.startsWith('รอบแรก')).lastIndexOf(false);
  expect(rows[0].text.startsWith('รอบสอง')).toBeTruthy();
  expect(rows[299].text.startsWith('รอบแรก')).toBeTruthy();
  void idxFirstNew; void idxLastOld;
  expect(rows.slice(0, 150).every((r) => r.text.startsWith('รอบสอง'))).toBeTruthy();
  // QA-26 ลำดับใหม่→เก่าครบทุกแถว = ย้อนลำดับการรับ (ชุดละ 30 ตาม fillNormal: ข้อความ `${tag} ${k}-${i}`)
  const submitted = [];
  for (const tag of ['รอบแรก', 'รอบสอง']) for (let k = 0; k < 5; k++) for (let i = 0; i < 30; i++) submitted.push(`${tag} ${k}-${i}`);
  expect(rows.map((r) => r.text)).toEqual(submitted.reverse());
});
