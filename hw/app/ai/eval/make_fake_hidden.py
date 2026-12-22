"""สร้างชุด "hidden_eval ปลอม" จาก validation ที่เลือก สำหรับซ้อมสคริปต์ (ห้ามใช้เป็นหลักฐาน · เขียนนอก repo)

  python make_fake_hidden.py --out <โฟลเดอร์ใหม่> --n 30 [--data-dir ...]
  -> <out>/hidden_eval/<id>.txt + manifest.csv (id,sha256 ของไฟล์) และ <out>/truth.json ({id: label})
"""
import argparse
import csv
import hashlib
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "data"))
import wisesight as ws  # noqa: E402
from common import SEED  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--n", type=int, default=30)
    ap.add_argument("--data-dir", default=None)
    a = ap.parse_args()
    out = Path(a.out)
    hd = out / "hidden_eval"
    hd.mkdir(parents=True, exist_ok=False)
    rows = ws.load_selected("validation", a.data_dir)
    rng = random.Random(SEED)
    # รวมทุกคลาสอย่างน้อยบางส่วน (q หายาก)
    q = [r for r in rows if r["label"] == "q"][:3]
    rest = rng.sample([r for r in rows if r["label"] != "q"], a.n - len(q))
    truth, man = {}, []
    for r in q + rest:
        i = hashlib.sha256(f"fake:{r['id']}".encode()).hexdigest()[:8]
        data = r["text"].encode("utf-8")
        (hd / f"{i}.txt").write_bytes(data)
        man.append((i, hashlib.sha256(data).hexdigest()))
        truth[i] = r["label"]
    with open(hd / "manifest.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "sha256"])
        w.writerows(man)
    (out / "truth.json").write_text(json.dumps(truth), encoding="utf-8")
    print(f"wrote {len(man)} files to {hd}")


if __name__ == "__main__":
    main()
