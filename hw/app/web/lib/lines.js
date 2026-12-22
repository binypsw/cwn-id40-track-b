'use strict';
// แยกบรรทัดและตรวจ G1 G2 G3 (DESIGN §8.5)
const MOCK_PREFIX = /^\[\[([^\]:\s]*):(\d{1,3})\]\] ?/;

function cpLen(s) {
  return [...s].length;
}

// L = จำนวน code point หลัง trim · โหมด mock ไม่นับส่วนนำ [[label:conf]] และช่องว่างตัวที่ 1 ที่ตามมา
function effectiveLength(body, mockMode) {
  let s = body;
  if (mockMode) {
    const m = MOCK_PREFIX.exec(s);
    if (m) s = s.slice(m[0].length);
  }
  return cpLen(s.trim());
}

function reject(code, message) {
  return { ok: false, code, message };
}

// คืน {ok:true, lines:[{body, length}]} หรือ {ok:false, code, message}
function parseSubmission(input, opts) {
  const mockMode = !!(opts && opts.mockMode);
  const urgent = !!(opts && opts.urgent);
  let raw;
  if (Array.isArray(input)) raw = input.map((x) => String(x));
  else {
    let t = String(input === undefined || input === null ? '' : input).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (t.endsWith('\n')) t = t.slice(0, -1); // ตัด terminator ท้ายสุดได้ 1 ตัว
    raw = t.split('\n');
  }
  if (raw.length === 0) return reject('G1', 'ชุดต้องมีอย่างน้อย 1 รายการ (G1)');
  if (raw.length === 1 && raw[0].trim() === '') return reject('G1', 'ไม่มีข้อความ ชุดต้องมี 1-30 รายการ (G1)');
  if (raw.length > 30) return reject('G1', `ชุดมี ${raw.length} รายการ เกิน 30 (G1)`);
  if (urgent && raw.length > 5) return reject('G3', `ชุดด่วนมี ${raw.length} รายการ เกิน 5 (G3)`);
  const lines = [];
  for (let i = 0; i < raw.length; i++) {
    const body = raw[i].trim();
    if (body.includes('\u0000')) return reject('G2', `บรรทัดที่ ${i + 1} มีอักขระที่ใช้ไม่ได้ (G2)`);
    const length = effectiveLength(body, mockMode);
    if (body === '' || length === 0) return reject('G2', `บรรทัดที่ ${i + 1} ว่าง (G2)`);
    if (length > 500) return reject('G2', `บรรทัดที่ ${i + 1} ยาว ${length} ตัวอักษร เกิน 500 (G2)`);
    lines.push({ body, length });
  }
  return { ok: true, lines };
}

module.exports = { parseSubmission, effectiveLength, MOCK_PREFIX };
