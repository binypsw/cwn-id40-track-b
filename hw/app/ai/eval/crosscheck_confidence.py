"""เทียบ parse_answer.py (Python) กับ web/lib/confidence.js (Node) บนชุดเวกเตอร์เดียวกัน

  python crosscheck_confidence.py [--fuzz 3000] [--web-lib ../../web/lib/confidence.js] [--tok-dir <tokenizer>]

เวกเตอร์ = (1) กรณีเขียนมือ/ตาม tokenization จริงของ Qwen3 (2) fuzz สุ่ม label/รูปแบบ/logprob · อ่านไฟล์ JS อย่างเดียว ไม่แก้
เทียบ: ok/error · label · conf_pct · raw.logprobs (token + logprob) · raw.completion_tokens · exit 1 ถ้ามีกรณีต่าง
"""
import argparse
import json
import math
import os
import random
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from parse_answer import answer_from_completion  # noqa: E402

NODE_RUNNER = r"""
const fs = require('fs');
const { parseCompletion } = require(process.argv[2]);
const vecs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
fs.writeFileSync(process.argv[4], JSON.stringify(vecs.map((v) => parseCompletion(v))));
"""


def mk(tokens, lps, content=None, usage=True):
    content = "".join(t for t in tokens if t != "<|im_end|>") if content is None else content
    r = {"choices": [{"message": {"content": content}, "logprobs": {"content": [{"token": t, "logprob": lp} for t, lp in zip(tokens, lps)]}}]}
    if usage:
        r["usage"] = {"completion_tokens": len(tokens)}
    return r


def vectors(tok, fuzz, seed=7):
    rng = random.Random(seed)
    vs = []
    forms = ['{"label": "%s"}', '{"label":"%s"}', '{"label": "%s"}\n', '```json\n{"label": "%s"}\n```', '{ "label" : "%s" }',
             '{"label": "%s", "reason": "x"}', 'ตอบ: {"label": "%s"}', '{"label": "%s"']
    labels = ["pos", "neu", "neg", "q", "Neg", "positive", "NEU", " neg", ""]
    for _ in range(fuzz):
        text = rng.choice(forms) % rng.choice(labels)
        if tok is not None:
            ids = tok(text, add_special_tokens=False)["input_ids"]
            toks = [tok.decode([i]) for i in ids]
        else:
            toks = [text[i:i + 3] for i in range(0, len(text), 3)]
        eos = rng.random() < 0.6
        lps = [-rng.random() * rng.choice([0.001, 0.1, 1, 6]) for _ in toks]
        if rng.random() < 0.05:
            lps[rng.randrange(len(lps))] = -9999.0
        if eos:
            toks = toks + ["<|im_end|>"]
            lps = lps + [-0.0002]
        vs.append(mk(toks, lps, content=text if rng.random() < 0.9 else text.strip(), usage=rng.random() < 0.9))
    for p in range(0, 101):  # ครบทุกเปอร์เซ็นต์ที่ขอบ epsilon
        vs.append(mk(['{"', "label", '":', ' "', "neg", '"}'], [0, 0, 0, 0, math.log(max(p, 0.5) / 100) if p else -50.0, 0]))
        vs.append(mk(['{"', "label", '":', ' "', "ne", "u", '"}'], [0, 0, 0, 0, math.log(max(p, 1) / 100), math.log(0.99), 0]))
    vs += [mk(['{"', "label", '":', ' "', 'neg"}'], [0, 0, 0, 0, -0.3]), mk(["x"], [-1], content='{"label": "neg"}'),
           {}, {"choices": []}, {"choices": [{"message": {"content": "{}"}}]}, mk(["a", "b"], [-1, -2])]
    return vs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fuzz", type=int, default=3000)
    ap.add_argument("--web-lib", default=str(Path(__file__).resolve().parents[2] / "web" / "lib" / "confidence.js"))
    ap.add_argument("--tok-dir", default=os.environ.get("TOK_DIR"))
    a = ap.parse_args()
    tok = None
    try:
        from transformers import AutoTokenizer
        tok = AutoTokenizer.from_pretrained(a.tok_dir or "Qwen/Qwen3-4B-Instruct-2507")
    except Exception as e:  # noqa: BLE001
        print("WARN ไม่มี tokenizer จริง ใช้ token สังเคราะห์:", repr(e)[:80])
    vs = vectors(tok, a.fuzz)
    with tempfile.TemporaryDirectory() as td:
        (Path(td) / "v.json").write_text(json.dumps(vs), encoding="utf-8")
        (Path(td) / "run.js").write_text(NODE_RUNNER, encoding="utf-8")
        subprocess.run(["node", str(Path(td) / "run.js"), str(Path(a.web_lib).resolve()), str(Path(td) / "v.json"), str(Path(td) / "o.json")], check=True)
        js = json.loads((Path(td) / "o.json").read_text(encoding="utf-8"))
    diffs = []
    stats = {"both_ok": 0, "both_err": 0}
    for i, (v, j) in enumerate(zip(vs, js)):
        ans, raw, err = answer_from_completion(v)
        if (ans is not None) != bool(j["ok"]):
            diffs.append((i, "ok", err, j.get("error"), v))
        elif ans is None:
            stats["both_err"] += 1
            if err != j.get("error") and not (err in ("bad_response",) and j.get("error") in ("no_logprobs", "parse_exception", "label_parse_failed")):
                diffs.append((i, "errcode(info)", err, j.get("error"), None))
        else:
            stats["both_ok"] += 1
            jr = j["raw"]
            same = (ans["label"] == j["label"] and ans["conf_pct"] == j["confPct"]
                    and [(x["token"], x["logprob"]) for x in raw["logprobs"]] == [(x["token"], x["logprob"]) for x in jr["logprobs"]]
                    and raw["completion_tokens"] == jr["completion_tokens"] and raw["text"] == jr["text"])
            if not same:
                diffs.append((i, "value", ans, j, v))
    hard = [d for d in diffs if d[1] != "errcode(info)"]
    print(f"vectors={len(vs)} {stats} hard_diffs={len(hard)} error_code_name_diffs={len(diffs) - len(hard)}")
    for d in hard[:8]:
        print("DIFF", json.dumps(d[:4], ensure_ascii=False, default=str)[:400])
    return 1 if hard else 0


if __name__ == "__main__":
    sys.exit(main())
