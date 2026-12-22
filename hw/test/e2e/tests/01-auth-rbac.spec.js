// CH-1 · FR-01 FR-02 FR-03 FR-19 FR-20 FR-21 · G12 · V1 V14
const { test, expect, L } = require('../base');

test('TC-AUTH-1 · เข้าสู่ระบบ 4 บัญชีผ่าน UI ได้หน้าแรกตามบทบาท (V1)', async ({ page }) => {
  const home = { staff1: '/submit', staff2: '/submit', reviewer1: '/results', admin1: '/telemetry' };
  for (const u of Object.keys(home)) {
    await L.switchUser(page, u);
    await expect(page.getByTestId('build-stamp')).toBeVisible();
    expect(new URL(page.url()).pathname, `${u} หน้าแรก`).toBe(home[u]);
    await page.waitForTimeout(500);
  }
});

test('TC-AUTH-2 · รหัสผ่านผิดเข้าไม่ได้ แสดง login-error (FR-01)', async ({ page, context }) => {
  await L.loginUI(page, 'staff1', 'wrong-password');
  await expect(page.getByTestId('login-error')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/login');
  await page.goto(L.BASE + '/results');
  expect(new URL(page.url()).pathname).toBe('/login');
  expect((await L.apiLogin('staff1', 'bad')).status).toBe(401);
  expect((await L.apiLogin('nobody')).status).toBe(401);
});

test('TC-RBAC-1 · staff2 ไม่เห็นรายการของ U1 ทั้ง UI และ API (G12 NFR-15 V14)', async ({ page }) => {
  const s1 = await L.as('staff1'); const s2 = await L.as('staff2');
  await s1.submit('[[neg:90]] ความลับของทีมหนึ่ง');
  await s2.submit('[[pos:90]] ข้อมูลทีมสองเท่านั้น');
  await L.settle(await L.as('reviewer1'), 2, 20000);
  await L.loginOk(page, 'staff2');
  await L.openResults(page); await L.waitRows(page, 1);
  const rows = await L.rowsInfo(page);
  expect(rows.length).toBe(1);
  expect(rows[0].unit).toBe('U2');
  await expect(page.locator('body')).not.toContainText('ความลับของทีมหนึ่ง');
  const api = await s2.results();
  expect(api.every((i) => i.unit === 'U2') && api.length === 1).toBeTruthy();
  expect(JSON.stringify(api)).not.toContain('ความลับ');
  const a1 = await s1.results();   // QA-04 ฝั่ง staff1 (D-G12-2): ต้องมีของตัวเองและไม่มีของ U2
  expect(a1.length === 1 && a1.every((i) => i.unit === 'U1')).toBeTruthy();
  expect(JSON.stringify(a1)).not.toContain('ข้อมูลทีมสองเท่านั้น');
  await L.switchUser(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 1);
  await expect(page.locator('body')).not.toContainText('ข้อมูลทีมสองเท่านั้น');
});

test('TC-RBAC-2 · admin1 เข้า /submit /results /report ไม่ได้ ส่งงาน/แก้ผลไม่ได้ (G12 V14)', async ({ page }) => {
  const ad = await L.as('admin1'); const s1 = await L.as('staff1');
  await s1.submit('[[neg:90]] ให้แอดมินลองแก้');
  const it = (await L.settle(await L.as('reviewer1'), 1, 15000))[0];
  await L.loginOk(page, 'admin1');
  for (const p of ['/submit', '/results', '/report']) {
    const r = await page.goto(L.BASE + p);
    const path = new URL(page.url()).pathname;
    expect(path === '/login' || r.status() === 403, `admin ${p} -> ${path} ${r.status()}`).toBeTruthy();
  }
  expect((await ad.submit('แอดมินส่งงาน')).status).toBe(403);
  expect((await ad.override(it.id, 'OK', '1234567890')).status).toBe(403);
  expect((await ad.get('/api/results')).status).toBe(403);
  expect((await ad.get('/api/report')).status).toBe(403);
  const now = (await (await L.as('reviewer1')).results()).find((i) => i.id === it.id);
  expect(now.status).toBe('ALERT');
  await page.goto(L.BASE + '/telemetry');
  await expect(page.getByTestId('telemetry-pending')).toBeVisible();
});

test('TC-RBAC-3 · staff1 เข้า /telemetry /report ไม่ได้ · reviewer เข้า /submit /telemetry ไม่ได้ (G12 V14)', async ({ page }) => {
  const check = async (user, paths) => {
    await L.switchUser(page, user);
    for (const p of paths) {
      const r = await page.goto(L.BASE + p);
      const path = new URL(page.url()).pathname;
      expect(path === '/login' || r.status() === 403, `${user} ${p} -> ${path} ${r.status()}`).toBeTruthy();
    }
  };
  await check('staff1', ['/telemetry', '/report']);
  await check('reviewer1', ['/submit', '/telemetry']);
  const s1 = await L.as('staff1'); const rv = await L.as('reviewer1');
  expect((await s1.get('/api/telemetry')).status).toBe(403);
  expect((await s1.get('/api/report')).status).toBe(403);
  expect((await s1.get('/api/report/csv')).status).toBe(403);
  expect((await rv.submit('ผู้ตรวจส่งงาน')).status).toBe(403);
  expect((await rv.get('/api/telemetry')).status).toBe(403);
  expect((await L.http('GET', '/api/results')).status).toBe(401);
  await L.narrate(page, 'TC-RBAC-3 · API ของผู้ไม่มีสิทธิ์', ['staff1 GET /api/telemetry -> 403', 'staff1 GET /api/report -> 403', 'staff1 GET /api/report/csv -> 403', 'reviewer1 POST /api/batches -> 403', 'reviewer1 GET /api/telemetry -> 403', 'ไม่ล็อกอิน GET /api/results -> 401']);
});

test('TC-RBAC-4 · reviewer เห็น U1+U2 และมี override-open · staff ไม่มี (G12 FR-15)', async ({ page }) => {
  const s1 = await L.as('staff1'); const s2 = await L.as('staff2'); const rv = await L.as('reviewer1');
  await s1.submit('[[pos:90]] ทีมหนึ่งโอเค'); await s2.submit('[[pos:90]] ทีมสองโอเค');
  await L.settle(rv, 2, 20000);
  await L.loginOk(page, 'reviewer1'); await L.openResults(page); await L.waitRows(page, 2);
  expect(new Set((await L.rowsInfo(page)).map((r) => r.unit))).toEqual(new Set(['U1', 'U2']));
  expect(await page.getByTestId('override-open').count()).toBe(2);
  await L.switchUser(page, 'staff1'); await L.openResults(page); await L.waitRows(page, 1);
  expect(await page.getByTestId('override-open').count()).toBe(0);
  expect((await s1.override((await s1.results())[0].id, 'WARN', '1234567890')).status).toBe(403);
});

test('TC-UI-1 · /submit มี submit-text/urgent/send ไม่มีช่องไฟล์ · ทุกหน้ามี build-stamp (FR-03 FR-19)', async ({ page }) => {
  const plan = { staff1: ['/submit', '/results'], reviewer1: ['/results', '/report'], admin1: ['/telemetry'] };
  for (const [u, paths] of Object.entries(plan)) {
    await L.switchUser(page, u);
    for (const p of paths) {
      await page.goto(L.BASE + p);
      const t = await page.getByTestId('build-stamp').textContent();
      expect(t, `${u} ${p}`).toContain('hw-40b-0f4bd9');
      expect(t).toContain('mock');
      expect(t).toMatch(/hw-40b-0f4bd9\s*·\s*mock\s*·\s*[0-9a-zA-Z]+\s*·\s*\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/);   // QA-28 tag · mode · commit สั้น · เวลา UTC
    }
  }
  await page.context().clearCookies();
  await page.goto(L.BASE + '/login');
  await expect(page.getByTestId('build-stamp')).toContainText('hw-40b-0f4bd9');
  expect(await page.getByTestId('build-stamp').textContent()).toMatch(/·\s*[0-9a-zA-Z]+\s*·\s*\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/);
  await L.loginOk(page, 'staff1'); await page.goto(L.BASE + '/submit');
  for (const id of ['submit-text', 'submit-urgent', 'submit-send']) await expect(page.getByTestId(id)).toBeVisible();
  expect(await page.locator('input[type=file]').count()).toBe(0);
});

test('TC-API-1 · /api/health 200 {"status":"ok"} · test API ต้องมี X-Test-Key (FR-20 FR-21)', async ({ page }) => {
  const h = await L.http('GET', '/api/health');
  expect(h.status).toBe(200); expect(h.data).toEqual({ status: 'ok' });
  expect((await L.http('POST', '/api/test/reset', { body: {} })).status).toBe(403);
  expect((await L.http('POST', '/api/test/reset', { headers: { 'X-Test-Key': 'wrong' }, body: {} })).status).toBe(403);
  expect((await L.http('POST', '/api/test/dispatcher', { body: { paused: true } })).status).toBe(403);
  expect((await L.testApi('/api/test/dispatcher', { paused: false })).status).toBe(200);
  await L.narrate(page, 'TC-API-1 · health และ test API', ['GET /api/health -> 200 {"status":"ok"}', 'POST /api/test/reset (ไม่มี key) -> 403', 'POST /api/test/reset (key ผิด) -> 403', 'POST /api/test/dispatcher (ไม่มี key) -> 403', 'POST /api/test/dispatcher (key ถูก) -> 200']);
});

test('TC-API-2 · reset ล้างรายการ+รายงาน คงบัญชี ตั้ง seq กลับ 0 และเปิด Dispatcher (FR-20)', async ({ page }) => {
  const s1 = await L.as('staff1');
  await s1.submit(L.lines(3, (i) => `ก่อนรีเซ็ต ${i}`));
  await L.settle(s1, 3, 20000);
  await L.pause(true);
  await s1.submit('ค้างตอนหยุด');
  expect((await L.testApi('/api/test/reset', {})).status).toBe(200);
  expect((await s1.results()).length).toBe(0);
  const rep = (await (await L.as('reviewer1')).get('/api/report')).data;
  expect(rep.rows.every((r) => r.total === 0)).toBeTruthy();
  expect((await L.apiLogin('staff1')).status).toBe(200);
  await s1.submit(L.lines(2, (i) => `หลังรีเซ็ต ${i}`));
  const it = await L.settle(s1, 2, 20000);
  expect(it).toBeTruthy();   // Dispatcher ถูกตั้งเป็นทำงานโดย reset
  expect(it.map((i) => i.seq).sort()).toEqual([1, 2]);
  await L.narrate(page, 'TC-API-2 · test/reset', ['ส่ง 3 รายการ → ผลครบ', 'หยุด Dispatcher + ส่ง 1 รายการค้าง', 'POST /api/test/reset -> 200', 'ผลของ staff1 = 0 · report ทุกทีม total 0 · login ยังได้', 'ส่ง 2 รายการ → จบทั้งคู่ (Dispatcher เปิด) · seq = 1,2']);
});
