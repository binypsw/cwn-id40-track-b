"""เตรียมข้อมูล M1: สร้าง split.json และ DATA-CARD.md (ไม่แตะ split test)

  python prepare_data.py --out results/train [--data-dir ~/hw/data/wisesight]

- เลือกแถวด้วย sorted(random.Random(SEED).sample(range(21628), 8000)) และ sorted(random.Random(SEED).sample(range(2404), 800))
- ข้อความ: trim แล้วตัดเหลือ 500 ตัวอักษรแรก (code point) · sha256 = sha256 ของข้อความ UTF-8 ที่ใช้จริง (หลัง trim)
- ตรวจจำนวนแถวต่อ split และการแมป label (0 pos · 1 neu · 2 neg · 3 q) ก่อนเขียนไฟล์
"""
import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import wisesight as ws  # noqa: E402
from common import MAX_CHARS, NONCE, SEED, TAG, text_sha256  # noqa: E402

LABELS = ws.LABELS


def dist_table(name, rows_labels, total):
    c = Counter(rows_labels)
    lines = [f"| {name} | " + " | ".join(f"{c.get(l, 0):,} ({c.get(l, 0) / total * 100:.1f}%)" for l in LABELS) + f" | {total:,} |"]
    return lines[0], c


def build(out_dir, data_dir):
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    full_tr, full_va = ws.load_split("train", data_dir), ws.load_split("validation", data_dir)  # ตรวจ 21,628 / 2,404 ในตัว
    tr, va = ws.load_selected("train", data_dir), ws.load_selected("validation", data_dir)
    assert len(tr) == ws.N_TRAIN and len(va) == ws.N_VAL
    assert len({r["id"] for r in tr}) == ws.N_TRAIN and len({r["id"] for r in va}) == ws.N_VAL
    split = {
        "seed": SEED, "text_truncated_to": MAX_CHARS,
        "train": [{"id": r["id"], "sha256": text_sha256(r["text"])} for r in tr],
        "val": [{"id": r["id"], "sha256": text_sha256(r["text"])} for r in va],
    }
    (out_dir / "split.json").write_text(json.dumps(split, ensure_ascii=False), encoding="utf-8")

    n_trunc_tr = sum(1 for r in tr if r["raw_len"] > MAX_CHARS)
    n_trunc_va = sum(1 for r in va if r["raw_len"] > MAX_CHARS)
    lens = sorted(len(r["text"]) for r in tr)
    rows = []
    for name, rs, total in (("train (ทั้ง split)", [LABELS[r["category"]] for r in full_tr], len(full_tr)),
                            ("validation (ทั้ง split)", [LABELS[r["category"]] for r in full_va], len(full_va)),
                            ("**train ที่เลือก 8,000**", [r["label"] for r in tr], len(tr)),
                            ("**validation ที่เลือก 800**", [r["label"] for r in va], len(va))):
        rows.append(dist_table(name, rs, total)[0])
    c_tr, c_va = Counter(r["label"] for r in tr), Counter(r["label"] for r in va)
    q_tr, q_va = c_tr["q"], c_va["q"]
    card = f"""# DATA-CARD · VoiceOfCustomer ({TAG})

- แหล่งข้อมูล: `pythainlp/wisesight_sentiment` (Hugging Face · CC0) ใช้เฉพาะ split `train` และ `validation`
  **ไม่ได้โหลดหรืออ่าน split `test` (2,671 แถว) ในขั้นตอนใดเลย** (ตัวโหลด `ai/data/wisesight.py` ปฏิเสธ `test`)
- จำนวนแถวที่ตรวจจริง: train {len(full_tr):,} · validation {len(full_va):,} (ตรงโจทย์ 21,628 / 2,404)
- การแมป label: 0 = `pos` · 1 = `neu` · 2 = `neg` · 3 = `q` (ตรง metadata ของ Dataset)
- `SEED` = `int(sha256("{NONCE}")[:8], 16)` = **{SEED}**
- เลือกแถว: `sorted(random.Random(SEED).sample(range(21628), 8000))` และ `sorted(random.Random(SEED).sample(range(2404), 800))` (เลขแถวเริ่ม 0 · บันทึกใน `split.json` ฟิลด์ `id`)
- ข้อความ: trim แล้วตัดเหลือ {MAX_CHARS} ตัวอักษรแรก · แถวที่ถูกตัด: train {n_trunc_tr} · validation {n_trunc_va}
- `split.json`: `train` {len(split['train']):,} รายการ · `val` {len(split['val']):,} รายการ · `sha256` = sha256 ของข้อความ UTF-8 ที่ใช้จริงหลัง trim
- ความยาวข้อความ train ที่เลือก (ตัวอักษร): มัธยฐาน {lens[len(lens) // 2]} · p95 {lens[int(len(lens) * 0.95)]} · สูงสุด {lens[-1]}

## การกระจายคลาส

| ชุด | pos | neu | neg | q | รวม |
|---|---|---|---|---|---|
""" + "\n".join(rows) + f"""

## ข้อสังเกต: คลาส `q` หายากมาก

- `q` มีเพียง {q_tr} แถวในชุดเทรน ({q_tr / 8000 * 100:.1f}%) และ **{q_va} แถวใน validation 800 แถว** ({q_va / 800 * 100:.1f}%)
  split `test` ที่โจทย์เปิดเผยมี `q` 57 จาก 2,671 (2.1%) ชุดวัดผลลับ 200 ข้อความจึงน่าจะมี `q` เพียง **ราว 4–5 ข้อความ**
- `macro_f1` เฉลี่ย F1 ของ 4 คลาสด้วยน้ำหนักเท่ากัน คลาส `q` จึงมีน้ำหนัก 25% ของคะแนนทั้งที่มีไม่ถึง 3% ของข้อมูล:
  ตอบ `q` ผิดหรือพลาด 1 ข้อความจากราว 4 ข้อความ ทำให้ F1 ของ `q` ขยับหลายสิบจุด และ `macro_f1` ขยับได้หลายจุด
  ค่าที่วัดบน validation (`q` ~{q_va} ข้อความ) จึงมีความไม่แน่นอนสูงในส่วนของ `q`
- ถ้าโมเดลไม่เคยตอบ `q` เลย F1 ของ `q` = 0 และ `macro_f1` ถูกจำกัดไว้ที่ ≤ 0.75
- มาตรการ: ถ่วงคลาสตอนเทรน (oversample `q` และ `neg` **ภายใน 8,000 แถวที่เลือกเท่านั้น** ไม่ดึงแถวนอกรายการ) และรายงาน F1 รายคลาสใน `COMPARE.md`
- ข้อควรระวังของการ oversample: ทำให้ prior ของ `q` สูงขึ้นกว่าความจริง อาจเพิ่ม FP ของ `q` (กระทบ precision) จึงใช้ค่าพอประมาณ (ดู `--balance` ใน `train_qwen.py`)
"""
    (out_dir / "DATA-CARD.md").write_text(card, encoding="utf-8")
    print(f"train {len(full_tr)} val {len(full_va)} | selected {len(tr)}/{len(va)} | truncated {n_trunc_tr}/{n_trunc_va} | seed {SEED}")
    print("train selected:", dict(c_tr), "| val selected:", dict(c_va))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--data-dir", default=None)
    a = ap.parse_args()
    build(a.out, a.data_dir)


if __name__ == "__main__":
    main()
