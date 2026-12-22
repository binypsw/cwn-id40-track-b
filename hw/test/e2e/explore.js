// สำรวจเชิงสำรวจ (D1): รันใน docker แล้วพิมพ์สิ่งที่พบจริงเป็น JSON  ·  node explore.js > /out/exploration-raw.json
const { chromium } = require('@playwright/test');
const L = require('./lib');
const obs = [];
const note = (charter, what, found) => { obs.push({ charter, what, found }); console.error(`[${charter}] ${what} => ${JSON.stringify(found).slice(0, 300)}`); };

(async () => {
  const browser = await chromium.launch();
  await L.reset();
  const s1 = await L.as('staff1'); const s2 = await L.as('staff2'); const rv = await L.as('reviewer1'); const ad = await L.as('admin1');

  // ---------- CH-1 ----------
  {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await L.loginUI(page, 'staff1', 'wrong-pass');
    await page.getByTestId('login-error').waitFor({ timeout: 8000 }).catch(() => {});
    note('CH-1', 'รหัสผิด', { url: page.url(), error: await page.getByTestId('login-error').textContent().catch(() => null), cookies: (await ctx.cookies()).map((c) => c.name) });
    await L.loginOk(page, 'staff1');
    note('CH-1', 'staff1 login แล้วไปที่', page.url());
    for (const p of ['/submit', '/results', '/report', '/telemetry']) {
      await page.goto(L.BASE + p);
      note('CH-1', `staff1 เปิด ${p}`, { url: page.url(), stamp: await page.getByTestId('build-stamp').textContent().catch(() => null), hasFileInput: await page.locator('input[type=file]').count() });
    }
    await ctx.close();
    for (const [u, o] of [['admin1', ad], ['reviewer1', rv]]) {
      const c2 = await browser.newContext(); const p2 = await c2.newPage();
      await L.loginOk(p2, u);
      const first = p2.url();
      const seen = {};
      for (const p of ['/submit', '/results', '/report', '/telemetry']) { const r = await p2.goto(L.BASE + p); seen[p] = { status: r.status(), final: new URL(p2.url()).pathname }; }
      note('CH-1', `${u} หน้าแรกหลัง login=${first} และผลเปิดแต่ละหน้า`, seen);
      await c2.close();
    }
    const unauth = {};
    for (const p of ['/api/results', '/api/report', '/api/telemetry', '/api/report/csv', '/api/me']) unauth[p] = (await L.http('GET', p)).status;
    note('CH-1', 'API ไม่ล็อกอิน', unauth);
    note('CH-1', 'test API ไม่มี key / key ผิด', { noKey: (await L.http('POST', '/api/test/reset', { body: {} })).status, wrongKey: (await L.http('POST', '/api/test/reset', { headers: { 'X-Test-Key': 'x' }, body: {} })).status });
    note('CH-1', 'staff ยิง override ตรง / admin ยิง batches', { staffOverride: (await s1.override('00000000-0000-0000-0000-000000000000', 'OK', '1234567890')).status, adminBatch: (await ad.submit('ทดสอบ admin')).status });
  }

  // ---------- CH-2 ----------
  {
    await L.pause(true);
    const tryIt = async (name, text, urgent = false) => {
      const before = (await s1.results()).length;
      const r = await s1.submit(text, urgent);
      const after = (await s1.results()).length;
      note('CH-2', name, { status: r.status, body: r.data && (r.data.error || r.data), added: after - before });
    };
    await tryIt('ว่าง', '');
    await tryIt('1 บรรทัด', 'ข้อความเดียว');
    await tryIt('30 บรรทัด', L.lines(30, (i) => `สามสิบ ${i}`));
    await tryIt('31 บรรทัด', L.lines(31, (i) => `สามสิบเอ็ด ${i}`));
    await tryIt('500 ตัวอักษร', 'ก'.repeat(500));
    await tryIt('501 ตัวอักษร', 'ก'.repeat(501));
    await tryIt('[[neg:90]] + 500', '[[neg:90]] ' + 'ก'.repeat(500));
    await tryIt('[[neg:90]] + 501', '[[neg:90]] ' + 'ก'.repeat(501));
    await tryIt('ช่องว่าง 10 รอบ 500', '     ' + 'ก'.repeat(500) + '     ');
    await tryIt('5 ดี + ว่างกลาง', 'หนึ่งสอง\nสามสี่ห้า\n\nหกเจ็ดแปด\nเก้าสิบ');
    await tryIt('ช่องว่างล้วน', '   ');
    await tryIt('5 บรรทัด + \\n ท้าย 1 ตัว', L.lines(5, (i) => `ท้าย ${i}`) + '\n');
    await tryIt('5 บรรทัด + \\n\\n ท้าย 2 ตัว', L.lines(5, (i) => `ท้ายสอง ${i}`) + '\n\n');
    await tryIt('CRLF 3 บรรทัด', 'หนึ่งสอง\r\nสามสี่ห้า\r\nหกเจ็ดแปด');
    await tryIt('ด่วน 4', L.lines(4, (i) => `ด่วน ${i}`), true);
    await tryIt('ด่วน 5', L.lines(5, (i) => `ด่วนห้า ${i}`), true);
    await tryIt('ด่วน 6', L.lines(6, (i) => `ด่วนหก ${i}`), true);
    await tryIt('ปกติ 6', L.lines(6, (i) => `ปกติหก ${i}`));
    const mp = await L.http('POST', '/api/batches', { cookie: s1.cookie, headers: { 'Content-Type': 'multipart/form-data; boundary=x' }, body: '--x\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\n\r\nhello\r\n--x--\r\n', raw: true });
    note('CH-2', 'multipart', { status: mp.status });
    await L.pause(false);
    await L.settle(s1, 1, 30000);
    await L.sleep(2000);
    const done = await s1.results();
    note('CH-2', 'รายการ 500 ตัวอักษรได้สถานะ', done.filter((i) => i.length === 500).map((i) => ({ head: i.text.slice(0, 11), len: i.length, status: i.status })));
    note('CH-2', 'ฟิลด์ที่ API /api/results ส่งกลับ', Object.keys(done[0] || {}));
    await L.reset();
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await L.loginOk(page, 'staff1');
    await L.sendUI(page, 'ดี\n55\nดีๆ\n[[q:90]] ?!\n[[neg:70]] แย');
    await page.getByTestId('submit-ok').waitFor();
    await L.openResults(page); await L.waitRows(page, 5);
    note('CH-2', 'ข้อความสั้นผ่าน UI', (await L.rowsInfo(page)).map((r) => [r.text, r.status]));
    await L.sendUI(page, 'ก'.repeat(501));
    await page.getByTestId('submit-error').waitFor();
    note('CH-2', 'UI 501 ตัวอักษร submit-error', await page.getByTestId('submit-error').textContent());
    await ctx.close();
  }

  // ---------- CH-3 ----------
  {
    await L.reset(); await L.pause(true);
    await s1.submit(L.lines(3, (i) => `รอคิว ${i}`));
    const q = await s1.results();
    note('CH-3', 'แถวขณะ Dispatcher หยุด', q.map((i) => ({ status: i.status, state: i.state, seq: i.seq, attempts: i.attempts })));
    await L.pause(false); await L.settle(s1, 3, 20000);
    await L.reset(); await L.pause(true);
    await s1.submit(L.lines(10, (i) => `ปกติ ${i}`));
    await s1.submit(L.lines(5, (i) => `ด่วนแรก ${i}`), true);
    await s1.submit(L.lines(5, (i) => `ด่วนสอง ${i}`), true);
    await L.pause(false);
    const it = await L.settle(s1, 20, 40000);
    note('CH-3', 'ลำดับหยิบ (U=ด่วน N=ปกติ) ปกติ10+ด่วน5+5', it && [...it].sort((a, b) => a.seq - b.seq).map((i) => (i.urgent ? 'U' : 'N')).join(''));
    await L.reset();
    await s1.submit(['[[neg:90]] ส่งช้า fail2', '[[neg:90]] ส่งช้า poison', 'ปกติหนึ่ง', 'ปกติสอง'].join('\n'));
    const g5 = await L.settle(s1, 4, 40000);
    note('CH-3', 'fail2/poison', g5 && g5.map((i) => ({ t: i.text.slice(-6), status: i.status, attempts: i.attempts, label: i.label, conf: i.conf_pct, seq: i.seq })));
    await L.sleep(4000);
    note('CH-3', 'attempts หลังรอเพิ่ม 4 วินาที', (await s1.results()).map((i) => i.attempts));
    // เพดาน
    await L.reset(); await L.pause(true);
    await L.fillNormal(s1, 170);
    const out = [];
    for (const n of [30, 30]) { const r = await s1.submit(L.lines(n, (i) => `ขอบ ${n}-${i}-${Date.now()}`)); out.push({ n, status: r.status, ra: r.headers.get('retry-after') }); }
    note('CH-3', 'P=170 ส่ง 30 แล้วส่ง 30 อีก', out);
    const r1 = await s1.submit('หนึ่งตัวเกิน'); note('CH-3', 'P=200 ส่ง 1', { status: r1.status, ra: r1.headers.get('retry-after') });
    const ru = await s2.submit(L.lines(5, (i) => `ด่วนเกิน ${i}`), true); note('CH-3', 'P=200 ด่วน 5', ru.status);
    note('CH-3', 'telemetry pending', (await ad.get('/api/telemetry')).data);
    await L.pause(false);
    await L.waitFor(async () => (await ad.get('/api/telemetry')).data.pending === 0, 60000, 1000);
    await L.reset();
  }

  // ---------- CH-4 ----------
  {
    await L.reset();
    await s1.submit(['[[pos:90]] ดีมาก', '[[neg:90]] แย่มาก'].join('\n'));
    const it = await L.settle(rv, 2, 20000);
    const tgt = it.find((i) => i.text.includes('แย่'));
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await L.loginOk(page, 'reviewer1'); await L.openResults(page);
    note('CH-4', 'reviewer เห็นปุ่ม override-open กี่ปุ่ม', await page.getByTestId('override-open').count());
    await page.locator('[data-testid="result-row"]', { hasText: 'แย่มาก' }).getByTestId('override-open').click();
    await page.getByTestId('override-reason').fill('123456789');
    await page.getByTestId('override-submit').click();
    note('CH-4', 'เหตุผล 9 ตัว', { error: await page.getByTestId('override-error').textContent().catch(() => null), status: (await L.rowsInfo(page)).find((r) => r.text.includes('แย่')).status });
    await page.getByTestId('override-reason').fill('ประชดค่ะ'); await page.getByTestId('override-submit').click();
    note('CH-4', 'ประชดค่ะ (8 code point)', await page.getByTestId('override-error').textContent().catch(() => null));
    await page.getByTestId('override-reason').fill('1234567890'); await page.getByTestId('override-submit').click();
    await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="result-row"]')].some((r) => r.dataset.status === 'OK' && r.dataset.originalStatus === 'ALERT'), null, { timeout: 8000 }).catch(() => {});
    note('CH-4', 'เหตุผล 10 ตัว', (await L.rowsInfo(page)).map((r) => [r.text, r.status, r.original]));
    await page.goto(L.BASE + '/report');
    note('CH-4', 'report-date ค่าเริ่มต้น', await page.getByTestId('report-date').inputValue());
    await page.waitForSelector('[data-testid="report-row"]');
    note('CH-4', 'report-row', await page.$$eval('[data-testid="report-row"]', (rs) => rs.map((r) => ({ ...r.dataset }))));
    const dl = page.waitForEvent('download'); await page.getByTestId('report-export-csv').click(); const d = await dl;
    const fs = require('fs'); const pth = await d.path();
    note('CH-4', 'CSV', { file: d.suggestedFilename(), content: fs.readFileSync(pth, 'utf8') });
    await ctx.close();
    const c3 = await browser.newContext(); const p3 = await c3.newPage();
    await L.loginOk(p3, 'admin1'); await p3.goto(L.BASE + '/telemetry');
    await p3.getByTestId('telemetry-pending').waitFor();
    const body = await p3.locator('body').innerText();
    note('CH-4', 'telemetry มีข้อความลูกค้า?', { hasDeeMak: body.includes('ดีมาก'), hasYae: body.includes('แย่มาก'), pending: await p3.getByTestId('telemetry-pending').textContent(), upstreams: await p3.$$eval('[data-testid="upstream-row"]', (rs) => rs.map((r) => ({ ...r.dataset }))) });
    note('CH-4', 'API /api/telemetry keys', Object.keys((await ad.get('/api/telemetry')).data));
    await c3.close();
    await L.reset();
    await s1.submit(L.lines(30, (i) => `กระจาย ${i}`)); await L.settle(s1, 30, 40000);
    const tel = (await ad.get('/api/telemetry')).data;
    note('CH-4', 'upstream หลัง 30 รายการ', tel.upstreams);
    await L.reset();
  }
  await browser.close();
  console.log(JSON.stringify(obs, null, 1));
})().catch((e) => { console.error('explore crashed', e); process.exit(2); });
