"""ตรวจ K6 ก่อนเช่าเครื่อง: split.json ต้องไม่ซ้ำกับชุดวัดผลลับ

  python check_leak.py --zip _kit/hidden_eval/hidden_eval_p02_voice_of_customer.zip \
      --extract-dir <โฟลเดอร์ใหม่ที่ยังไม่มี> --split-json results/train/split.json [--data-dir ...]

- zip เป็นข้อมูลที่ไม่เชื่อถือ: แตกลงโฟลเดอร์ใหม่ของมันเอง · รับเฉพาะชื่อ hidden_eval/<id>.txt และ hidden_eval/manifest.csv
  (กัน zip-slip) · ไม่ส่งเนื้อหาไปบริการภายนอกใด ๆ · ห้าม commit โฟลเดอร์ที่แตกออกมา
- เทียบ sha256 ของข้อความหลัง trim (เกณฑ์ K6) กับ split.json · เทียบเพิ่มแบบ normalize (NFKC · ยุบช่องว่าง · lower) เป็นคำเตือน
- เทียบเพิ่มกับ "ทุกแถว" ของ train/validation (ไม่ใช่เฉพาะแถวที่เลือก) เป็นข้อมูลเสริม
- ตรวจ manifest.csv: id ตรงกับไฟล์ · sha256 ของไฟล์ตรงกับ manifest · จำนวน 200
- exit code 1 เมื่อพบข้อความซ้ำ (ตามเกณฑ์ trim) หรือ manifest ไม่ตรง
"""
import argparse
import csv
import hashlib
import json
import re
import sys
import unicodedata
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import wisesight as ws  # noqa: E402
from common import text_sha256  # noqa: E402

NAME_OK = re.compile(r"^hidden_eval/([0-9a-f]{8}\.txt|manifest\.csv)$")


def norm(t):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", t)).strip().lower()


def sha(t):
    return hashlib.sha256(t.encode("utf-8")).hexdigest()


def safe_extract(zip_path, dest):
    dest = Path(dest)
    if dest.exists() and any(dest.iterdir()):
        sys.exit(f"--extract-dir ต้องเป็นโฟลเดอร์ใหม่/ว่าง: {dest}")
    dest.mkdir(parents=True, exist_ok=True)
    n = 0
    with zipfile.ZipFile(zip_path) as z:
        for info in z.infolist():
            if info.is_dir():
                continue
            if not NAME_OK.match(info.filename):
                print(f"WARN ข้ามไฟล์ที่ชื่อไม่คาดหวัง: {info.filename!r}")
                continue
            if info.file_size > 1_000_000:
                print(f"WARN ข้ามไฟล์ใหญ่ผิดปกติ: {info.filename}")
                continue
            target = dest / info.filename
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(z.read(info))
            n += 1
    return n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zip", required=True)
    ap.add_argument("--extract-dir", required=True)
    ap.add_argument("--split-json", required=True)
    ap.add_argument("--data-dir", default=None, help="ถ้าระบุ จะเทียบกับทุกแถวของ train/validation ด้วย")
    ap.add_argument("--expect", type=int, default=200)
    a = ap.parse_args()

    n = safe_extract(a.zip, a.extract_dir)
    hdir = Path(a.extract_dir) / "hidden_eval"
    problems = 0
    with open(hdir / "manifest.csv", encoding="utf-8", newline="") as f:
        manifest = list(csv.DictReader(f))
    ids = [r["id"] for r in manifest]
    files = sorted(p.stem for p in hdir.glob("*.txt"))
    print(f"extracted {n} files · manifest rows {len(manifest)} · txt files {len(files)}")
    if len(manifest) != a.expect or len(set(ids)) != len(ids):
        print(f"FAIL manifest: จำนวน {len(manifest)} (คาดหวัง {a.expect}) หรือ id ซ้ำ")
        problems += 1
    if set(ids) != set(files):
        print(f"FAIL manifest id กับไฟล์ไม่ตรงกัน: เฉพาะ manifest {sorted(set(ids) - set(files))[:5]} · เฉพาะไฟล์ {sorted(set(files) - set(ids))[:5]}")
        problems += 1
    bad = 0
    texts = {}
    for r in manifest:
        p = hdir / f"{r['id']}.txt"
        if not p.exists():
            continue
        data = p.read_bytes()
        if hashlib.sha256(data).hexdigest() != r["sha256"]:
            bad += 1
        texts[r["id"]] = data.decode("utf-8")
    print(f"manifest sha256 (ไบต์ของไฟล์): ไม่ตรง {bad} จาก {len(manifest)}")
    problems += bad > 0
    lens = [len(t.strip()) for t in texts.values()]
    print(f"ความยาวข้อความ (หลัง trim): min {min(lens)} max {max(lens)}  (โจทย์ 3–500)")

    split = json.loads(Path(a.split_json).read_text(encoding="utf-8"))
    used = {e["sha256"] for k in ("train", "val") for e in split[k]}
    print(f"split.json: train {len(split['train'])} val {len(split['val'])} sha ไม่ซ้ำ {len(used)}")
    hits = [i for i, t in texts.items() if text_sha256(t) in used]
    print(f"K6 overlap (sha256 หลัง trim) = {len(hits)}  {hits[:10]}")
    problems += len(hits) > 0

    # คำเตือน: normalize แบบหลวม
    # (สร้าง sha ของ split ที่ normalize ไม่ได้จาก split.json อย่างเดียว จึงใช้ข้อมูลดิบถ้ามี --data-dir)
    if a.data_dir:
        sel = {"train": ws.load_selected("train", a.data_dir), "validation": ws.load_selected("validation", a.data_dir)}
        sel_norm = {norm(r["text"]): (k, r["id"]) for k, rs in sel.items() for r in rs}
        loose = [(i, sel_norm[norm(t)]) for i, t in texts.items() if norm(t) in sel_norm]
        print(f"คำเตือน: ซ้ำแบบ normalize กับแถวที่เลือก = {len(loose)} {loose[:5]}")
        for k in ("train", "validation"):
            rows = ws.load_split(k, a.data_dir)
            allsha = {text_sha256(r["texts"]): n for n, r in enumerate(rows)}
            allsha |= {text_sha256(r["texts"][:500]): n for n, r in enumerate(rows)}
            h = [i for i, t in texts.items() if text_sha256(t) in allsha]
            print(f"ข้อมูลเสริม: ซ้ำกับ {k} ทั้ง split (รวมแถวที่ไม่ได้เลือก) = {len(h)} {h[:5]}")
    print("RESULT:", "FAIL" if problems else "PASS")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
