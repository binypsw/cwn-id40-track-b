'use strict';
// X-Upstream อาจเป็นรายการ "a:9000, b:9000" เมื่อ NGINX ลองตัวอื่นต่อ: ตัวสุดท้าย = ที่ตอบ ตัวก่อนหน้า = ล้มเหลว
function parseUpstreamHeader(h) {
  if (!h || h === '-') return { final: null, failed: [] };
  const parts = String(h).split(/\s*,\s*|\s+:\s+/).map((x) => x.trim()).filter((x) => x && x !== '-');
  if (!parts.length) return { final: null, failed: [] };
  return { final: parts[parts.length - 1], failed: parts.slice(0, -1) };
}

// สถานะ up/down ตาม DESIGN: ล้มเหลวล่าสุด หรือไม่มีคำตอบใน 30 วินาทีขณะที่ตัวอื่นมี
function upstreamState(row, others, nowMs) {
  const ok = row.last_ok ? new Date(row.last_ok).getTime() : null;
  const fail = row.last_fail ? new Date(row.last_fail).getTime() : null;
  if (fail !== null && (ok === null || fail > ok)) return 'down';
  const recentOk = ok !== null && nowMs - ok <= 30000;
  if (!recentOk) {
    const otherRecent = others.some((o) => o.last_ok && nowMs - new Date(o.last_ok).getTime() <= 30000);
    if (otherRecent) return 'down';
  }
  return 'up';
}

module.exports = { parseUpstreamHeader, upstreamState };
