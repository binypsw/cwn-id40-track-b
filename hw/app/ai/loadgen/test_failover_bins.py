"""ทดสอบการนับ failover: คำขอที่เริ่มก่อนวินาทีที่ 30 แต่ยังไม่จบตอนหยุด upstream ต้องนับเป็นช่วง [30,40) (โจทย์กลาง "การวัด Serving")
รัน: python -m unittest test_failover_bins.py  (เทียบ 2 implementation อิสระ: run_loadgen.failover_counts และ check_summary.failover_counts)"""
import random
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
import check_summary as cs  # noqa: E402
import run_loadgen as lg  # noqa: E402

T0 = "2026-12-20T08:00:00.000Z"


def iso(sec):  # วินาทีนับจาก T0 -> ISO ms
    ms = int(round(sec * 1000))
    return "2026-12-20T08:%02d:%02d.%03dZ" % (ms // 60000, (ms // 1000) % 60, ms % 1000)


def rec(t_start, t_end, error=None, broken=False):
    return {"t_start": iso(t_start), "t_end": None if t_end is None else iso(t_end), "error": error, "stream_broken": broken}


STOP = iso(30.0)


class Bins(unittest.TestCase):
    def both(self, rows, stop=STOP):
        a = lg.failover_counts(rows, T0, stop, 30, 90)
        b = cs.failover_counts(rows, T0, stop, 30, 90)
        self.assertEqual(a, b)
        return a

    def test_started_before_stop_broken_at_stop_goes_to_30_40(self):
        r = self.both([rec(29.9, None, "stream_broken", True)])
        self.assertEqual((r["errors_0_30"], r["errors_30_40"], r["stream_broken_30_40"], r["stream_broken_0_30"]), (0, 1, 1, 0))

    def test_started_before_stop_but_finished_before_stop_stays_in_0_30(self):
        r = self.both([rec(10.0, 10.5, "http_502"), rec(29.0, 29.2)])
        self.assertEqual((r["errors_0_30"], r["errors_30_40"]), (1, 0))

    def test_started_before_stop_finished_after_ok_counts_nothing_but_binned_30_40(self):
        r = self.both([rec(29.5, 30.4)])
        self.assertEqual((r["errors_0_30"], r["errors_30_40"]), (0, 0))

    def test_after_stop_by_start_time(self):
        r = self.both([rec(35.0, None, "stream_broken", True), rec(41.0, 41.1, "http_502"), rec(40.0, 40.1, "x")])
        self.assertEqual((r["errors_30_40"], r["errors_40_90"], r["stream_broken_30_40"]), (1, 2, 1))

    def test_random_agree(self):
        rng = random.Random(3)
        rows = []
        for _ in range(500):
            ts = rng.uniform(0, 89)
            te = None if rng.random() < 0.1 else ts + rng.uniform(0.05, 3)
            err = "e" if rng.random() < 0.2 else None
            rows.append(rec(ts, te, err, bool(err) and rng.random() < 0.5))
        self.both(rows, iso(30.27))


if __name__ == "__main__":
    unittest.main()
