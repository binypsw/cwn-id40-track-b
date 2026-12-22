"""แปลงคำตอบ vLLM (/v1/chat/completions) เป็น answer = {label, conf_pct} · ใช้ร่วมกันใน run_eval / train_qwen / stub / test

ต้องให้ผลตรงกับ web/lib/confidence.js (ตรวจด้วย crosscheck_confidence.py) กติกา (DESIGN §7):
  1. parse message.content เป็น JSON -> label (trim + lower) · parse ไม่ได้ = ล้มเหลว (answer = null)
  2. หา token ที่ "ทับ" ช่วงตัวอักษรของค่า label ในข้อความที่ต่อจาก token (นับตามตำแหน่งตัวอักษร ไม่ใช่ตามลำดับ token)
     - ค่า neu แตกเป็น 2 token ("ne" + "u") ใน tokenizer ของ Qwen -> รวม logprob ทั้งสอง
     - ถ้า token ค่า label ถูกรวมกับตัวอักษรรอบข้าง (เช่น `neg"}`) token นั้นยังถูกนับทั้งก้อน (ไม่สามารถแยก logprob ได้)
  3. conf_pct = floor(exp(Σ logprob) × 100 + 1e-9) จำกัด 0..100
ความต่างจาก confidence.js ที่ตั้งใจ (ไม่เปลี่ยนผลในกรณีปกติ):
  - เลือกข้อความฐานจาก "ข้อความที่ต่อจาก token" ถ้าพบช่วงค่า label ที่ตรงกับ label ที่ parse ได้ (รองรับ token ท้าย <|im_end|>
    ที่ vLLM ใส่ใน logprobs แต่ไม่ใส่ใน content) ไม่เช่นนั้นถอยไปใช้ content
  - logprob ที่ไม่ใช่ตัวเลข/ไม่จำกัด (None, NaN) -> error bad_logprob ; -inf หรือ <= -9999 -> conf 0
"""
import json
import math
import re

_VALUE_RE = re.compile(r'"label"\s*:\s*"((?:[^"\\]|\\.)*)"')


def parse_label_content(content):
    """คืน label (trim + lower) หรือ None เมื่อ content ไม่ใช่ JSON object ที่มี label เป็นสตริง"""
    if not isinstance(content, str):
        return None
    t = content.strip()
    try:
        obj = json.loads(t)
    except Exception:
        a, b = t.find("{"), t.rfind("}")
        if a < 0 or b <= a:
            return None
        try:
            obj = json.loads(t[a:b + 1])
        except Exception:
            return None
    if not isinstance(obj, dict) or not isinstance(obj.get("label"), str):
        return None
    return obj["label"].strip().lower()


def find_label_value_span(text):
    """(start, end) ของ 'ค่า' label ในข้อความดิบ (ไม่รวมเครื่องหมายคำพูด) · ตำแหน่งนับเป็น code point"""
    m = _VALUE_RE.search(text)
    if not m:
        return None
    start = m.end() - 1 - len(m.group(1))
    return start, start + len(m.group(1))


def pick_label_tokens(tokens, text, span=None):
    span = span or find_label_value_span(text)
    if not span or span[1] <= span[0]:
        return None
    pos, picked = 0, []
    for t in tokens:
        s = t.get("token") if isinstance(t.get("token"), str) else ""
        a, b = pos, pos + len(s)
        pos = b
        if b > span[0] and a < span[1]:
            picked.append({"token": s, "logprob": t.get("logprob")})
    return picked or None


def conf_pct_from_logprobs(lps):
    s = sum(lps)
    if s == float("-inf") or s <= -9999:
        return 0
    v = math.floor(math.exp(s) * 100 + 1e-9)
    return max(0, min(100, v))


def answer_from_completion(resp):
    """resp = JSON ของ /v1/chat/completions (non-stream) -> (answer | None, raw, error | None)"""
    try:
        choice = resp["choices"][0]
        content = choice["message"]["content"]
        toks = choice["logprobs"]["content"]
        if not isinstance(toks, list):
            raise TypeError
    except Exception:
        return None, {"text": "", "logprobs": [], "completion_tokens": 0}, "bad_response"
    usage = resp.get("usage") or {}
    ct = usage.get("completion_tokens")
    raw = {"text": content if isinstance(content, str) else "", "logprobs": [], "completion_tokens": ct if isinstance(ct, int) else len(toks)}
    label = parse_label_content(content)
    if label is None:
        return None, raw, "label_parse_failed"
    concat = "".join(t.get("token") if isinstance(t.get("token"), str) else "" for t in toks)
    basis, span = content, find_label_value_span(content)
    cspan = find_label_value_span(concat)
    if cspan and concat[cspan[0]:cspan[1]].strip().lower() == label:
        basis, span = concat, cspan
    picked = pick_label_tokens(toks, basis, span)
    if not picked:
        return None, raw, "label_tokens_not_found"
    try:
        lps = [float(p["logprob"]) for p in picked]
        if any(math.isnan(x) or x == float("inf") for x in lps):
            raise ValueError
    except (TypeError, ValueError):
        return None, raw, "bad_logprob"
    raw["logprobs"] = [{"token": p["token"], "logprob": float(p["logprob"])} for p in picked]
    return {"label": label, "conf_pct": conf_pct_from_logprobs(lps)}, raw, None
