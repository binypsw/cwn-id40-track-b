"""ทดสอบ metrics.py ด้วยตัวอย่าง 8 ข้อความในโจทย์ §6 · รัน: python -m unittest hw/app/ai/eval/test_metrics.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from metrics import compute_metrics  # noqa: E402

TRUTH = ["neg", "neg", "neg", "neu", "neu", "pos", "pos", "q"]
PRED = ["neg", "neg", "neu", "neu", "neg", "pos", "neu", "q"]


class HandExample(unittest.TestCase):
    def test_hand_example(self):
        m = compute_metrics(TRUTH, PRED)
        self.assertEqual(m["macro_f1"], 0.683)
        self.assertEqual(m["recall_neg"], 0.667)
        self.assertEqual(m["accuracy_pct"], 62.5)
        self.assertEqual(m["f1_per_class"], {"pos": 0.667, "neu": 0.4, "neg": 0.667, "q": 1.0})

    def test_null_and_invalid_are_wrong_not_fp(self):
        pred = list(PRED)
        pred[0] = None            # neg -> null : FN ของ neg
        pred[3] = {"label": "xx"}  # neu -> label นอกรายการ : FN ของ neu ไม่เป็น FP ของใคร
        m = compute_metrics(TRUTH, pred)
        # neg: tp1 fp1 fn2 -> 2/(2+1+2)=0.4 ; neu: tp0 fp2 fn2 -> 0 ; pos 0.667 ; q 1.0
        self.assertEqual(m["f1_per_class"]["neg"], 0.4)
        self.assertEqual(m["f1_per_class"]["neu"], 0.0)
        self.assertEqual(m["accuracy_pct"], 37.5)

    def test_classes_absent_from_truth_are_ignored(self):
        m = compute_metrics(["neg", "neg"], ["neg", "pos"])
        self.assertEqual(list(m["f1_per_class"]), ["neg"])
        self.assertEqual(m["recall_neg"], 0.5)


if __name__ == "__main__":
    unittest.main()
