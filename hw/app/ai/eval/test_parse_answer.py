"""ทดสอบ parse_answer.py ด้วย tokenization ของ Qwen3 จริง · รัน: TOK_DIR=<โฟลเดอร์ tokenizer> python -m unittest test_parse_answer.py
(ไม่มี TOK_DIR = ดาวน์โหลด tokenizer ของ Qwen/Qwen3-4B-Instruct-2507 จาก HF · ไม่มี transformers = ข้ามชุดที่ใช้ tokenizer จริง)"""
import math
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from parse_answer import answer_from_completion, conf_pct_from_logprobs, find_label_value_span, parse_label_content  # noqa: E402

try:
    from transformers import AutoTokenizer
    TOK = AutoTokenizer.from_pretrained(os.environ.get("TOK_DIR") or "Qwen/Qwen3-4B-Instruct-2507")
except Exception:  # noqa: BLE001
    TOK = None


def resp_from_tokens(tokens, lps, content=None, usage=True):
    """สร้างคำตอบแบบ vLLM จากรายการ token string + logprob"""
    content = "".join(t for t in tokens if t != "<|im_end|>") if content is None else content
    r = {"choices": [{"message": {"content": content}, "logprobs": {"content": [{"token": t, "logprob": lp} for t, lp in zip(tokens, lps)]}}]}
    if usage:
        r["usage"] = {"completion_tokens": len(tokens)}
    return r


def real_resp(text, lp_by_index=None, eos=False, default_lp=-0.001):
    """tokenize ข้อความที่โมเดล 'สร้าง' ด้วย tokenizer จริง แล้วกำหนด logprob ตาม index"""
    ids = TOK(text, add_special_tokens=False)["input_ids"]
    toks = [TOK.decode([i]) for i in ids]
    lps = [(lp_by_index or {}).get(i, default_lp) for i in range(len(toks))]
    if eos:
        toks.append("<|im_end|>")
        lps.append(-0.0003)
    return resp_from_tokens(toks, lps, content=text), toks


class Units(unittest.TestCase):
    def test_exact_percent_every_integer(self):
        for p in range(1, 101):  # exp(ln(p/100))*100 อาจได้ p-1e-14 · ต้องไม่ปัดลงเป็น p-1
            self.assertEqual(conf_pct_from_logprobs([math.log(p / 100)]), p, p)

    def test_floor_not_round_and_clamp(self):
        self.assertEqual(conf_pct_from_logprobs([math.log(0.9399)]), 93)
        self.assertEqual(conf_pct_from_logprobs([1e-6]), 100)
        self.assertEqual(conf_pct_from_logprobs([-9999.0]), 0)
        self.assertEqual(conf_pct_from_logprobs([float("-inf")]), 0)
        self.assertEqual(conf_pct_from_logprobs([0.0, -0.0]), 100)

    def test_value_span(self):
        t = '{"label": "neg"}'
        s = find_label_value_span(t)
        self.assertEqual(t[s[0]:s[1]], "neg")
        t = '{ "label" :  "q" }'
        s = find_label_value_span(t)
        self.assertEqual(t[s[0]:s[1]], "q")

    def test_parse_label_variants(self):
        self.assertEqual(parse_label_content('{"label": " Neg "}'), "neg")
        self.assertEqual(parse_label_content('```json\n{"label": "pos"}\n```'), "pos")
        self.assertEqual(parse_label_content('{"label": "neg", "reason": "x"}'), "neg")
        for bad in ['{"label": "ne', "neg", "", '{"label": 3}', "[1]", '{"lab": "neg"}', None, 5]:
            self.assertIsNone(parse_label_content(bad), bad)


class Synthetic(unittest.TestCase):
    """token ที่เขียนมือ (กรณีที่ tokenizer ของ Qwen ไม่สร้างเอง แต่ต้องทนทาน)"""

    def test_value_merged_with_closing(self):  # neg"} เป็น token เดียว -> นับทั้งก้อน
        r = resp_from_tokens(['{"', "label", '":', ' "', 'neg"}'], [-0.01, -0.0, -0.0, -0.0, math.log(0.8)])
        a, raw, e = answer_from_completion(r)
        self.assertEqual((a, e), ({"label": "neg", "conf_pct": 80}, None))
        self.assertEqual([p["token"] for p in raw["logprobs"]], ['neg"}'])

    def test_value_merged_with_opening(self):  # ' "neg' เป็น token เดียว
        r = resp_from_tokens(['{"', "label", '":', ' "neg', '"}'], [-0.01, 0, 0, math.log(0.5), -0.2])
        a, raw, e = answer_from_completion(r)
        self.assertEqual(a["conf_pct"], 50)
        self.assertEqual([p["token"] for p in raw["logprobs"]], [' "neg'])

    def test_value_split_in_pieces(self):
        r = resp_from_tokens(['{"', "label", '":', ' "', "n", "e", "g", '"}'], [-1, 0, 0, 0, math.log(0.9), math.log(0.9), math.log(0.5), -3])
        a, raw, e = answer_from_completion(r)
        self.assertEqual(a["conf_pct"], int(math.floor(0.9 * 0.9 * 0.5 * 100 + 1e-9)))  # 40
        self.assertEqual(len(raw["logprobs"]), 3)

    def test_compact_quote_token_before_value_not_counted(self):  # ":" ลงท้ายด้วย " ก่อนค่า แต่ไม่ทับค่า
        r = resp_from_tokens(['{"', "label", '":"', "neg", '"}'], [-5, -5, -5, math.log(0.7), -5])
        a, raw, e = answer_from_completion(r)
        self.assertEqual(a["conf_pct"], 70)
        self.assertEqual([p["token"] for p in raw["logprobs"]], ["neg"])

    def test_errors(self):
        self.assertEqual(answer_from_completion({})[2], "bad_response")
        self.assertEqual(answer_from_completion({"choices": [{"message": {"content": "{}"}}]})[2], "bad_response")
        r = resp_from_tokens(["no", " json"], [-1, -1])
        self.assertEqual(answer_from_completion(r)[2], "label_parse_failed")
        r = resp_from_tokens(['{"', "label", '":', ' "', "neg", '"}'], [0, 0, 0, 0, None, 0])
        self.assertEqual(answer_from_completion(r)[2], "bad_logprob")
        r = resp_from_tokens(["x"], [-1], content='{"label": "neg"}')  # token ไม่ตรง content เลย -> ใช้ offset ของ content: ไม่เจอ token
        a, raw, e = answer_from_completion(r)
        self.assertIsNone(a)
        self.assertEqual(e, "label_tokens_not_found")

    def test_usage_missing_falls_back_to_token_count(self):
        r = resp_from_tokens(['{"', "label", '":', ' "', "pos", '"}'], [0] * 6, usage=False)
        self.assertEqual(answer_from_completion(r)[1]["completion_tokens"], 6)

    def test_inf_and_sentinel(self):
        r = resp_from_tokens(['{"', "label", '":', ' "', "pos", '"}'], [0, 0, 0, 0, -9999.0, 0])
        self.assertEqual(answer_from_completion(r)[0]["conf_pct"], 0)


@unittest.skipIf(TOK is None, "ไม่มี tokenizer จริง")
class RealQwenTokenization(unittest.TestCase):
    def test_all_labels_standard_and_eos(self):
        for lab in ["pos", "neu", "neg", "q"]:
            for eos in (False, True):
                text = '{"label": "%s"}' % lab
                r, toks = real_resp(text, eos=eos)
                idx = [i for i, t in enumerate(toks) if t not in ('{"', "label", '":', ' "', '"}', "<|im_end|>")]
                for p in (0.99, 0.37, 0.05):
                    r, toks = real_resp(text, {idx[0]: math.log(p)} if len(idx) == 1 else {idx[0]: math.log(p), idx[1]: -0.0}, eos=eos)
                    a, raw, e = answer_from_completion(r)
                    self.assertIsNone(e)
                    self.assertEqual(a, {"label": lab, "conf_pct": int(math.floor(p * 100 + 1e-9))})
                    self.assertEqual("".join(x["token"] for x in raw["logprobs"]), lab)
                    self.assertEqual(raw["completion_tokens"], len(toks))

    def test_neu_is_two_tokens_both_counted(self):
        text = '{"label": "neu"}'
        ids = TOK(text, add_special_tokens=False)["input_ids"]
        toks = [TOK.decode([i]) for i in ids]
        self.assertEqual(toks, ['{"', "label", '":', ' "', "ne", "u", '"}'])  # ยืนยัน tokenization จริงของ Qwen3
        r, _ = real_resp(text, {4: math.log(0.8), 5: math.log(0.5)}, eos=True)
        a, raw, e = answer_from_completion(r)
        self.assertEqual(a["conf_pct"], 40)
        self.assertEqual([x["token"] for x in raw["logprobs"]], ["ne", "u"])

    def test_format_variants_from_tokenizer(self):
        cases = ['{"label":"neg"}', '{"label": "neg"}\n', '```json\n{"label": "neg"}\n```', '{ "label" : "neg" }',
                 '{"label": "neg", "reason": "x"}']
        for text in cases:
            ids = TOK(text, add_special_tokens=False)["input_ids"]
            toks = [TOK.decode([i]) for i in ids]
            k = toks.index("neg")
            r, _ = real_resp(text, {k: math.log(0.62)}, eos=True)
            a, raw, e = answer_from_completion(r)
            self.assertEqual((a["label"], a["conf_pct"], e), ("neg", 62, None), text)
            self.assertEqual([x["token"] for x in raw["logprobs"]], ["neg"], text)

    def test_uppercase_value_and_unknown_label_kept(self):
        r, toks = real_resp('{"label": "Neg"}', {toks_i: math.log(0.9) for toks_i in [4]})
        a, _, e = answer_from_completion(r)
        self.assertEqual((a["label"], a["conf_pct"]), ("neg", 90))
        r, toks = real_resp('{"label": "positive"}', {4: math.log(0.9)})
        a, _, e = answer_from_completion(r)
        self.assertEqual((a["label"], a["conf_pct"]), ("positive", 90))  # label นอกรายการเก็บตามจริง (web เข้า R4)

    def test_truncated_by_max_tokens(self):
        r, _ = real_resp('{"label": "ne')
        self.assertEqual(answer_from_completion(r)[2], "label_parse_failed")

    def test_thai_garbage_before_json(self):
        text = 'ตอบ: {"label": "q"}'
        ids = TOK(text, add_special_tokens=False)["input_ids"]
        toks = [TOK.decode([i]) for i in ids]
        k = toks.index("q")
        r, _ = real_resp(text, {k: math.log(0.33)})
        a, raw, e = answer_from_completion(r)
        self.assertEqual((a["label"], a["conf_pct"], e), ("q", 33, None))

    def test_byte_fallback_token_before_value_does_not_shift_offsets(self):
        # vLLM แสดง byte-fallback เป็นตัวอักษร U+FFFD (1 ตัว) ต่อ token แต่ข้อความจริงอาจเป็น 1 ตัวอักษรที่ประกอบจากหลาย token
        # ที่ก่อนค่า label ไม่มีภาษาไทยในรูปแบบที่คาดหวัง · กรณีนี้ทดสอบว่าเมื่อ token ก่อนหน้าไม่ตรงกับ content ผลลัพธ์ปลอดภัย (ไม่ crash)
        toks = ["\ufffd", "\ufffd", '{"', "label", '":', ' "', "neg", '"}']
        r = resp_from_tokens(toks, [-0.1] * 8, content='ก{"label": "neg"}')
        a, raw, e = answer_from_completion(r)
        # concat ไม่ตรง content แต่ค่า label ใน concat ยังหาเจอและตรงกับ label -> ใช้ concat ได้ conf จาก token "neg" ถูกต้อง
        self.assertEqual((a["label"], [x["token"] for x in raw["logprobs"]]), ("neg", ["neg"]))


if __name__ == "__main__":
    unittest.main()
