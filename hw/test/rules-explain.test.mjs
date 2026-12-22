// หน่วยทดสอบ: TEST-DATA.md §1 (R1-R4 G7) · §2 (G1 G2 G3 บางส่วน) · §6 (Retry-After) · §7 (G8) · §8 (G9 G10) · §11 (conf_pct)
// รัน: node --test hw/test/rules-explain.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../app/web/lib/rules.js');
const conf = require('../app/web/lib/confidence.js');
const lines = require('../app/web/lib/lines.js');
const batches = require('../app/web/lib/batches.js');
const ups = require('../app/web/lib/upstreams.js');
const { extractSystemPrompt } = require('../app/web/lib/prompt.js');

// จำลองสิ่งที่ mock-ai ทำกับข้อความ: ส่วนนำ [[label:conf]] (ไม่มี = neu 90)
function mockDecide(text) {
  const m = lines.MOCK_PREFIX.exec(text.trim());
  return m ? { label: m[1], confPct: parseInt(m[2], 10) } : { label: 'neu', confPct: 90 };
}
function statusOfText(text, opts) {
  const body = text.trim();
  const d = mockDecide(body);
  return rules.computeStatus({ ...d, length: lines.effectiveLength(body, true) }, opts);
}

const TABLE_1 = [
  ['D-R1-1', '[[neg:79]] ส่งช้า', 'WARN'],
  ['D-R1-2', '[[neg:80]] ส่งช้า', 'ALERT'],
  ['D-R1-3', '[[neg:81]] ส่งช้า', 'ALERT'],
  ['D-R1-4', '[[neg:0]] ส่งช้า', 'WARN'],
  ['D-R1-5', '[[neg:100]] ส่งช้า', 'ALERT'],
  ['D-R2-1', '[[q:10]] มีสีดำไหม', 'WARN'],
  ['D-R2-2', '[[q:99]] มีสีดำไหม', 'WARN'],
  ['D-R2-3', '[[q:80]] ส่งต่างจังหวัดได้ไหม', 'WARN'],
  ['D-R3-1', '[[pos:49]] ใช้ได้', 'WARN'],
  ['D-R3-2', '[[pos:50]] ใช้ได้', 'OK'],
  ['D-R3-3', '[[pos:51]] ใช้ได้', 'OK'],
  ['D-R3-4', '[[neu:49]] ใช้ได้', 'WARN'],
  ['D-R3-5', '[[neu:50]] ใช้ได้', 'OK'],
  ['D-R3-6', '[[neu:51]] ใช้ได้', 'OK'],
  ['D-R4-1', 'ดี', 'INVALID'],
  ['D-R4-2', 'ดีๆ', 'OK'],
  ['D-R4-3', 'ดีนะ', 'OK'],
  ['D-R4-4', '[[xx:90]] ส่งช้า', 'INVALID'],
  ['D-R4-6', '55', 'INVALID'],
  ['D-R4-7', '[[q:90]] ?!', 'INVALID'],
  ['D-G7-1', '[[neg:95]] แย', 'INVALID'],
  ['D-G7-2', '[[neg:70]] แย', 'INVALID'],
  ['D-G7-3', '[[q:50]] ใช่', 'WARN'],
  ['D-MOCK-1', 'สินค้าถึงแล้ว', 'OK'],
  ['D-MOCK-2', '[[pos:85]]  สองช่องว่าง', 'OK'],
];

for (const [id, text, expected] of TABLE_1) {
  test(`${id} ${text} -> ${expected}`, () => {
    assert.equal(statusOfText(text), expected);
  });
}

test('D-THAI-1 นับ code point ไม่ใช่ grapheme', () => {
  const s = '\u0e14\u0e35\u0e46'; // ด + ี + ๆ
  assert.equal(lines.effectiveLength(s, true), 3);
  assert.equal(statusOfText(s), 'OK');
});

test('BUG_MODE: B1 B2 เปลี่ยนเฉพาะค่าขอบ และปิดอยู่ตามค่าเริ่มต้น', () => {
  assert.equal(statusOfText('[[neg:80]] ส่งช้า', { bugMode: true }), 'WARN');
  assert.equal(statusOfText('[[neg:81]] ส่งช้า', { bugMode: true }), 'ALERT');
  assert.equal(statusOfText('[[pos:50]] ใช้ได้', { bugMode: true }), 'WARN');
  assert.equal(statusOfText('[[neu:51]] ใช้ได้', { bugMode: true }), 'OK');
  assert.equal(statusOfText('[[neg:80]] ส่งช้า'), 'ALERT');
  assert.equal(statusOfText('[[neg:80]] ส่งช้า', {}), 'ALERT');
});

// ---- §2 G1 G2 G3 (ระดับ parse) ----
const P = (t, o) => lines.parseSubmission(t, { mockMode: true, ...(o || {}) });
const rep = (n, ch) => ch.repeat(n);

test('G1: 0 ปฏิเสธ · 1 รับ · 30 รับ · 31 ปฏิเสธ', () => {
  assert.equal(P('').ok, false);
  assert.equal(P('').code, 'G1');
  assert.equal(P('ดีนะ').ok, true);
  assert.equal(P(Array.from({ length: 30 }, (_, i) => `ข้อความ ${i}`).join('\n')).ok, true);
  const r31 = P(Array.from({ length: 31 }, (_, i) => `ข้อความ ${i}`).join('\n'));
  assert.equal(r31.ok, false);
  assert.equal(r31.code, 'G1');
});

test('G2: 500 รับ · 501 ปฏิเสธ · ส่วนนำ mock ไม่นับ', () => {
  assert.equal(P(rep(500, 'ก')).ok, true);
  assert.equal(P(rep(501, 'ก')).ok, false);
  assert.equal(P('[[neg:90]] ' + rep(500, 'ก')).ok, true);
  assert.equal(P('[[neg:90]] ' + rep(501, 'ก')).ok, false);
  assert.equal(P(`   ${rep(500, 'ก')}          `).ok, true);
});

test('G2: โหมด gpu นับส่วนนำเป็นข้อความด้วย', () => {
  assert.equal(lines.parseSubmission('[[neg:90]] ' + rep(500, 'ก'), { mockMode: false }).ok, false);
});

test('G2: บรรทัดว่าง/ช่องว่างล้วน ปฏิเสธทั้งชุด · terminator ท้ายสุด 1 ตัวรับ', () => {
  assert.equal(P('a ดี\nbดีๆ\n\nดีนะ').ok, false);
  assert.equal(P('ดีนะ\n   \nดีนะ').ok, false);
  assert.equal(P('   ').ok, false);
  const ok = P('หนึ่ง\nสอง\nสาม\nสี่\nห้า\n');
  assert.equal(ok.ok, true);
  assert.equal(ok.lines.length, 5);
  assert.equal(P('หนึ่ง\r\nสอง\r\n').lines.length, 2);
  assert.equal(P('หนึ่ง\n\n').ok, false); // บรรทัดว่างเกิน 1 ตัวท้าย
  const t = P('   ดีนะ   ');
  assert.equal(t.lines[0].length, 4);
  assert.equal(t.lines[0].body, 'ดีนะ');
});

test('G2: ข้อความ 1-2 ตัวอักษรรับเข้าคิว (INVALID จาก R4)', () => {
  assert.equal(P('ดี').ok, true);
  assert.equal(P('ก').ok, true);
});

test('G3: ด่วน 4 5 รับ · 6 ปฏิเสธทั้งชุด · ปกติ 6 รับ', () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => `ข้อความ ${i}`).join('\n');
  assert.equal(P(mk(4), { urgent: true }).ok, true);
  assert.equal(P(mk(5), { urgent: true }).ok, true);
  const r = P(mk(6), { urgent: true });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'G3');
  assert.equal(P(mk(6), { urgent: false }).ok, true);
});

// ---- §6 G6 Retry-After ----
test('G6 Retry-After = max(60, ceil((P+n-200)/8)*60)', () => {
  assert.equal(batches.retryAfterFor(200, 1), 60); // 201
  assert.equal(batches.retryAfterFor(180, 30), 120); // 210
  assert.equal(batches.retryAfterFor(170, 31), 60);
  assert.equal(batches.retryAfterFor(200, 9), 120); // 209 -> ceil(9/8)=2
  assert.equal(batches.retryAfterFor(200, 8), 60);
});

// ---- §7 G8 ----
test('G8 เหตุผล: 9 ปฏิเสธ · 10 11 รับ · trim ก่อนนับ · นับ code point', () => {
  assert.equal(rules.validOverrideReason('123456789'), false);
  assert.equal(rules.validOverrideReason('1234567890'), true);
  assert.equal(rules.validOverrideReason('12345678901'), true);
  assert.equal(rules.validOverrideReason('   12345678   '), false);
  assert.equal(rules.validOverrideReason('ประชดค่ะ'), false);
  assert.equal(rules.validOverrideReason('ประชดแซวเล่นไม่ได้บ่นจริง'), true);
  assert.equal(rules.validOverrideReason(undefined), false);
});

// ---- §8 G9 G10 ----
const C = (ok, warn, alert) => ({ ok, warn, alert });
test('D-G9-1 OK3 WARN1 ALERT1 -> 60.0 ไม่แดง', () => {
  const r = rules.computeOkRate(C(3, 1, 1));
  assert.equal(r, '60.0');
  assert.equal(rules.isRed(r), false);
});
test('D-G9-2 OK29 ALERT21 -> 58.0 แดง', () => {
  const r = rules.computeOkRate(C(29, 0, 21));
  assert.equal(r, '58.0');
  assert.equal(rules.isRed(r), true);
});
test('D-G9-3 OK599 WARN401 -> 59.9 แดง', () => {
  const r = rules.computeOkRate(C(599, 401, 0));
  assert.equal(r, '59.9');
  assert.equal(rules.isRed(r), true);
});
test('D-G9-4 OK601 WARN399 -> 60.1 ไม่แดง', () => {
  const r = rules.computeOkRate(C(601, 399, 0));
  assert.equal(r, '60.1');
  assert.equal(rules.isRed(r), false);
});
test('D-G9-5 ตัวหาร 0 -> NA ไม่แดง', () => {
  const r = rules.computeOkRate(C(0, 0, 0));
  assert.equal(r, 'NA');
  assert.equal(rules.isRed(r), false);
});
test('D-G9-6 OK2 (INVALID/ERROR ไม่นับ) -> 100.0', () => {
  assert.equal(rules.computeOkRate(C(2, 0, 0)), '100.0');
});
test('D-G9-7 หลังแก้ 6/10 -> 60.0 ไม่แดง · ก่อนแก้ 3/10 -> 30.0 แดง', () => {
  assert.equal(rules.computeOkRate(C(3, 0, 7)), '30.0');
  assert.equal(rules.isRed('30.0'), true);
  assert.equal(rules.computeOkRate(C(6, 0, 4)), '60.0');
  assert.equal(rules.isRed('60.0'), false);
});
test('D-G9-9/10 ปัดครึ่งขึ้นด้วยจำนวนเต็ม', () => {
  assert.equal(rules.computeOkRate(C(1, 1, 1)), '33.3');
  assert.equal(rules.isRed('33.3'), true);
  assert.equal(rules.computeOkRate(C(1, 15, 0)), '6.3'); // 6.25 -> 6.3
  assert.equal(rules.computeOkRate(C(1, 7, 0)), '12.5');
  assert.equal(rules.computeOkRate(C(1, 2, 0)), '33.3');
  assert.equal(rules.computeOkRate(C(2, 1, 0)), '66.7');
  assert.equal(rules.computeOkRate(C(1, 0, 0)), '100.0');
  assert.equal(rules.computeOkRate(C(0, 1, 0)), '0.0');
});
test('G10 เส้น 60.0: 59.9 แดง · 60.0 ไม่แดง · 60.1 ไม่แดง', () => {
  assert.equal(rules.isRed('59.9'), true);
  assert.equal(rules.isRed('60.0'), false);
  assert.equal(rules.isRed('60.1'), false);
});

// ---- §11 conf_pct ----
const pct = (xs) => conf.confPctFromLogprobs(xs);
test('D-CF-1 [-0.0726] -> 92 (ไม่ใช่ 93)', () => assert.equal(pct([-0.0726]), 92));
test('D-CF-2 [ln 0.80] -> 80', () => assert.equal(pct([Math.log(0.8)]), 80));
test('D-CF-3 [ln 0.50] -> 50', () => assert.equal(pct([Math.log(0.5)]), 50));
test('D-CF-4 [-0.1,-0.1] -> 81', () => assert.equal(pct([-0.1, -0.1]), 81));
test('D-CF-5 [0.0] -> 100', () => assert.equal(pct([0.0]), 100));
test('conf: ทุกค่า 0-100 จาก ln(c/100) ย้อนกลับได้ตรง', () => {
  for (let c = 1; c <= 100; c++) assert.equal(pct([Math.log(c / 100)]), c, `c=${c}`);
  assert.equal(pct([-1000]), 0);
});

function mkResp(content, tokens, ct) {
  return {
    choices: [{ message: { content }, logprobs: { content: tokens.map(([token, logprob]) => ({ token, logprob })) } }],
    usage: { completion_tokens: ct === undefined ? tokens.length : ct },
  };
}

test('parseCompletion: ตัวอย่างใน DESIGN §7 (ใช้เฉพาะ token ของค่า label)', () => {
  const r = conf.parseCompletion(mkResp('{"label": "neg"}', [['{"', -0.0001], ['label', -0.0], ['":', 0.0], [' "', 0.0], ['neg', -0.0726], ['"}', -0.0001]]));
  assert.equal(r.ok, true);
  assert.equal(r.label, 'neg');
  assert.equal(r.confPct, 92);
  assert.deepEqual(r.raw.logprobs, [{ token: 'neg', logprob: -0.0726 }]);
  assert.equal(r.raw.text, '{"label": "neg"}');
  assert.equal(r.raw.completion_tokens, 6);
});

test('parseCompletion: label หลาย token รวมกัน และไม่รวม token นอกค่า', () => {
  const r = conf.parseCompletion(mkResp('{"label": "neg"}', [['{"', -5], ['label', -5], ['":', -5], [' "', -5], ['ne', -0.1], ['g', -0.1], ['"}', -5]]));
  assert.equal(r.ok, true);
  assert.equal(r.confPct, 81);
});

test('parseCompletion: token ผสม quote กับค่า (` "neg`) นับ token นั้น', () => {
  const r = conf.parseCompletion(mkResp('{"label":"pos"}', [['{"', -9], ['label', -9], ['":"', -9], ['pos', Math.log(0.8)], ['"}', -9]]));
  assert.equal(r.confPct, 80);
  assert.equal(r.label, 'pos');
});

test('parseCompletion: label ตัวพิมพ์ใหญ่/ช่องว่างถูก lowercase+trim · นอก 4 ค่าเก็บตามจริง', () => {
  const r = conf.parseCompletion(mkResp('{"label": " Neg "}', [['{"', 0], ['label', 0], ['":', 0], [' "', 0], [' Neg ', -0.05], ['"}', 0]]));
  assert.equal(r.label, 'neg');
  const x = conf.parseCompletion(mkResp('{"label": "xx"}', [['{"', 0], ['label', 0], ['":', 0], [' "', 0], ['xx', Math.log(0.9)], ['"}', 0]]));
  assert.equal(x.ok, true);
  assert.equal(x.label, 'xx');
  assert.equal(rules.computeStatus({ label: x.label, confPct: x.confPct, length: 10 }), 'INVALID');
});

test('D-G5-5 JSON/label เสีย = ล้มเหลว (นำไป ERROR answer null)', () => {
  assert.equal(conf.parseCompletion(mkResp('not json', [['not json', -0.1]])).ok, false);
  assert.equal(conf.parseCompletion(mkResp('{"x": 1}', [['{"x": 1}', -0.1]])).ok, false);
  assert.equal(conf.parseCompletion(mkResp('{"label": 5}', [['{"label": 5}', -0.1]])).ok, false);
  assert.equal(conf.parseCompletion({}).ok, false);
  assert.equal(conf.parseCompletion({ choices: [{ message: { content: '{"label": "neg"}' } }] }).ok, false); // ไม่มี logprobs
});

test('ค่า conf 0: logprob ต่ำมาก -> 0 -> neg WARN', () => {
  const r = conf.parseCompletion(mkResp('{"label": "neg"}', [['{"', 0], ['label', 0], ['":', 0], [' "', 0], ['neg', -1000], ['"}', 0]]));
  assert.equal(r.confPct, 0);
  assert.equal(rules.computeStatus({ label: 'neg', confPct: 0, length: 5 }), 'WARN');
});

// ---- upstream ----
test('parseUpstreamHeader: failover list', () => {
  assert.deepEqual(ups.parseUpstreamHeader('172.18.0.3:9000'), { final: '172.18.0.3:9000', failed: [] });
  assert.deepEqual(ups.parseUpstreamHeader('172.18.0.3:9000, 172.18.0.4:9000'), { final: '172.18.0.4:9000', failed: ['172.18.0.3:9000'] });
  assert.deepEqual(ups.parseUpstreamHeader('-'), { final: null, failed: [] });
});

test('extractSystemPrompt อ่านบล็อกแรกใต้ ## System prompt', () => {
  const md = 'intro\n```text\nnot this\n```\n## System prompt\n\n```text\nhello\nworld\n```\n```text\nlater\n```\n';
  assert.equal(extractSystemPrompt(md), 'hello\nworld');
});

// ---- เพิ่มจากผลตรวจแผน (PLAN-REVIEW.md) ----
test('QA-08 conf: ค่าเศษใต้เส้น 50/80 ต้องปัดลง (49.99→49, 79.99→79) ไม่ใช่ปัดเศษ', () => {
  assert.equal(pct([Math.log(0.4999)]), 49);
  assert.equal(pct([Math.log(0.7999)]), 79);
  assert.equal(pct([Math.log(0.8001)]), 80);
  assert.equal(pct([Math.log(0.99999)]), 99);
});
test('QA-07 content เป็น null/ไม่ใช่สตริง/ว่าง = ล้มเหลว (นำไป ERROR answer null)', () => {
  assert.equal(conf.parseCompletion(mkResp(null, [['x', -0.1]])).ok, false);
  assert.equal(conf.parseCompletion(mkResp(undefined, [['x', -0.1]])).ok, false);
  assert.equal(conf.parseCompletion(mkResp('', [['', -0.1]])).ok, false);
  assert.equal(conf.parseCompletion(mkResp('{"label": null}', [['{"label": null}', -0.1]])).ok, false);
  assert.equal(conf.parseCompletion(mkResp('{"label": "neg"', [['{"label": "neg"', -0.1]])).ok, false);   // JSON ขาดปีกกา
});
test('QA-08 unrelated token: logprob นอกค่า label ไม่ถูกนำมารวม และหลาย token รวมด้วย sum', () => {
  const r = conf.parseCompletion(mkResp('{"label": "neg"}', [['{"', -9], ['label', -9], ['":', -9], [' "', -9], ['ne', Math.log(0.9)], ['g', Math.log(0.9)], ['"}', -9]]));
  assert.equal(r.ok, true); assert.equal(r.confPct, 81);   // floor(0.81*100) ไม่ใช่ 90 และไม่โดน -9
});
test('QA-18 ส่วนนำ mock: ตัดส่วนนำ + ช่องว่าง 1 ตัวก่อน แล้ว trim (ช่องว่างตัวที่ 2 ไม่นับ) · ส่วนนำไม่ตรงรูปแบบนับเป็นข้อความ', () => {
  assert.equal(lines.effectiveLength('[[pos:85]]  ดี', true), 2);
  assert.equal(lines.effectiveLength('[[pos:85]] ' + 'ก'.repeat(500), true), 500);
  assert.equal(lines.effectiveLength('[[pos:85]]  ' + 'ก'.repeat(500), true), 500);
  assert.equal(lines.effectiveLength('[[pos:85]]ก', true), 1);
  assert.equal(lines.effectiveLength('[neg:10] ก', true), 10);
  assert.equal(lines.effectiveLength('[[pos:85]] ก', false), 12);   // โหมด gpu นับส่วนนำด้วย
});
test('QA-34 G10 เทียบค่าที่ปัดแล้ว: 1199/2000 = 59.95 → แสดง 60.0 → ไม่แดง (ตามที่ DESIGN §ตารางการตัดสินใจ กำหนด)', () => {
  const c = { ok: 1199, warn: 0, alert: 801 };
  assert.equal(rules.computeOkRate(c), '60.0');
  assert.equal(rules.isRed(rules.computeOkRate(c)), false);
  const d = { ok: 1198, warn: 0, alert: 802 };   // 59.9 ตรง
  assert.equal(rules.computeOkRate(d), '59.9'); assert.equal(rules.isRed('59.9'), true);
});
