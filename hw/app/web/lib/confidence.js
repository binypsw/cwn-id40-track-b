'use strict';
// แปลงคำตอบ vLLM เป็น {label, conf_pct} · ห้ามให้โมเดลพิมพ์ความมั่นใจเอง

function parseLabelContent(content) {
  if (typeof content !== 'string') return null;
  let obj;
  const t = content.trim();
  try {
    obj = JSON.parse(t);
  } catch (e) {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { obj = JSON.parse(t.slice(a, b + 1)); } catch (e2) { return null; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || typeof obj.label !== 'string') return null;
  return obj.label.trim().toLowerCase();
}

// หาช่วงตำแหน่งตัวอักษร [start,end) ของ "ค่า" ของ label ในข้อความดิบ
function findLabelValueSpan(text) {
  const m = /"label"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(text);
  if (!m) return null;
  const start = m.index + m[0].length - 1 - m[1].length;
  return { start, end: start + m[1].length };
}

// tokens: [{token, logprob}] · คืน token ที่ทับช่วงค่า label (นับตามตำแหน่งตัวอักษรของข้อความที่ต่อ token)
function pickLabelTokens(tokens, text) {
  const span = findLabelValueSpan(text);
  if (!span || span.end <= span.start) return null;
  let pos = 0;
  const picked = [];
  for (const t of tokens) {
    const s = typeof t.token === 'string' ? t.token : '';
    const a = pos;
    const b = pos + s.length;
    pos = b;
    if (b > span.start && a < span.end) picked.push({ token: s, logprob: t.logprob });
  }
  return picked.length ? picked : null;
}

function confPctFromLogprobs(logprobs) {
  let sum = 0;
  for (const x of logprobs) sum += x;
  const v = Math.floor(Math.exp(sum) * 100 + 1e-9);
  return Math.max(0, Math.min(100, v));
}

// resp = JSON ตอบกลับของ /v1/chat/completions · คืน {ok:true,label,confPct,raw} หรือ {ok:false,error}
function parseCompletion(resp) {
  try {
    const choice = resp && resp.choices && resp.choices[0];
    const content = choice && choice.message && choice.message.content;
    const label = parseLabelContent(content);
    if (label === null) return { ok: false, error: 'label_parse_failed' };
    const toks = choice.logprobs && Array.isArray(choice.logprobs.content) ? choice.logprobs.content : null;
    if (!toks) return { ok: false, error: 'no_logprobs' };
    const concat = toks.map((t) => (typeof t.token === 'string' ? t.token : '')).join('');
    // ใช้ข้อความที่ต่อจาก token หากตรงกับ content (ตำแหน่งตรงกัน) ไม่เช่นนั้นใช้ content
    const basis = concat.trim() === String(content).trim() ? concat : String(content);
    const picked = pickLabelTokens(toks, basis);
    if (!picked) return { ok: false, error: 'label_tokens_not_found' };
    const lps = picked.map((p) => Number(p.logprob));
    if (lps.some((x) => !Number.isFinite(x))) return { ok: false, error: 'bad_logprob' };
    return {
      ok: true,
      label,
      confPct: confPctFromLogprobs(lps),
      raw: {
        text: String(content),
        logprobs: picked.map((p) => ({ token: p.token, logprob: Number(p.logprob) })),
        completion_tokens: resp.usage && Number.isFinite(resp.usage.completion_tokens) ? resp.usage.completion_tokens : toks.length,
      },
    };
  } catch (e) {
    return { ok: false, error: 'parse_exception' };
  }
}

module.exports = { parseLabelContent, findLabelValueSpan, pickLabelTokens, confPctFromLogprobs, parseCompletion };
