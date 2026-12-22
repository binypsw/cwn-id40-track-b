"""ตัวชี้วัดตามโจทย์ 02_voice_of_customer.md §6

บรรทัดที่ answer เป็น None หรือ label ไม่ใช่ 1 ใน 4 ค่า = ตอบผิด (FN ของคลาสในเฉลย และไม่เป็น FP ของคลาสใด)
"""
import json
import sys
from decimal import Decimal, ROUND_HALF_UP

LABELS = ["pos", "neu", "neg", "q"]


def _normalize(pred):
    if pred is None:
        return None
    if isinstance(pred, dict):
        pred = pred.get("label")
    return pred if pred in LABELS else None


def compute_metrics(truth, preds):
    """truth: รายการ label เฉลย · preds: label ที่ทำนาย (หรือ dict/None) ยาวเท่ากัน"""
    if len(truth) != len(preds):
        raise ValueError("truth and preds must have the same length")
    pr = [_normalize(p) for p in preds]
    m = len(truth)
    classes = [c for c in LABELS if c in set(truth)]
    f1s = {}
    for c in classes:
        tp = sum(1 for t, p in zip(truth, pr) if t == c and p == c)
        fp = sum(1 for t, p in zip(truth, pr) if t != c and p == c)
        fn = sum(1 for t, p in zip(truth, pr) if t == c and p != c)
        d = 2 * tp + fp + fn
        f1s[c] = (2 * tp / d) if d else 0.0
    macro = sum(f1s.values()) / len(classes) if classes else 0.0
    neg_total = sum(1 for t in truth if t == "neg")
    neg_tp = sum(1 for t, p in zip(truth, pr) if t == "neg" and p == "neg")
    recall_neg = (neg_tp / neg_total) if neg_total else 0.0
    correct = sum(1 for t, p in zip(truth, pr) if t == p)
    acc = correct / m * 100 if m else 0.0

    def r(x, nd):  # ปัดครึ่งขึ้นครั้งเดียวจากค่าที่ยังไม่ปัด
        return float(Decimal(repr(x)).quantize(Decimal(1).scaleb(-nd), rounding=ROUND_HALF_UP))

    return {
        "macro_f1": r(macro, 3),
        "recall_neg": r(recall_neg, 3),
        "accuracy_pct": r(acc, 1),
        "f1_per_class": {c: r(v, 3) for c, v in f1s.items()},
        "n": m,
    }


def main(argv):
    """python metrics.py val_predictions.jsonl  (แต่ละบรรทัดมี truth.label และ answer)"""
    if len(argv) != 2:
        print(main.__doc__)
        return 2
    truth, preds = [], []
    with open(argv[1], encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            o = json.loads(line)
            truth.append(o["truth"]["label"])
            preds.append(o.get("answer"))
    print(json.dumps(compute_metrics(truth, preds), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
