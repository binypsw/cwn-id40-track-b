'use strict';
// กติกา R1-R4 + G7 + G9 + G10 เป็นฟังก์ชันบริสุทธิ์ (ชุดเดียวทั้ง mock/GPU)
const LABELS = ['pos', 'neu', 'neg', 'q'];
const STATUSES = ['OK', 'WARN', 'ALERT', 'INVALID'];

// opts.bugMode เปิดบั๊กตั้งใจ B1 (R1) และ B2 (R3) เท่านั้น · ค่าเริ่มต้น false
function computeStatus(input, opts) {
  const bug = !!(opts && opts.bugMode);
  const label = input.label;
  const conf = input.confPct;
  const L = input.length;
  // R4 (INVALID สำคัญสุดตาม G7)
  if (!(L >= 3) || !LABELS.includes(label)) return 'INVALID';
  if (label === 'neg') {
    // R1 (B1: ใช้ > 80 แทน >= 80)
    const alert = bug ? conf > 80 : conf >= 80;
    return alert ? 'ALERT' : 'WARN';
  }
  if (label === 'q') return 'WARN'; // R2
  // R3 pos/neu (B2: ใช้ > 50 แทน >= 50)
  const ok = bug ? conf > 50 : conf >= 50;
  return ok ? 'OK' : 'WARN';
}

// G9: ok / (ok+warn+alert) x 100 ปัดครึ่งขึ้น 1 ตำแหน่ง ด้วยจำนวนเต็มล้วน · คืนหน่วยสิบเป็นจำนวนเต็ม หรือ null เมื่อหาร 0
function okRateTenths(c) {
  const den = c.ok + c.warn + c.alert;
  if (den === 0) return null;
  const num = c.ok * 1000;
  return Math.floor((2 * num + den) / (2 * den));
}

function computeOkRate(c) {
  const t = okRateTenths(c);
  if (t === null) return 'NA';
  return `${Math.floor(t / 10)}.${t % 10}`;
}

// G10: แดงเมื่อต่ำกว่า 60.0 (เทียบค่าที่ปัดแล้วที่แสดงบนหน้า) · NA ไม่แดง
function isRed(okRate) {
  if (okRate === 'NA' || okRate === null || okRate === undefined) return false;
  const s = String(okRate);
  const m = /^(\d+)\.(\d)$/.exec(s);
  const tenths = m ? parseInt(m[1], 10) * 10 + parseInt(m[2], 10) : Math.round(parseFloat(s) * 10);
  return tenths < 600;
}

function validOverrideReason(reason) {
  if (typeof reason !== 'string') return false;
  return [...reason.trim()].length >= 10; // G8 นับ code point หลัง trim
}

module.exports = { LABELS, STATUSES, computeStatus, computeOkRate, okRateTenths, isRed, validOverrideReason };
