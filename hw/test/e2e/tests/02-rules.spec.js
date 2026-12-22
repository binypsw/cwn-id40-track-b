// CH-2 · FR-10 FR-13 FR-24 · R1–R4 · G7 · ขั้นต่ำของโจทย์ §9 · V2–V6
const { test, expect, L } = require('../base');

// [id, ข้อความ, สถานะที่คาด]
const CASES = [
  ['TC-R1-1', '[[neg:79]] ส่งช้า', 'WARN'], ['TC-R1-2', '[[neg:80]] ส่งช้า', 'ALERT'], ['TC-R1-3', '[[neg:81]] ส่งช้า', 'ALERT'],
  ['TC-R1-4', '[[neg:0]] ส่งช้า', 'WARN'], ['TC-R1-5', '[[neg:100]] ส่งช้า', 'ALERT'],
  ['TC-R2-1', '[[q:10]] มีสีดำไหม', 'WARN'], ['TC-R2-2', '[[q:99]] มีสีดำไหม', 'WARN'], ['TC-R2-3', '[[q:80]] ส่งต่างจังหวัดได้ไหม', 'WARN'],
  ['TC-R2-4', '[[q:0]] คำถาม', 'WARN'], ['TC-R2-5', '[[q:100]] คำถาม', 'WARN'],   // QA-17 ปลายช่วง conf
  ['TC-R3-1', '[[pos:49]] ใช้ได้', 'WARN'], ['TC-R3-2', '[[pos:50]] ใช้ได้', 'OK'], ['TC-R3-3', '[[pos:51]] ใช้ได้', 'OK'],
  ['TC-R3-4', '[[neu:49]] ใช้ได้', 'WARN'], ['TC-R3-5', '[[neu:50]] ใช้ได้', 'OK'], ['TC-R3-6', '[[neu:51]] ใช้ได้', 'OK'],
  ['TC-R4-1', 'ดี', 'INVALID'], ['TC-R4-2', 'ดีๆ', 'OK'], ['TC-R4-3', 'ดีนะ', 'OK'],
  ['TC-R4-4', '[[xx:90]] ส่งช้า', 'INVALID'], ['TC-R4-5', '55', 'INVALID'], ['TC-R4-6', '[[q:90]] ?!', 'INVALID'],
  ['TC-PRI-1', '[[neg:95]] แย', 'INVALID'], ['TC-PRI-2', '[[neg:70]] แย', 'INVALID'], ['TC-PRI-3', '[[q:50]] ใช่', 'WARN'],
  ['TC-MOCK-1', 'สินค้าถึงแล้ว', 'OK'], ['TC-MOCK-2', '[[pos:85]]  สองช่องว่าง', 'OK'],
];

for (const [id, text, exp] of CASES) {
  test(`${id} · ${JSON.stringify(text)} → ${exp}`, async ({ page }) => {
    await L.loginOk(page, 'staff1');
    const r = await L.statusOf(page, text);
    expect(r.status).toBe(exp);
    expect(r.original).toBe(exp);
    expect(r.attempts).toBe(1);
    expect(r.requestId).toBeTruthy();
    expect(r.upstream).toBeTruthy();
    const m = /^\[\[([a-z]+):(\d+)\]\]/.exec(text);
    if (m && ['pos', 'neu', 'neg', 'q'].includes(m[1])) { expect(r.label).toBe(m[1]); expect(r.conf).toBe(m[2]); }
    if (!m) { expect(r.label).toBe('neu'); expect(r.conf).toBe('90'); }   // ไม่มีส่วนนำ = neu 90
  });
}

test('TC-R4-7 · "ดีๆ" ประกอบด้วย ด+ี+ๆ นับเป็น 3 code point ไม่ใช่ grapheme → OK (G2 note · D-THAI-1)', async ({ page }) => {
  const s = '\u0e14\u0e35\u0e46';
  expect([...s].length).toBe(3);
  await L.loginOk(page, 'staff1');
  const r = await L.statusOf(page, s);
  expect(r.status).toBe('OK');
});

test('TC-CONF-1 · conf_pct = ⌊exp(logprob)×100⌋ ตรงกับค่าที่ mock ตั้ง 30 ค่า ไม่คลาดเพราะทศนิยม (FR-10)', async ({ page }) => {
  const confs = [0, 1, 3, 7, 10, 14, 19, 22, 28, 29, 33, 35, 41, 49, 50, 51, 55, 57, 58, 62, 66, 69, 70, 72, 76, 79, 80, 81, 99, 100];
  const s1 = await L.as('staff1');
  await s1.submit(confs.map((c, i) => `[[pos:${c}]] ทดสอบความมั่นใจ ${i}`).join('\n'));
  await L.loginOk(page, 'staff1'); await L.openResults(page); await L.waitRows(page, confs.length);
  const rows = await L.rowsInfo(page);
  const got = Object.fromEntries(rows.map((r) => [r.text.replace(/^\[\[pos:(\d+)\]\].*$/, '$1'), r.conf]));
  const bad = confs.filter((c) => got[c] !== String(c));
  expect(bad, `conf ที่ไม่ตรง ${JSON.stringify(bad.map((c) => [c, got[c]]))}`).toEqual([]);
  for (const r of rows) expect(r.label).toBe('pos');
});

test('TC-MOCK-3 · ส่วนนำที่ไม่ตรงรูปแบบถือเป็นข้อความธรรมดา neu 90 → OK (FR-22 DESIGN §11)', async ({ page }) => {
  await L.loginOk(page, 'staff1');
  const r = await L.statusOf(page, '[neg:10] ไม่ใช่ส่วนนำ');
  expect(r.status).toBe('OK'); expect(r.label).toBe('neu'); expect(r.conf).toBe('90');
});
