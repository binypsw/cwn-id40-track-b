"""ตรวจตัวเองก่อนส่ง: K7 · K8 · K9 (บางส่วน) บนไฟล์ผลที่ผลิตแล้ว (ไม่ใช้เป็นหลักฐานแทน hw_checker)

  python check_evidence.py --access-log results/serving/nginx_access.log \
     --predictions results/quality/baseline_predictions.jsonl results/quality/predictions.jsonl \
     [--loadgen results/serving/loadgen_raw.jsonl] [--manifest results/quality/manifest.csv] \
     [--hosts 127.0.0.1] [--ports 8001,8002]

K7  request_id ทุกตัวในไฟล์ผลพบใน nginx_access.log 1:1 · x_upstream == $upstream_addr · |เวลาจบฝั่งผู้เรียก − $msec| ≤ 2.0 s
K8  $upstream_addr ทุกบรรทัดเป็น host:port ที่อนุญาต (เมื่อลองซ้ำมีหลายที่อยู่คั่นด้วยจุลภาค ทุกที่อยู่ต้องอยู่ในรายการ) ·
    ใน predictions แต่ละกลุ่ม GPU (พอร์ตแรก = GPU 0 · พอร์ตที่สอง = GPU 1) ได้ ≥ 20% ของคำขอ
K9  ครบตาม manifest ไม่ซ้ำ · schema · answer คำนวณซ้ำจาก raw ได้ตรง (label จาก raw.text · conf จาก raw.logprobs) · conf และ logprob ไม่คงที่ ·
    คำตอบ null ถูกนับ (รายงานจำนวน)
(ตอนซ้อมใน Docker: --hosts host.docker.internal-ip --ports 18101,18102 ตามค่า $upstream_addr ที่เห็นจริง)
"""
import argparse
import calendar
import csv
import json
import math
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from parse_answer import parse_label_content  # noqa: E402

TAG = "hw-40b-0f4bd9"
FIELDS = ["tag", "id", "model", "request_id", "x_upstream", "t_send", "t_recv", "status", "raw", "answer", "error"]


def ms(iso):
    d = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%S.%fZ")
    return calendar.timegm(d.timetuple()) * 1000 + d.microsecond // 1000


def read_jsonl(p):
    return [json.loads(x) for x in Path(p).read_text(encoding="utf-8").splitlines() if x.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--access-log", required=True)
    ap.add_argument("--predictions", nargs="*", default=[])
    ap.add_argument("--loadgen", default=None)
    ap.add_argument("--manifest", default=None)
    ap.add_argument("--hosts", default="127.0.0.1")
    ap.add_argument("--ports", default="8001,8002")
    ap.add_argument("--time-tol", type=float, default=2.0)
    a = ap.parse_args()
    hosts, ports = a.hosts.split(","), a.ports.split(",")
    allowed = {f"{h}:{p}" for h in hosts for p in ports}
    bad = []

    log = {}
    dup = 0
    for line in Path(a.access_log).read_text(encoding="utf-8").splitlines():
        f = line.split("|")
        if len(f) != 9:
            bad.append(f"access log รูปแบบผิด: {line[:80]}")
            continue
        if f[0] in log:
            dup += 1
        log[f[0]] = {"msec": float(f[1]), "upstream": f[2], "status": f[5], "tag": f[8]}
    print(f"nginx_access.log: {len(log)} บรรทัด (request_id ซ้ำ {dup})")
    if dup:
        bad.append(f"request_id ซ้ำใน access log {dup}")
    no_up = [k for k, v in log.items() if v["upstream"] == "-"]
    if no_up:
        print(f"WARN: {len(no_up)} บรรทัดไม่มี upstream ('-' เช่น 401) — K8 อาจนับเป็นปัญหา ควรไม่มีในล็อกจริง")
    for k, v in log.items():
        if v["tag"] != TAG:
            bad.append(f"tag ผิด {k}")
            break
        for u in [x.strip() for x in v["upstream"].replace(" : ", ", ").split(",")]:
            if u != "-" and u not in allowed:
                bad.append(f"K8: upstream นอกรายการ {u} (request {k})")
                break

    def check_calls(name, rows, end_key):
        seen = {}
        n_miss = n_up = n_time = 0
        for r in rows:
            rid = r.get("request_id")
            if not rid:
                continue
            seen[rid] = seen.get(rid, 0) + 1
            L = log.get(rid)
            if L is None:
                n_miss += 1
                continue
            if r.get("x_upstream") != L["upstream"]:
                n_up += 1
            if r.get(end_key):
                if abs(ms(r[end_key]) / 1000.0 - L["msec"]) > a.time_tol:
                    n_time += 1
        n_dup = sum(1 for v in seen.values() if v > 1)
        print(f"K7 {name}: แถว {len(rows)} · request_id {len(seen)} · ไม่พบใน log {n_miss} · x_upstream ไม่ตรง {n_up} · เวลาต่าง > {a.time_tol}s {n_time} · request_id ซ้ำในไฟล์ {n_dup}")
        for label, v in (("ไม่พบใน log", n_miss), ("x_upstream ไม่ตรง", n_up), ("เวลาต่าง", n_time), ("request_id ซ้ำ", n_dup)):
            if v:
                bad.append(f"K7 {name}: {label} {v}")
        return seen

    manifest_ids = None
    if a.manifest:
        manifest_ids = [r["id"] for r in csv.DictReader(open(a.manifest, encoding="utf-8", newline=""))]
    all_rids = {}
    for p in a.predictions:
        rows = read_jsonl(p)
        name = Path(p).name
        for r in rows:
            miss = [k for k in FIELDS if k not in r]
            if miss:
                bad.append(f"K9 {name}: ขาดช่อง {miss}")
                break
        exp_model = "baseline" if "baseline" in name else ("trained" if name.startswith("predictions") else None)
        if exp_model and any(r["model"] != exp_model for r in rows):
            bad.append(f"K9 {name}: ช่อง model ไม่ใช่ {exp_model}")
        if any(r["tag"] != TAG for r in rows):
            bad.append(f"K9 {name}: tag ผิด")
        ids = [r["id"] for r in rows]
        if len(set(ids)) != len(ids):
            bad.append(f"K9 {name}: id ซ้ำ")
        if manifest_ids is not None and set(ids) != set(manifest_ids):
            bad.append(f"K9 {name}: id ไม่ครบตาม manifest ({len(set(ids))}/{len(manifest_ids)})")
        for rid, c in check_calls(name, rows, "t_recv").items():
            all_rids[rid] = all_rids.get(rid, 0) + c
        # K9 recompute
        mism = 0
        confs, lps = set(), set()
        nulls = sum(1 for r in rows if r["answer"] is None)
        for r in rows:
            if r["answer"] is None:
                continue
            lab = parse_label_content(r["raw"]["text"])
            lp = [x["logprob"] for x in r["raw"]["logprobs"]]
            conf = max(0, min(100, math.floor(math.exp(sum(lp)) * 100 + 1e-9)))
            if lab != r["answer"]["label"] or conf != r["answer"]["conf_pct"]:
                mism += 1
            confs.add(r["answer"]["conf_pct"])
            lps.update(round(x, 6) for x in lp)
        print(f"K9 {name}: answer=null {nulls}/{len(rows)} · คำนวณซ้ำไม่ตรง {mism} · conf ต่างกัน {len(confs)} ค่า · logprob ต่างกัน {len(lps)} ค่า")
        if mism:
            bad.append(f"K9 {name}: answer คำนวณซ้ำจาก raw ไม่ตรง {mism}")
        if len(confs) <= 1 or len(lps) <= 1:
            bad.append(f"K9 {name}: conf/logprob เป็นค่าคงที่")
        cnt = {p_: 0 for p_ in ports}
        tot = 0
        for r in rows:
            if r.get("x_upstream"):
                tot += 1
                last = r["x_upstream"].split(",")[-1].strip().rsplit(":", 1)[-1]
                if last in cnt:
                    cnt[last] += 1
        shares = {p_: (c / tot if tot else 0) for p_, c in cnt.items()}
        print(f"K8 {name}: สัดส่วนต่อ upstream " + " ".join(f"{p_}={s * 100:.1f}%" for p_, s in shares.items()))
        for p_, s in shares.items():
            if s < 0.20:
                bad.append(f"K8 {name}: พอร์ต {p_} ได้ {s * 100:.1f}% < 20%")
    if a.loadgen:
        rows = read_jsonl(a.loadgen)
        check_calls("loadgen_raw.jsonl", rows, "t_end")
        for r in rows:
            if r["tag"] != TAG:
                bad.append("loadgen tag ผิด")
                break
    print("RESULT:", "FAIL" if bad else "PASS")
    for b in bad:
        print("  -", b)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
