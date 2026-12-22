"""วัดคุณภาพผ่าน NGINX (ร่างที่ยังไม่เคยรันบน GPU)

hidden_eval:  python run_eval.py --model baseline --hidden-dir hidden_eval --manifest results/quality/manifest.csv \
                                 --out results/quality/baseline_predictions.jsonl
              python run_eval.py --model trained  ... --out results/quality/predictions.jsonl
validation:   python run_eval.py --model trained --val --split-json results/train/split.json --out results/train/val_predictions.jsonl

- ส่งตามลำดับ ORDER · 1 คำขอต่อ 1 รายการ · 4 คำขอพร้อมกัน · ไม่ส่งซ้ำ · ไม่เรียก upstream ตรง (ยิง 8080 เท่านั้น)
- baseline = ชื่อโมเดลฐาน (ไม่ใส่ adapter) · trained = voc
- ไม่สำเร็จ (HTTP != 200 · เกิน 60 วินาที · คำตอบแปลงไม่ได้) -> answer null + error นับเป็นตอบผิด ไม่ตัดทิ้ง
- API key อ่านจาก env AI_API_KEY (ห้ามฝังในไฟล์)
"""
import argparse
import csv
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "data"))
import wisesight as ws  # noqa: E402
from common import (BASE_MODEL, LABELS, TAG, answer_from_completion, build_messages, clean_text, iso_ms,  # noqa: E402
                    load_system_prompt, order_ids, text_sha256)
from metrics import compute_metrics  # noqa: E402  (โฟลเดอร์ eval/ อยู่ใน sys.path เมื่อรันสคริปต์นี้)

CONCURRENCY = 4
TIMEOUT_S = 60


def call(base, key, model, system_prompt, text):
    body = json.dumps({"model": model, "messages": build_messages(system_prompt, text), "temperature": 0, "max_tokens": 16,
                       "logprobs": True, "top_logprobs": 1}).encode()
    req = urllib.request.Request(base + "/v1/chat/completions", data=body, method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    t_send = time.time()
    status, hdrs, payload, err = 0, {}, None, None
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
            status, hdrs = r.status, dict(r.headers)
            payload = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        status, hdrs, err = e.code, dict(e.headers), f"http_{e.code}"
    except Exception as e:  # timeout / เชื่อมต่อไม่ได้ / JSON เสีย
        err = f"{type(e).__name__}"
    t_recv = time.time()
    return t_send, t_recv, status, hdrs, payload, err


def run_one(args, system_prompt, model, item):
    t_send, t_recv, status, hdrs, payload, err = call(args.base, args.key, model, system_prompt, item["text"])
    answer, raw = None, {"text": "", "logprobs": [], "completion_tokens": 0}
    if status == 200 and payload is not None:
        answer, raw, perr = answer_from_completion(payload)
        err = perr
    hl = {k.lower(): v for k, v in hdrs.items()}
    rec = {"tag": TAG, "id": item["id"], "model": args.model_label, "request_id": hl.get("x-request-id"),
           "x_upstream": hl.get("x-upstream"), "t_send": iso_ms(t_send), "t_recv": iso_ms(t_recv), "status": status,
           "raw": raw, "answer": answer, "error": err}
    if "truth" in item:
        rec["truth"] = item["truth"]
    return rec


def load_hidden(hidden_dir, manifest):
    with open(manifest, encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    by_id = {r["id"]: r for r in rows}
    items = {}
    for i, r in by_id.items():
        p = Path(hidden_dir) / f"{i}.txt"
        data = p.read_bytes()
        if hashlib.sha256(data).hexdigest() != r["sha256"]:
            print(f"WARN sha256 ไม่ตรง manifest: {i}", file=sys.stderr)
        items[i] = {"id": i, "text": data.decode("utf-8")}
    return [items[i] for i in order_ids(list(items))]


def load_val(split_json, data_dir=None):
    """validation ที่เลือก (800 แถว) จากไฟล์ parquet ในเครื่อง · ตรวจ sha256 ตรงกับ split.json · ไม่แตะ split test"""
    split = json.loads(Path(split_json).read_text(encoding="utf-8"))
    rows = {r["id"]: r for r in ws.load_selected("validation", data_dir)}
    out = []
    for e in split["val"]:
        r = rows[e["id"]]
        assert text_sha256(r["text"]) == e["sha256"], f"sha mismatch {e['id']}"
        out.append({"id": e["id"], "text": r["text"], "truth": {"label": r["label"]}})
    return out  # validation เรียงตาม id ใน split.json ไม่ใช้ ORDER


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True, choices=["baseline", "trained"])
    ap.add_argument("--base", default="http://127.0.0.1:8080")
    ap.add_argument("--hidden-dir", default="hidden_eval")
    ap.add_argument("--manifest", default="results/quality/manifest.csv")
    ap.add_argument("--val", action="store_true")
    ap.add_argument("--split-json", default="results/train/split.json")
    ap.add_argument("--data-dir", default=None, help="โฟลเดอร์ parquet ของ wisesight (สำหรับ --val)")
    ap.add_argument("--limit", type=int, default=0, help="ส่งเฉพาะ n รายการแรก (ซ้อมระบบเท่านั้น · ห้ามใช้ตอนวัดจริง)")
    ap.add_argument("--concurrency", type=int, default=CONCURRENCY, help="ค่ามาตรฐานของโจทย์ = 4")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    args.key = os.environ.get("AI_API_KEY", "")
    args.model_label = args.model
    model = BASE_MODEL if args.model == "baseline" else "voc"
    system_prompt = load_system_prompt()
    items = load_val(args.split_json, args.data_dir) if args.val else load_hidden(args.hidden_dir, args.manifest)
    if args.limit:
        items = items[:args.limit]
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    recs = []
    with ThreadPoolExecutor(max_workers=args.concurrency) as ex, open(args.out, "w", encoding="utf-8") as f:
        # map คงลำดับการส่งตาม ORDER · เขียนทีละบรรทัดทันทีที่ได้ (ไฟล์โตระหว่างรัน ให้ heartbeat/dashboard เห็นความคืบหน้า)
        for r in ex.map(lambda it: run_one(args, system_prompt, model, it), items):
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
            f.flush()
            recs.append(r)
    bad = sum(1 for r in recs if r["answer"] is None)
    print(f"wrote {len(recs)} lines to {args.out} (answer=null: {bad})")
    if args.val:
        print(json.dumps(compute_metrics([r["truth"]["label"] for r in recs], [r["answer"] for r in recs]), ensure_ascii=False))


if __name__ == "__main__":
    main()
