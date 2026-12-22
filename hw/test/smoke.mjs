// smoke test ของโหมดจำลอง (Node fetch ล้วน ไม่ใช้ Playwright)
// ใช้: BASE=http://127.0.0.1:3450 node hw/test/smoke.mjs   (ค่าเริ่มต้นพอร์ต 3450)
// ตัวเลือก: SMOKE_FAILOVER=1 COMPOSE_PROJECT=voc40b  -> ทดสอบหยุด mock-ai-1 (ต้องมี docker)
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = (process.env.BASE || 'http://127.0.0.1:3450').replace(/\/$/, '');
const TEST_KEY = process.env.TEST_KEY || 'hw-test-key';
const PASS = 'Hw-test-pass';
const here = path.dirname(fileURLToPath(import.meta.url));
const LOG = process.env.NGINX_LOG || path.join(here, '..', 'app', 'logs', 'nginx_access.log');

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL ${name}${detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms, step = 300) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) return null;
    await sleep(step);
  }
}

async function http(method, p, { cookie, body, headers, raw } = {}) {
  const h = { ...(headers || {}) };
  if (cookie) h.Cookie = cookie;
  let payload;
  if (body !== undefined) { h['Content-Type'] = h['Content-Type'] || 'application/json'; payload = raw ? body : JSON.stringify(body); }
  const res = await fetch(BASE + p, { method, headers: h, body: payload, redirect: 'manual' });
  let data = null;
  const txt = await res.text();
  try { data = JSON.parse(txt); } catch (e) { data = txt; }
  return { status: res.status, headers: res.headers, data };
}
async function login(username, password = PASS) {
  const r = await http('POST', '/api/login', { body: { username, password } });
  if (r.status !== 200) return { status: r.status, cookie: null };
  const sc = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { status: 200, cookie: sc };
}
const testApi = (p, body) => http('POST', p, { headers: { 'X-Test-Key': TEST_KEY }, body });
const reset = () => testApi('/api/test/reset', {});
const pause = (paused) => testApi('/api/test/dispatcher', { paused });
const submit = (cookie, text, urgent = false) => http('POST', '/api/batches', { cookie, body: { text, urgent } });
const results = async (cookie) => (await http('GET', '/api/results', { cookie })).data.items || [];
const FINAL = new Set(['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR']);
const allFinal = (items, n) => items.length >= n && items.every((i) => FINAL.has(i.status));
async function settle(cookie, n, ms = 60000) {
  return waitFor(async () => { const it = await results(cookie); return allFinal(it, n) ? it : null; }, ms);
}
const lines = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n');

(async () => {
  const t00 = Date.now();
  console.log(`BASE=${BASE}`);

  console.log('[1] health + login');
  const h = await waitFor(async () => { try { const r = await http('GET', '/api/health'); return r.status === 200 ? r : null; } catch (e) { return null; } }, 120000, 1000);
  check('health 200 {"status":"ok"}', h && h.data.status === 'ok', h && h.data);
  const ck = {};
  for (const u of ['staff1', 'staff2', 'reviewer1', 'admin1']) {
    const l = await login(u);
    check(`login ${u}`, l.status === 200 && !!l.cookie, l.status);
    ck[u] = l.cookie;
  }
  check('wrong password -> 401', (await login('staff1', 'bad')).status === 401);
  check('reset without key -> 403', (await http('POST', '/api/test/reset', { body: {} })).status === 403);
  check('reset ok', (await reset()).status === 200);

  console.log('[2] 30 รายการเสร็จใน 60 วินาที + rules ผ่าน API');
  const ruleTexts = [
    ['[[neg:79]] ส่งช้า', 'WARN'], ['[[neg:80]] ส่งช้า', 'ALERT'], ['[[neg:81]] ส่งช้า', 'ALERT'],
    ['[[q:10]] มีสีดำไหม', 'WARN'], ['[[q:99]] มีสีดำไหม', 'WARN'],
    ['[[pos:49]] ใช้ได้', 'WARN'], ['[[pos:50]] ใช้ได้', 'OK'], ['[[pos:51]] ใช้ได้', 'OK'],
    ['[[neu:49]] ใช้ได้', 'WARN'], ['[[neu:50]] ใช้ได้', 'OK'], ['[[neu:51]] ใช้ได้', 'OK'],
    ['ดี', 'INVALID'], ['ดีๆ', 'OK'], ['ดีนะ', 'OK'], ['[[xx:90]] ส่งช้า', 'INVALID'],
    ['[[neg:95]] แย', 'INVALID'], ['สินค้าถึงแล้ว', 'OK'], ['[[neg:0]] ส่งช้า', 'WARN'], ['[[neg:100]] ส่งช้า', 'ALERT'],
  ];
  const batch30 = [...ruleTexts.map((x) => x[0]), ...Array.from({ length: 11 }, (_, i) => `สินค้าถึงแล้ว ${i}`)];
  const tStart = Date.now();
  const r30 = await submit(ck.staff1, batch30.join('\n'));
  check('ชุด 30 รับ 201', r30.status === 201 && r30.data.size === 30, [r30.status, r30.data]);
  const done30 = await settle(ck.staff1, 30, 60000);
  const dt = (Date.now() - tStart) / 1000;
  check(`30 รายการได้สถานะสุดท้ายครบ < 60 s (ใช้ ${dt.toFixed(1)} s)`, !!done30 && dt < 60);
  if (done30) {
    const by = new Map(done30.map((i) => [i.text, i]));
    for (const [t, exp] of ruleTexts) {
      const it = by.get(t);
      check(`rule ${t} -> ${exp}`, it && it.status === exp, it && it.status);
    }
    check('ไม่มีส่วนนำ: seq ไม่ว่าง เริ่ม 1 และไม่ซ้ำ', new Set(done30.map((i) => i.seq)).size === 30 && Math.min(...done30.map((i) => i.seq)) === 1);
    check('ทุกแถวมี request_id + upstream', done30.every((i) => i.request_id && i.upstream));
    const it1 = done30.find((i) => i.item_no === 1);
    check('item_no 1 = บรรทัดแรก', it1 && it1.text === batch30[0]);
    check('ผลใหม่อยู่บน (ord DESC)', done30[0].item_no === 30);
  }

  console.log('[3] G1 G2 G3 ปฏิเสธทั้งชุด ไม่บันทึก');
  await reset();
  const cnt = async () => (await results(ck.staff1)).length;
  const rej = async (name, text, urgent, status = 400) => {
    const before = await cnt();
    const r = await submit(ck.staff1, text, urgent);
    check(`${name} -> ${status}`, r.status === status, [r.status, r.data]);
    check(`${name}: ไม่มีรายการเพิ่ม`, (await cnt()) === before);
  };
  await pause(true);
  await rej('G1 ว่าง', '', false);
  await rej('G1 31 บรรทัด', lines(31, (i) => `ข้อความ ${i}`), false);
  await rej('G2 501 ตัวอักษร', 'ก'.repeat(501), false);
  await rej('G2 [[neg:90]]+501', '[[neg:90]] ' + 'ก'.repeat(501), false);
  await rej('G2 บรรทัดว่างตรงกลาง', 'หนึ่งสอง\nสามสี่ห้า\n\nหกเจ็ดแปด', false);
  await rej('G2 ช่องว่างล้วน', '   ', false);
  await rej('G3 ด่วน 6', lines(6, (i) => `ด่วน ${i}`), true);
  const mp = await http('POST', '/api/batches', { cookie: ck.staff1, headers: { 'Content-Type': 'multipart/form-data; boundary=x' }, body: '--x\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\n\r\nhello\r\n--x--\r\n', raw: true });
  check('multipart ไฟล์ปฏิเสธ', mp.status >= 400 && mp.status < 500, mp.status);
  check('G2 500 รับ', (await submit(ck.staff1, 'ก'.repeat(500))).status === 201);
  check('G2 [[neg:90]]+500 รับ', (await submit(ck.staff1, '[[neg:90]] ' + 'ก'.repeat(500))).status === 201);
  check('G2 ช่องว่างหัวท้ายรอบ 500 รับ', (await submit(ck.staff1, '   ' + 'ก'.repeat(500) + '          ')).status === 201);
  check('G3 ด่วน 5 รับ', (await submit(ck.staff1, lines(5, (i) => `ด่วน ${i}`), true)).status === 201);
  check('G3 ด่วน 4 รับ', (await submit(ck.staff1, lines(4, (i) => `ด่วนสี่ ${i}`), true)).status === 201);
  check('terminator ท้าย 1 ตัวรับ 5 รายการ', (await submit(ck.staff1, lines(5, (i) => `ปกติ ${i}`) + '\n')).data.size === 5);
  check('staff ส่งแล้ว data-urgent ถูก', (await results(ck.staff1)).filter((i) => i.urgent).length === 9);
  await pause(false);
  const afterG2 = await settle(ck.staff1, 1 + 1 + 1 + 5 + 4 + 5, 40000);
  check('500 ตัวอักษร: ไม่มีส่วนนำ -> OK · [[neg:90]] -> ALERT', afterG2 && afterG2.filter((i) => i.length === 500 && !i.text.startsWith('[[')).every((i) => i.status === 'OK') && afterG2.filter((i) => i.length === 500 && i.text.startsWith('[[neg:90]]')).every((i) => i.status === 'ALERT'));

  console.log('[4] G6 เพดาน 429 (หยุด Dispatcher)');
  await reset();
  await pause(true);
  let ok = true;
  for (let k = 0; k < 6; k++) ok = ok && (await submit(ck.staff1, lines(30, (i) => `คิว ${k}-${i}`))).status === 201;
  check('P=180 รับ 6 ชุด', ok);
  const r210 = await submit(ck.staff2, lines(30, (i) => `เกิน ${i}`));
  check('P=180 ส่ง 30 (210) -> 429 Retry-After 120', r210.status === 429 && r210.headers.get('retry-after') === '120', [r210.status, r210.headers.get('retry-after')]);
  check('429 ไม่บันทึกอะไร', (await results(ck.staff2)).length === 0);
  const r199 = await submit(ck.staff2, lines(19, (i) => `ถึง199 ${i}`));
  check('P=180 ส่ง 19 (199) รับ', r199.status === 201);
  const r200 = await submit(ck.staff2, 'ครบสองร้อย');
  check('P=199 ส่ง 1 (200) รับ', r200.status === 201);
  const r201 = await submit(ck.staff2, 'เกินหนึ่ง');
  check('P=200 ส่ง 1 (201) -> 429 Retry-After 60', r201.status === 429 && r201.headers.get('retry-after') === '60', [r201.status, r201.headers.get('retry-after')]);
  const ru = await submit(ck.staff2, lines(5, (i) => `ด่วนข้ามเพดาน ${i}`), true);
  check('P=200 ชุดด่วน 5 รับ', ru.status === 201);
  const r201b = await submit(ck.staff1, 'ปกติหลังมีด่วนค้าง');
  check('มีด่วนค้าง ปกติ 1 ยัง 429', r201b.status === 429);
  const tel = await http('GET', '/api/telemetry', { cookie: ck.admin1 });
  check('telemetry-pending = 200 (ไม่นับด่วน)', tel.data.pending === 200, tel.data.pending);
  await pause(false);
  const drained = await waitFor(async () => (await http('GET', '/api/telemetry', { cookie: ck.admin1 })).data.pending === 0, 90000, 1000);
  check('คิวระบายหมดหลังเปิด Dispatcher', !!drained);
  check('หลังระบาย ส่งปกติได้อีก', (await submit(ck.staff1, 'หลังระบายคิว')).status === 201);

  console.log('[5] G4 ลำดับ 4:1 ด้วย data-seq');
  await reset();
  await pause(true);
  await submit(ck.staff1, lines(10, (i) => `ปกติ ${i}`));
  await submit(ck.staff1, lines(5, (i) => `ด่วนก้อนแรก ${i}`), true);
  await submit(ck.staff1, lines(5, (i) => `ด่วนก้อนสอง ${i}`), true);
  await pause(false);
  const g4 = await settle(ck.staff1, 20, 40000);
  check('G4: 20 รายการเสร็จ', !!g4);
  if (g4) {
    const bySeq = [...g4].sort((a, b) => a.seq - b.seq);
    check('seq เป็น 1..20 ต่อเนื่อง', bySeq.every((x, i) => x.seq === i + 1));
    let run = 0; let worst = 0; let violation = false;
    for (let i = 0; i < bySeq.length; i++) {
      if (bySeq[i].urgent) {
        run++;
        const normalWaiting = bySeq.slice(i + 1).some((x) => !x.urgent);
        if (run > 4 && normalWaiting) violation = true;
        worst = Math.max(worst, run);
      } else run = 0;
    }
    check(`ไม่มีด่วนติดกัน > 4 ขณะมีปกติรอ (ยาวสุด ${worst})`, !violation);
    const normals = bySeq.filter((x) => !x.urgent);
    const maxUrgentSeq = Math.max(...bySeq.filter((x) => x.urgent).map((x) => x.seq));
    check('ด่วนทุกตัวถูกหยิบก่อนปกติตัวที่ 3', maxUrgentSeq < normals[2].seq, [maxUrgentSeq, normals[2].seq]);
    const normalsOrder = normals.map((x) => x.item_no);
    check('กลุ่มเดียวกันเรียงตามเวลารับ (ปกติ)', normalsOrder.every((v, i) => i === 0 || v > normalsOrder[i - 1]));
  }
  await reset();
  await pause(true);
  await submit(ck.staff1, lines(5, (i) => `ด่วนล้วน ${i}`), true);
  await pause(false);
  const g4b = await settle(ck.staff1, 5, 20000);
  check('ไม่มีปกติรอ ด่วน 5 ต่อเนื่อง seq 1-5', g4b && g4b.map((x) => x.seq).sort((a, b) => a - b).join() === '1,2,3,4,5');

  console.log('[6] G5 ลองซ้ำ');
  await reset();
  await submit(ck.staff1, ['[[neg:90]] ส่งช้า fail2', '[[neg:90]] ส่งช้า poison', ...Array.from({ length: 5 }, (_, i) => `ปกติธรรมดา ${i}`)].join('\n'));
  const g5 = await settle(ck.staff1, 7, 40000);
  check('G5: ครบ 7 รายการ', !!g5);
  if (g5) {
    const f2 = g5.find((i) => i.text.includes('fail2'));
    const po = g5.find((i) => i.text.includes('poison'));
    check('fail2 -> ALERT attempts 3', f2.status === 'ALERT' && f2.attempts === 3, [f2.status, f2.attempts]);
    check('poison -> ERROR attempts 3 label null', po.status === 'ERROR' && po.attempts === 3 && po.label === null, [po.status, po.attempts]);
    check('รายการอื่นได้ผลครบ attempts 1', g5.filter((i) => !/fail2|poison/.test(i.text)).every((i) => i.status === 'OK' && i.attempts === 1));
    check('ERROR: seq คงที่ไม่ซ้ำ', new Set(g5.map((i) => i.seq)).size === 7);
    const rs = await http('POST', `/api/items/${po.id}/resubmit`, { cookie: ck.staff1 });
    check('ส่งรายการ ERROR ใหม่ -> 201 เป็นรายการใหม่', rs.status === 201);
    const rs2 = await http('POST', `/api/items/${f2.id}/resubmit`, { cookie: ck.staff1 });
    check('resubmit รายการที่ไม่ใช่ ERROR ปฏิเสธ', rs2.status === 400);
    const again = await submit(ck.staff1, '[[neg:90]] ส่งช้า poison');
    check('ส่งข้อความ poison ซ้ำรับเป็นรายการใหม่', again.status === 201);
  }

  console.log('[7] G8 แก้ผล + G9 รายงาน + CSV');
  await reset();
  await submit(ck.staff1, ['[[pos:90]] ดีมากเลย', '[[pos:90]] ดีมากสอง', '[[neu:90]] ธรรมดามาก', '[[neg:50]] แย่นิดหน่อย', '[[neg:90]] แย่มากเลย'].join('\n'));
  await submit(ck.staff2, ['ดี', 'ดี', '[[neg:90]] ส่งช้า poison'].join('\n'));
  const rv0 = await settle(ck.reviewer1, 8, 40000);
  check('reviewer เห็นทุกทีม (8 รายการ)', rv0 && rv0.length === 8 && new Set(rv0.map((i) => i.unit)).size === 2);
  const target = rv0 && rv0.find((i) => i.text.includes('แย่มากเลย'));
  const ov = (cookie, id, status, reason) => http('POST', `/api/items/${id}/override`, { cookie, body: { status, reason } });
  if (target) {
    check('G8 เหตุผล 9 ตัว -> 400', (await ov(ck.reviewer1, target.id, 'OK', '123456789')).status === 400);
    check('G8 8 ตัว+ช่องว่าง -> 400', (await ov(ck.reviewer1, target.id, 'OK', '   12345678   ')).status === 400);
    check('G8 "ประชดค่ะ" -> 400', (await ov(ck.reviewer1, target.id, 'OK', 'ประชดค่ะ')).status === 400);
    let cur = (await results(ck.reviewer1)).find((i) => i.id === target.id);
    check('หลังปฏิเสธ สถานะเดิมคงอยู่', cur.status === 'ALERT');
    check('G8 staff -> 403', (await ov(ck.staff1, target.id, 'OK', '1234567890')).status === 403);
    check('G8 admin -> 403', (await ov(ck.admin1, target.id, 'OK', '1234567890')).status === 403);
    check('G8 10 ตัว -> 200', (await ov(ck.reviewer1, target.id, 'OK', '1234567890')).status === 200);
    cur = (await results(ck.reviewer1)).find((i) => i.id === target.id);
    check('แก้แล้ว status=OK original=ALERT', cur.status === 'OK' && cur.original_status === 'ALERT', [cur.status, cur.original_status]);
    check('G8 11 ตัว (แก้ครั้งที่ 2) -> 200', (await ov(ck.reviewer1, target.id, 'WARN', '12345678901')).status === 200);
    cur = (await results(ck.reviewer1)).find((i) => i.id === target.id);
    check('แก้ 2 ครั้ง original ยังเป็นค่าแรกจากโมเดล', cur.status === 'WARN' && cur.original_status === 'ALERT');
    check('แก้เป็นสถานะที่ไม่มีจริง -> 400', (await ov(ck.reviewer1, target.id, 'BOGUS', '12345678901')).status === 400);
    const err = rv0.find((i) => i.status === 'ERROR');
    check('แก้ผลรายการ ERROR -> 400', (await ov(ck.reviewer1, err.id, 'OK', '12345678901')).status === 400);
  }
  // ตอนนี้ U1: OK2(pos) + OK(neu) = 3 OK, WARN(neg50) + WARN(แก้) = 2 WARN, ALERT 0 -> 3/5 = 60.0
  const rep = (await http('GET', '/api/report', { cookie: ck.reviewer1 })).data;
  const u1 = rep.rows.find((r) => r.unit === 'U1');
  const u2 = rep.rows.find((r) => r.unit === 'U2');
  check('report U1 หลังแก้: ok 3 warn 2 alert 0 -> 60.0 ไม่แดง', u1.ok === 3 && u1.warn === 2 && u1.alert === 0 && u1.ok_rate === '60.0' && !u1.red, u1);
  check('report U2 INVALID 2 ERROR 1 -> NA total 3', u2.ok_rate === 'NA' && u2.total === 3 && u2.invalid === 2 && u2.error === 1 && !u2.red, u2);
  const csv = await http('GET', '/api/report/csv', { cookie: ck.reviewer1 });
  const csvLines = String(csv.data).trim().split('\n');
  check('CSV หัวครบตามลำดับ', csvLines[0] === 'date,unit,total,ok,warn,alert,invalid,error,ok_rate', csvLines[0]);
  check('CSV ตัวเลขตรง report', csvLines[1] === `${rep.date},U1,5,3,2,0,0,0,60.0` && csvLines[2] === `${rep.date},U2,3,0,0,0,2,1,NA`, csvLines);
  check('CSV เป็นไฟล์แนบ text/csv', (csv.headers.get('content-type') || '').startsWith('text/csv') && /attachment/.test(csv.headers.get('content-disposition') || ''));
  // ก่อนแก้ 30.0 แดง -> แก้ 3 รายการเป็น OK -> 60.0 (D-G9-7)
  await reset();
  await submit(ck.staff1, [...Array.from({ length: 3 }, (_, i) => `[[pos:90]] โอเค ${i}`), ...Array.from({ length: 7 }, (_, i) => `[[neg:90]] แย่ ${i}`)].join('\n'));
  const d7 = await settle(ck.reviewer1, 10, 30000);
  let r7 = (await http('GET', '/api/report', { cookie: ck.reviewer1 })).data.rows.find((r) => r.unit === 'U1');
  check('D-G9-7 ก่อนแก้ 30.0 แดง', r7.ok_rate === '30.0' && r7.red, r7);
  if (d7) {
    for (const it of d7.filter((i) => i.status === 'ALERT').slice(0, 3)) await ov(ck.reviewer1, it.id, 'OK', 'ตรวจทานแล้วไม่ใช่เรื่องร้ายแรง');
    r7 = (await http('GET', '/api/report', { cookie: ck.reviewer1 })).data.rows.find((r) => r.unit === 'U1');
    check('D-G9-7 หลังแก้ 60.0 ไม่แดง', r7.ok_rate === '60.0' && !r7.red, r7);
  }
  const old = (await http('GET', '/api/report?date=2020-01-01', { cookie: ck.reviewer1 })).data.rows;
  check('วันอื่นไม่มีข้อมูล -> NA total 0', old.every((r) => r.total === 0 && r.ok_rate === 'NA'));

  console.log('[8] G12 RBAC');
  await reset();
  await submit(ck.staff1, '[[neg:90]] ความลับของทีมหนึ่ง');
  await submit(ck.staff2, '[[pos:90]] ข้อมูลทีมสอง');
  await settle(ck.reviewer1, 2, 20000);
  const s2 = await results(ck.staff2);
  check('staff2 ไม่เห็นของ U1', s2.length === 1 && s2.every((i) => i.unit === 'U2') && !JSON.stringify(s2).includes('ความลับ'));
  const s1 = await results(ck.staff1);
  check('staff1 เห็นเฉพาะ U1', s1.length === 1 && s1[0].unit === 'U1');
  check('reviewer1 เห็น 2 ทีม', (await results(ck.reviewer1)).length === 2);
  check('admin1 GET /api/results 403', (await http('GET', '/api/results', { cookie: ck.admin1 })).status === 403);
  check('admin1 POST /api/batches 403', (await submit(ck.admin1, 'ทดสอบ admin ส่งงาน')).status === 403);
  check('reviewer POST /api/batches 403', (await submit(ck.reviewer1, 'ทดสอบ reviewer ส่งงาน')).status === 403);
  check('staff1 /api/telemetry 403', (await http('GET', '/api/telemetry', { cookie: ck.staff1 })).status === 403);
  check('staff1 /api/report 403', (await http('GET', '/api/report', { cookie: ck.staff1 })).status === 403);
  check('staff1 /api/report/csv 403', (await http('GET', '/api/report/csv', { cookie: ck.staff1 })).status === 403);
  check('ไม่ล็อกอิน /api/results 401', (await http('GET', '/api/results')).status === 401);
  const isLoginRedirect = (r) => (r.status >= 300 && r.status < 400 && /\/login/.test(r.headers.get('location') || '')) || r.status === 403;
  for (const [u, pth] of [['admin1', '/submit'], ['admin1', '/results'], ['admin1', '/report'], ['staff1', '/telemetry'], ['staff1', '/report'], ['reviewer1', '/submit'], ['reviewer1', '/telemetry']]) {
    check(`หน้า ${pth} ของ ${u} -> /login หรือ 403`, isLoginRedirect(await http('GET', pth, { cookie: ck[u] })));
  }
  check('ไม่ล็อกอิน /results -> /login', isLoginRedirect(await http('GET', '/results')));
  for (const [u, pth] of [['staff1', '/submit'], ['staff1', '/results'], ['reviewer1', '/results'], ['reviewer1', '/report'], ['admin1', '/telemetry']]) {
    const r = await http('GET', pth, { cookie: ck[u] });
    check(`หน้า ${pth} ของ ${u} -> 200 + build-stamp`, r.status === 200 && String(r.data).includes('data-testid="build-stamp"') && String(r.data).includes('hw-40b-0f4bd9'));
  }
  const submitHtml = String((await http('GET', '/submit', { cookie: ck.staff1 })).data);
  check('/submit มี submit-text และไม่มีช่องไฟล์', submitHtml.includes('data-testid="submit-text"') && !/type="file"/.test(submitHtml));
  const loginHtml = String((await http('GET', '/login')).data);
  check('/login มี testid ครบ', ['login-username', 'login-password', 'login-submit'].every((t) => loginHtml.includes(`data-testid="${t}"`)));
  const telHtml = String((await http('GET', '/telemetry', { cookie: ck.admin1 })).data);
  const telApi = JSON.stringify((await http('GET', '/api/telemetry', { cookie: ck.admin1 })).data);
  check('/telemetry ไม่มีเนื้อหาข้อความลูกค้า', !telHtml.includes('ความลับ') && !telApi.includes('ความลับ') && !telApi.includes('ข้อมูลทีมสอง'));

  console.log('[9] upstream 2 ตัวและล็อก NGINX');
  await reset();
  await submit(ck.staff1, lines(30, (i) => `กระจายโหลด ${i}`));
  const g9 = await settle(ck.staff1, 30, 60000);
  const t9 = (await http('GET', '/api/telemetry', { cookie: ck.admin1 })).data;
  check('upstream-row 2 แถว count>0 ทั้งคู่', t9.upstreams.length === 2 && t9.upstreams.every((u) => u.count > 0 && u.state === 'up'), t9.upstreams);
  check('ผลรวม count = 30', t9.upstreams.reduce((a, u) => a + u.count, 0) === 30, t9.upstreams);
  if (existsSync(LOG)) {
    const log = readFileSync(LOG, 'utf8').trim().split('\n');
    const up = new Set(log.map((l) => l.split('|')[2]).filter((x) => x && x !== '-'));
    check('nginx_access.log มี upstream 2 ที่อยู่', up.size >= 2, [...up]);
    check('log ลงท้ายป้ายเครื่อง', log.every((l) => l.endsWith('|hw-40b-0f4bd9')));
    const ids = new Set(log.map((l) => l.split('|')[0]));
    check('ทุก request_id ในผลพบในล็อก', g9 && g9.every((i) => ids.has(i.request_id)));
  } else {
    check(`พบไฟล์ล็อก ${LOG}`, false);
  }
  const noKey = await fetch(BASE.replace(/:\d+$/, '') + ':1/', { signal: AbortSignal.timeout(500) }).catch(() => null);
  void noKey;

  if (process.env.SMOKE_FAILOVER === '1') {
    console.log('[10] failover: หยุด mock-ai-1');
    const proj = process.env.COMPOSE_PROJECT || 'voc40b';
    const dir = path.join(here, '..', 'app');
    execSync(`docker compose -p ${proj} stop mock-ai-1`, { cwd: dir, stdio: 'ignore' });
    await sleep(10000);
    await reset();
    await submit(ck.staff1, lines(20, (i) => `หลังหยุด ${i}`));
    const fo = await settle(ck.staff1, 20, 60000);
    check('หยุด mock-ai-1: 20 รายการไม่มี ERROR', fo && fo.every((i) => i.status !== 'ERROR'), fo && fo.map((i) => i.status));
    const tf = (await http('GET', '/api/telemetry', { cookie: ck.admin1 })).data;
    check('upstream ที่หยุด state=down', tf.upstreams.some((u) => u.state === 'down'), tf.upstreams);
    execSync(`docker compose -p ${proj} start mock-ai-1`, { cwd: dir, stdio: 'ignore' });
  }

  await reset();
  console.log(`\nsmoke: pass=${passed} fail=${failed} time=${((Date.now() - t00) / 1000).toFixed(1)}s`);
  if (failed) { console.log('FAILED:', failures.join(' | ')); process.exit(1); }
})().catch((e) => { console.error('smoke crashed', e); process.exit(2); });
