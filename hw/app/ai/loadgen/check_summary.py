"""คำนวณ summary.json ซ้ำจาก loadgen_raw.jsonl แบบอิสระ (ไม่ import run_loadgen) ตามนิยามของ hw_checker (K10 · K11)

  python check_summary.py --out-dir results/serving [--warmup-s 10 --measure-s 60] [--stop-at 30 --duration 90]

- นับคำขอที่ t_start ∈ [level_start + warmup, level_start + warmup + measure) · error = ช่อง error ไม่ว่าง
- p95 ของ ttft_ms / p5 ของ speed_tps แบบ nearest-rank บนคำขอที่นับและสำเร็จ: xs[ceil(q·len) − 1]
- throughput = สำเร็จ ÷ measure · tokens_per_s = Σ completion_tokens ÷ measure · SLO: ttft_p95 ≤ 2000 · speed_p5 ≥ 15 · error < 1%
- ความจุ = n สูงสุดที่ผ่านในรอบแรก (run=1) โดยหยุดนับเมื่อไม่ผ่าน 2 ขั้นติดกัน · เทียบ summary.json: ความจุและ error ต้องเท่ากัน ค่าอื่นต่าง ≤ 1%
- failover: นับ error / stream_broken ในช่วง [0,stop) [stop,stop+10) [stop+10,duration) จาก t0_utc ของ failover_timeline.json
- exit 1 เมื่อมีค่าไม่ตรง
"""
import argparse
import calendar
import json
import math
import sys
from datetime import datetime
from pathlib import Path


def ms(iso):
    d = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%S.%fZ")
    return calendar.timegm(d.timetuple()) * 1000 + d.microsecond // 1000


def nr(xs, q):
    xs = sorted(xs)
    return xs[math.ceil(q * len(xs)) - 1] if xs else None


def failover_counts(rows, t0_iso, stop_iso, stop_at, duration):
    """คำขอที่เริ่มก่อน stop_at แต่ยังไม่จบตอนหยุด upstream (t_end null หรือ ≥ stop_utc) นับเป็นช่วง [stop_at, stop_at+10)"""
    t0 = ms(t0_iso)
    stop = ms(stop_iso) if stop_iso else None
    out = {}
    for k, (lo, hi) in {"0_30": (0, stop_at), "30_40": (stop_at, stop_at + 10), "40_90": (stop_at + 10, duration)}.items():
        sel = []
        for r in rows:
            t = (ms(r["t_start"]) - t0) / 1000.0
            if stop is not None and t < stop_at and (not r["t_end"] or ms(r["t_end"]) >= stop):
                t = float(stop_at)
            if lo <= t < hi:
                sel.append(r)
        out[f"errors_{k}"] = sum(1 for r in sel if r["error"])
        out[f"stream_broken_{k}"] = sum(1 for r in sel if r.get("stream_broken"))
    return out


def close(a, b, tol=0.01):
    if a is None or b is None:
        return a is b
    return abs(a - b) <= tol * abs(b) + 1e-9


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--warmup-s", type=float, default=10)
    ap.add_argument("--measure-s", type=float, default=60)
    ap.add_argument("--stop-at", type=float, default=30)
    ap.add_argument("--duration", type=float, default=90)
    ap.add_argument("--slo-ttft-ms", type=float, default=2000)
    ap.add_argument("--slo-speed-tps", type=float, default=15)
    ap.add_argument("--slo-err-pct", type=float, default=1.0)
    a = ap.parse_args()
    d = Path(a.out_dir)
    rows = [json.loads(x) for x in (d / "loadgen_raw.jsonl").read_text(encoding="utf-8").splitlines() if x.strip()]
    summ = json.loads((d / "summary.json").read_text(encoding="utf-8"))
    bad = []
    print(f"raw lines {len(rows)}")
    for cfg in ("c1", "c2", "c3"):
        rs = [r for r in rows if r["config"] == cfg and r["run"] == 1]
        if not rs:
            continue
        levels, fails, cap = [], 0, 0
        for n in sorted({r["n"] for r in rs}):
            lv = [r for r in rs if r["n"] == n]
            ls = ms(lv[0]["level_start"])
            cnt = [r for r in lv if ls + a.warmup_s * 1000 <= ms(r["t_start"]) < ls + (a.warmup_s + a.measure_s) * 1000]
            ok = [r for r in cnt if not r["error"] and r["t_first"] and r["t_end"]]
            errs = [r for r in cnt if r["error"]]
            ttft = [ms(r["t_first"]) - ms(r["t_start"]) for r in ok]
            spd = [(r["completion_tokens"] - 1) / max((ms(r["t_end"]) - ms(r["t_first"])) / 1000.0, 0.001) for r in ok]
            e = len(errs) / len(cnt) * 100 if cnt else 100.0
            p95, p5 = nr(ttft, 0.95), nr(spd, 0.05)
            passed = bool(cnt) and p95 is not None and p95 <= a.slo_ttft_ms and p5 >= a.slo_speed_tps and e < a.slo_err_pct
            mine = {"n": n, "requests": len(cnt), "error_rate_pct": e, "throughput_rps": len(ok) / a.measure_s, "pass": passed,
                    "ttft_p95_ms": p95, "speed_p5_tps": p5, "tokens_per_s": sum(r["completion_tokens"] for r in ok) / a.measure_s}
            levels.append(mine)
            print(f"  {cfg} n={n:<4} req={len(cnt):<5} err={e:6.2f}% ttft_p95={p95} speed_p5={None if p5 is None else round(p5, 1)} "
                  f"rps={mine['throughput_rps']:.2f} tok/s={mine['tokens_per_s']:.1f} pass={passed}")
            if passed:
                cap = max(cap, n) if fails < 2 else cap
            fails = 0 if passed else fails + 1
            if fails >= 2:
                break
        theirs = summ.get(cfg)
        if theirs is None:
            bad.append(f"{cfg}: ไม่มีใน summary.json")
            continue
        if theirs["capacity"] != cap:
            bad.append(f"{cfg}: capacity summary={theirs['capacity']} คำนวณซ้ำ={cap}")
        tl = {x["n"]: x for x in theirs["levels"] if x.get("run", 1) == 1}
        for m in levels:
            t = tl.get(m["n"])
            if t is None:
                bad.append(f"{cfg} n={m['n']}: ไม่มีใน summary")
                continue
            if t["requests"] != m["requests"] or t["pass"] != m["pass"]:
                bad.append(f"{cfg} n={m['n']}: requests/pass ต่าง {t['requests']}/{t['pass']} vs {m['requests']}/{m['pass']}")
            if round(t["error_rate_pct"] / 100 * t["requests"]) != round(m["error_rate_pct"] / 100 * m["requests"]):
                bad.append(f"{cfg} n={m['n']}: จำนวน error ต่าง")
            for k in ("error_rate_pct", "throughput_rps", "ttft_p95_ms", "speed_p5_tps", "tokens_per_s"):
                if not close(t.get(k), m[k]):
                    bad.append(f"{cfg} n={m['n']}: {k} summary={t.get(k)} คำนวณซ้ำ={m[k]}")
        print(f"{cfg}: capacity recomputed={cap} summary={theirs['capacity']}")
    tlp = d / "failover_timeline.json"
    if tlp.exists():
        tl = json.loads(tlp.read_text(encoding="utf-8"))
        fr = [r for r in rows if r["config"] == "failover"]
        res = {"n_users": tl["n_users"], **failover_counts(fr, tl["t0_utc"], tl.get("stop_utc"), a.stop_at, a.duration)}
        res["pass"] = res["errors_40_90"] == 0
        print("failover recomputed:", json.dumps(res))
        theirs = summ.get("failover")
        if theirs != res:
            bad.append(f"failover ต่าง: summary={theirs} คำนวณซ้ำ={res}")
        if tl.get("stop_utc"):
            dt = (ms(tl["stop_utc"]) - ms(tl["t0_utc"])) / 1000.0
            print(f"stop_utc - t0 = {dt:.2f}s (ต้อง ≈ {a.stop_at} ± 2)")
            if abs(dt - a.stop_at) > 2:
                bad.append(f"เวลาหยุด upstream คลาดเกิน 2 วินาที ({dt:.2f})")
        else:
            bad.append("failover_timeline.json ไม่มี stop_utc")
    print("RESULT:", "FAIL" if bad else "PASS")
    for b in bad:
        print("  -", b)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
