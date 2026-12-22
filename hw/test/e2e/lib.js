// helper กลางของชุด E2E (ใช้ทั้ง explore.js และ tests/*.spec.js)
const BASE = (process.env.BASE_URL || 'http://host.docker.internal:3450').replace(/\/$/, '');
const TEST_KEY = process.env.TEST_KEY || 'hw-test-key';
const PASS = 'Hw-test-pass';
const FINAL = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function http(method, p, { cookie, body, headers, raw } = {}) {
  const h = { ...(headers || {}) };
  if (cookie) h.Cookie = cookie;
  let payload;
  if (body !== undefined) { h['Content-Type'] = h['Content-Type'] || 'application/json'; payload = raw ? body : JSON.stringify(body); }
  const res = await fetch(BASE + p, { method, headers: h, body: payload, redirect: 'manual' });
  const txt = await res.text();
  let data = txt;
  try { data = JSON.parse(txt); } catch (e) { /* text */ }
  return { status: res.status, headers: res.headers, data, text: txt };
}
async function apiLogin(username, password = PASS) {
  const r = await http('POST', '/api/login', { body: { username, password } });
  if (r.status !== 200) return { status: r.status, cookie: null };
  return { status: 200, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
}
const testApi = (p, body) => http('POST', p, { headers: { 'X-Test-Key': TEST_KEY }, body });
const reset = async () => { const r = await testApi('/api/test/reset', {}); if (r.status !== 200) throw new Error('reset failed ' + r.status); await testApi('/api/test/dispatcher', { paused: false }); };
const pause = (paused) => testApi('/api/test/dispatcher', { paused });
const lines = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n');

// ตัวแทนผู้ใช้ผ่าน API (cookie เก็บไว้)
const cookies = {};
async function as(user) {
  if (!cookies[user]) { const l = await apiLogin(user); if (!l.cookie) throw new Error('login ' + user); cookies[user] = l.cookie; }
  const ck = cookies[user];
  return {
    cookie: ck,
    get: (p) => http('GET', p, { cookie: ck }),
    post: (p, body) => http('POST', p, { cookie: ck, body }),
    submit: (text, urgent = false) => http('POST', '/api/batches', { cookie: ck, body: { text, urgent } }),
    results: async () => { const r = await http('GET', '/api/results', { cookie: ck }); return (r.data && r.data.items) || []; },
    override: (id, status, reason) => http('POST', `/api/items/${id}/override`, { cookie: ck, body: { status, reason } }),
  };
}
async function waitFor(fn, ms, step = 250) {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(step); }
}
async function settle(who, n, ms = 60000) {
  return waitFor(async () => { const it = await who.results(); return it.length >= n && it.every((i) => FINAL.includes(i.status)) ? it : null; }, ms);
}
// เติมคิวปกติ n รายการ (Dispatcher ต้องหยุดไว้ก่อน)
async function fillNormal(who, n, tag = 'เติมคิว') {
  let left = n; let k = 0;
  while (left > 0) { const c = Math.min(30, left); const r = await who.submit(lines(c, (i) => `${tag} ${k}-${i}`)); if (r.status !== 201) throw new Error('fill ' + r.status + JSON.stringify(r.data)); left -= c; k++; }
}

// ---- UI helpers ----
async function loginUI(page, user, password = PASS) {
  await page.goto(BASE + '/login');
  await page.getByTestId('login-username').fill(user);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}
async function loginOk(page, user) {
  await loginUI(page, user);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
}
// สลับผู้ใช้ในหน้าเดียวกัน (ให้วิดีโอของ TC ครบทุกบทบาท)
async function switchUser(page, user) { await page.context().clearCookies(); await loginOk(page, user); }
// แสดงผลของการเรียก API ในหน้าเว็บ เพื่อให้ GIF ของ TC ที่เป็น API ล้วนมีภาพหลักฐาน
async function narrate(page, title, lines) {
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  await page.setContent('<body style="font:15px monospace;background:#111;color:#8f8;padding:16px"><h3 style="color:#fff">' + esc(title) + '</h3><pre>' + lines.map(esc).join('\n') + '</pre></body>');
  await page.waitForTimeout(1500);
}
async function sendUI(page, text, { urgent = false } = {}) {
  if (!page.url().includes('/submit')) await page.goto(BASE + '/submit');
  await page.getByTestId('submit-text').fill(text);
  const cb = page.getByTestId('submit-urgent');
  if ((await cb.isChecked()) !== urgent) await cb.setChecked(urgent);
  await page.getByTestId('submit-send').click();
}
// รอจน result-row ทุกแถวมีสถานะสุดท้าย (อย่างน้อย n แถว)
async function waitRows(page, n, timeout = 60000) {
  await page.waitForFunction(({ n, FINAL }) => {
    const rows = [...document.querySelectorAll('[data-testid="result-row"]')];
    return rows.length >= n && rows.every((r) => FINAL.includes(r.getAttribute('data-status')));
  }, { n, FINAL }, { timeout, polling: 250 });
}
async function openResults(page) { await page.goto(BASE + '/results'); await page.getByTestId('build-stamp').waitFor(); }
async function rowsInfo(page) {
  return page.$$eval('[data-testid="result-row"]', (rs) => rs.map((r) => ({
    item: +r.dataset.item, unit: r.dataset.unit, urgent: r.dataset.urgent === 'true', status: r.dataset.status,
    original: r.dataset.originalStatus, seq: r.dataset.seq === '' ? null : +r.dataset.seq, attempts: +r.dataset.attempts,
    upstream: r.dataset.upstream, requestId: r.dataset.requestId,
    text: r.children[3].textContent, label: r.children[4].textContent, conf: r.children[5].textContent,
  })));
}
// ส่งข้อความเดียวผ่าน UI แล้วรอผล คืนแถวแรก
async function statusOf(page, text) {
  await sendUI(page, text);
  await page.getByTestId('submit-ok').waitFor({ timeout: 10000 });
  await openResults(page);
  await waitRows(page, 1, 20000);
  return (await rowsInfo(page))[0];
}

module.exports = { BASE, TEST_KEY, PASS, FINAL, sleep, http, apiLogin, testApi, reset, pause, lines, as, waitFor, settle, fillNormal, loginUI, loginOk, switchUser, narrate, sendUI, waitRows, openResults, rowsInfo, statusOf };
