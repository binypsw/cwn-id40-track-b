"""ตัวโหลด pythainlp/wisesight_sentiment ที่โหลดได้เฉพาะ split train และ validation

- split `test` ถูกห้ามตามโจทย์: ฟังก์ชันนี้ไม่ดาวน์โหลดและไม่อ่านไฟล์ test เลย (ขอ "test" = ValueError)
- ไฟล์เก็บใน data_dir (ค่าเริ่มต้น env WISESIGHT_DIR หรือ ~/hw/data/wisesight) ไม่เก็บใน repo
- ดาวน์โหลดด้วย huggingface_hub (อ่าน HF_TOKEN จาก environment โดยอัตโนมัติ · ไม่เขียนค่า token ที่ไหน)
"""
import os
from pathlib import Path

REPO = "pythainlp/wisesight_sentiment"
ALLOWED = ("train", "validation")
EXPECTED = {"train": 21628, "validation": 2404}
LABELS = ["pos", "neu", "neg", "q"]  # category 0 1 2 3


def default_dir():
    return Path(os.environ.get("WISESIGHT_DIR") or (Path.home() / "hw" / "data" / "wisesight"))


def _fname(split):
    return f"wisesight_sentiment/{split}-00000-of-00001.parquet"


def split_path(split, data_dir=None):
    if split not in ALLOWED:
        raise ValueError(f"split {split!r} ไม่อนุญาต (โจทย์ห้ามใช้ test) · ใช้ได้เฉพาะ {ALLOWED}")
    data_dir = Path(data_dir) if data_dir else default_dir()
    p = data_dir / _fname(split)
    if not p.exists():
        from huggingface_hub import hf_hub_download
        hf_hub_download(REPO, _fname(split), repo_type="dataset", local_dir=str(data_dir))
    return p


def load_split(split, data_dir=None):
    """คืน list ของ {"texts": str, "category": int} เรียงตามแถวของ parquet (เลขแถวเริ่ม 0)"""
    import pyarrow.parquet as pq
    t = pq.read_table(split_path(split, data_dir)).to_pydict()
    rows = [{"texts": a, "category": int(b)} for a, b in zip(t["texts"], t["category"])]
    if len(rows) != EXPECTED[split]:
        raise RuntimeError(f"{split}: ได้ {len(rows)} แถว คาดหวัง {EXPECTED[split]}")
    return rows


# ---- การเลือกแถวตามสูตรของโจทย์ (ใช้ร่วมกันใน prepare_data / train_qwen / run_eval --val) ----
N_TRAIN, N_VAL = 8000, 800


def select_indices():
    """sorted(random.Random(SEED).sample(range(N), k)) ตามโจทย์ §2 (เลขแถวเริ่ม 0)"""
    import random
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from common import SEED
    tr = sorted(random.Random(SEED).sample(range(EXPECTED["train"]), N_TRAIN))
    va = sorted(random.Random(SEED).sample(range(EXPECTED["validation"]), N_VAL))
    return tr, va


def load_selected(split, data_dir=None):
    """แถวที่เลือกของ split ('train'|'validation') -> [{id:str, text:str(clean), label:str, raw_len:int}]"""
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from common import clean_text
    rows = load_split(split, data_dir)
    idx = select_indices()[0 if split == "train" else 1]
    out = []
    for i in idx:
        r = rows[i]
        out.append({"id": str(i), "text": clean_text(r["texts"]), "label": LABELS[r["category"]], "raw_len": len(r["texts"].strip())})
    return out
