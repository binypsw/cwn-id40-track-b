"""loadgen แทร็ก B (ร่างที่ยังไม่เคยรันบน GPU) · closed-loop stream ตามโจทย์กลาง "การวัด Serving"

ใช้บนเครื่องเช่า ยิง http://127.0.0.1:8080 เท่านั้น
  python run_loadgen.py --config c1 --out-dir results/serving --hidden-dir hidden_eval --manifest results/quality/manifest.csv
  python run_loadgen.py --config failover --capacity-c3 <ความจุ c3> --kill-cmd "bash serve/stop_replica.sh 1" ...

- ผู้ใช้ u ส่งคำขอที่ j ด้วยรายการ ORDER[(u + j) % len(ORDER)] · think time 0 · stream:true · temperature 0 · max_tokens 16
- ขั้น N = 1 2 4 8 16 32 64 128 256 512 · warm-up 10 s + วัด 60 s · หยุดเมื่อไม่ผ่าน SLO 2 ขั้นติดกัน
- นับคำขอที่ t_start อยู่ใน [เริ่มขั้น+10, เริ่มขั้น+70) · percentile nearest-rank
- error: HTTP != 200 · timeout 60 s · เชื่อมต่อไม่ได้ · สตรีมขาดก่อน [DONE] · completion_tokens < 2
- API key อ่านจาก env AI_API_KEY
"""
import argparse
import asyncio
import calendar
import csv
import json
import math
import os
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

import aiohttp

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import BASE_MODEL, TAG, build_messages, iso_ms, load_system_prompt, order_ids  # noqa: E402

LEVELS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512]
WARMUP_S, MEASURE_S = 10.0, 60.0
TIMEOUT_S = 60.0
SLO_TTFT_MS, SLO_SPEED_TPS, SLO_ERR_PCT = 2000.0, 15.0, 1.0


def nearest_rank(xs, q):
    xs = sorted(xs)
    return xs[max(1, math.ceil(q * len(xs))) - 1] if xs else None


def load_items(hidden_dir, manifest):
    with open(manifest, encoding="utf-8", newline="") as f:
        ids = [r["id"] for r in csv.DictReader(f)]
    texts = {i: (Path(hidden_dir) / f"{i}.txt").read_text(encoding="utf-8") for i in ids}
    return [(i, texts[i]) for i in order_ids(ids)]


async def one_request(session, args, system_prompt, item, rec):
    """เติม rec ด้วยผลของคำขอ 1 ครั้ง (เวลาเป็น epoch วินาที)"""
    body = {"model": args.model, "messages": build_messages(system_prompt, item[1]), "temperature": 0, "max_tokens": 16,
            "stream": True, "stream_options": {"include_usage": True}}
    headers = {"Authorization": f"Bearer {args.key}", "Content-Type": "application/json"}
    rec["t_start"] = time.time()
    done = False
    try:
        tmo = aiohttp.ClientTimeout(total=TIMEOUT_S)
        async with session.post(args.base + "/v1/chat/completions", json=body, headers=headers, timeout=tmo) as resp:
            rec["status"] = resp.status
            rec["request_id"] = resp.headers.get("X-Request-Id")
            rec["x_upstream"] = resp.headers.get("X-Upstream")
            if resp.status != 200:
                rec["error"] = f"http_{resp.status}"
                await resp.read()
                rec["t_end"] = time.time()
                return
            buf = b""
            async for chunk in resp.content.iter_any():
                buf += chunk
                while b"\n\n" in buf:
                    ev, buf = buf.split(b"\n\n", 1)
                    for line in ev.split(b"\n"):
                        if not line.startswith(b"data:"):
                            continue
                        data = line[5:].strip()
                        if data == b"[DONE]":
                            done = True
                            continue
                        try:
                            o = json.loads(data)
                        except Exception:
                            continue
                        rec["t_end"] = time.time()  # chunk สุดท้ายที่ได้รับ
                        if o.get("usage"):
                            rec["completion_tokens"] = o["usage"].get("completion_tokens")
                        for ch in o.get("choices") or []:
                            if (ch.get("delta") or {}).get("content") and rec.get("t_first") is None:
                                rec["t_first"] = time.time()  # chunk แรกที่มีข้อความ ไม่นับ chunk เปิดที่ content ว่าง
    except asyncio.TimeoutError:
        rec["error"] = "timeout"
        rec["t_end"] = None
        return
    except Exception as e:
        rec["error"] = f"{type(e).__name__}"
        rec["status"] = rec.get("status", 0)
        rec["stream_broken"] = rec.get("t_first") is not None
        rec["t_end"] = None  # สตรีมขาด/เชื่อมต่อล้ม = ไม่มีเวลาจบที่ถูกต้อง (schema: null เมื่อไม่เกิด)
        return
    if not done:
        rec["error"] = "stream_broken"
        rec["stream_broken"] = True
        rec["t_end"] = None
    elif (rec.get("completion_tokens") or 0) < 2:
        rec["error"] = "completion_tokens_lt_2"


def parse_ms(iso):
    """'2026-12-20T08:15:30.123Z' -> จำนวนมิลลิวินาทีนับจาก epoch (จำนวนเต็ม)"""
    d = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%S.%fZ")
    return calendar.timegm(d.timetuple()) * 1000 + d.microsecond // 1000


def is_error(r):
    return r.get("error") is not None


def req_metrics(r):
    """คืน (ttft_ms, speed_tps) ของคำขอที่สำเร็จ · คำนวณจากเวลาแบบที่เขียนลงไฟล์ (ละเอียดถึง ms) เพื่อให้ hw_checker คำนวณซ้ำได้ตรง"""
    t_start, t_first, t_end = parse_ms(r["t_start"]), parse_ms(r["t_first"]), parse_ms(r["t_end"])
    ttft = float(t_first - t_start)
    speed = (r["completion_tokens"] - 1) / max((t_end - t_first) / 1000.0, 0.001)
    return ttft, speed


async def run_level(args, session, items, system_prompt, config, n, run, raw_f, duration, warmup, level_t0=None):
    level_start = time.time() if level_t0 is None else level_t0
    stop_at = level_start + duration
    recs = []

    async def user(u):
        j = 0
        while time.time() < stop_at:
            item = items[(u + j) % len(items)]
            rec = {"tag": TAG, "config": config, "n": n, "run": run, "user": u, "item_id": item[0], "level_start": iso_ms(level_start),
                   "request_id": None, "x_upstream": None, "status": 0, "error": None, "t_start": None, "t_first": None,
                   "t_end": None, "completion_tokens": None, "stream_broken": False}
            await one_request(session, args, system_prompt, item, rec)
            recs.append(rec)
            j += 1

    await asyncio.gather(*(user(u) for u in range(n)))
    outs = []
    for r in recs:  # แปลงเป็นรูปแบบไฟล์ผล (เวลา UTC ISO ละเอียดถึง ms)
        out = dict(r)
        for k in ("t_start", "t_first", "t_end"):
            out[k] = iso_ms(r[k]) if r[k] is not None else None
        raw_f.write(json.dumps(out, ensure_ascii=False) + "\n")
        outs.append(out)
    raw_f.flush()
    ls_ms = parse_ms(iso_ms(level_start))
    counted = [o for o in outs if ls_ms + warmup * 1000 <= parse_ms(o["t_start"]) < ls_ms + (warmup + MEASURE_S) * 1000] if warmup else outs
    return level_start, counted


def summarize(n, run, counted):
    ok = [r for r in counted if not is_error(r) and r["t_first"] is not None and r["t_end"] is not None]
    errs = [r for r in counted if is_error(r)]
    ttfts, speeds = zip(*[req_metrics(r) for r in ok]) if ok else ((), ())
    err_pct = (len(errs) / len(counted) * 100.0) if counted else 100.0
    ttft_p95 = nearest_rank(list(ttfts), 0.95)
    speed_p5 = nearest_rank(list(speeds), 0.05)
    passed = bool(counted) and ttft_p95 is not None and ttft_p95 <= SLO_TTFT_MS and speed_p5 >= SLO_SPEED_TPS and err_pct < SLO_ERR_PCT
    return {"n": n, "run": run, "requests": len(counted), "error_rate_pct": round(err_pct, 4),
            "throughput_rps": round(len(ok) / MEASURE_S, 4), "pass": passed,
            "ttft_p95_ms": None if ttft_p95 is None else round(ttft_p95, 3),
            "speed_p5_tps": None if speed_p5 is None else round(speed_p5, 3),
            "tokens_per_s": round(sum(r["completion_tokens"] for r in ok) / MEASURE_S, 4)}


async def capacity_run(args, items, system_prompt):
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    levels, fails = [], 0
    conn = aiohttp.TCPConnector(limit=0)
    async with aiohttp.ClientSession(connector=conn) as session:
        with open(out_dir / "loadgen_raw.jsonl", "a", encoding="utf-8") as raw_f:
            for n in args.levels:
                _, counted = await run_level(args, session, items, system_prompt, args.config, n, args.run, raw_f,
                                             WARMUP_S + MEASURE_S, WARMUP_S)
                s = summarize(n, args.run, counted)
                levels.append(s)
                print(json.dumps(s))
                fails = 0 if s["pass"] else fails + 1
                if fails >= 2:
                    break
    cap = max([s["n"] for s in levels if s["pass"]], default=0)
    summ_path = out_dir / f"summary_{args.config}.part.json"  # รวมเข้า summary.json ด้วย --merge
    summ_path.write_text(json.dumps({"capacity": cap, "levels": levels}, indent=2), encoding="utf-8")
    print(f"capacity {args.config} = {cap}")


def failover_counts(recs, t0_iso, stop_iso, stop_at, duration):
    """นับ error / stream_broken ต่อช่วง [0,stop_at) [stop_at,stop_at+10) [stop_at+10,duration) จากเวลา t_start (วินาทีนับจาก t0)
    คำขอที่เริ่มก่อน stop_at แต่ยังไม่จบตอนหยุด upstream (t_end เป็น null หรือ ≥ เวลาหยุดจริง) นับเป็นของช่วง [stop_at, stop_at+10)"""
    t0_ms, stop_ms = parse_ms(t0_iso), (parse_ms(stop_iso) if stop_iso else None)
    bins = {"0_30": (0, stop_at), "30_40": (stop_at, stop_at + 10), "40_90": (stop_at + 10, duration)}
    res = {}
    for k in bins:
        res[f"errors_{k}"] = 0
        res[f"stream_broken_{k}"] = 0
    for r in recs:
        ts = (parse_ms(r["t_start"]) - t0_ms) / 1000.0
        if stop_ms is not None and ts < stop_at and (r.get("t_end") is None or parse_ms(r["t_end"]) >= stop_ms):
            ts = float(stop_at)
        for k, (a, b) in bins.items():
            if a <= ts < b:
                res[f"errors_{k}"] += 1 if is_error(r) else 0
                res[f"stream_broken_{k}"] += 1 if r.get("stream_broken") else 0
    return res


async def failover_run(args, items, system_prompt):
    """Failover ตามโจทย์: N_f ผู้ใช้ · 90 วินาที (ไม่มี warm-up) · หยุด GPU 1 ที่วินาทีที่ 30
    (--duration / --stop-at ใช้ย่อเวลาตอนซ้อมเท่านั้น: ช่วงนับ = [0,stop) [stop,stop+10) [stop+10,duration) แต่ชื่อ key คงเดิม)"""
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    n_users = max(1, args.capacity_c3 // 2)
    t0 = time.time()
    stop_info = {}

    async def killer():
        await asyncio.sleep(args.stop_at)
        stop_info["stop_utc"] = iso_ms()
        subprocess.Popen(args.kill_cmd, shell=True)

    conn = aiohttp.TCPConnector(limit=0)
    async with aiohttp.ClientSession(connector=conn) as session:
        with open(out_dir / "loadgen_raw.jsonl", "a", encoding="utf-8") as raw_f:
            kt = asyncio.create_task(killer())
            _, recs = await run_level(args, session, items, system_prompt, "failover", n_users, 1, raw_f, float(args.duration), 0.0, level_t0=t0)
            await kt
    restart_utc = None
    if args.restart_cmd:  # เปิด GPU 1 กลับหลังครบเวลาเท่านั้น
        subprocess.run(args.restart_cmd, shell=True)
        restart_utc = iso_ms()
    res = {"n_users": n_users, **failover_counts(recs, iso_ms(t0), stop_info.get("stop_utc"), args.stop_at, args.duration)}
    res["pass"] = res["errors_40_90"] == 0
    (out_dir / "failover_timeline.json").write_text(json.dumps({
        "tag": TAG, "t0_utc": iso_ms(t0), "stop_utc": stop_info.get("stop_utc"), "restart_utc": restart_utc,
        "stopped_upstreams": [args.stopped_upstream], "n_users": n_users}, indent=2), encoding="utf-8")
    (out_dir / "summary_failover.part.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
    print(json.dumps(res))


def merge(out_dir):
    out_dir = Path(out_dir)
    summ = {"slo": {"ttft_p95_ms": SLO_TTFT_MS, "speed_p5_tps": SLO_SPEED_TPS, "error_rate_pct_lt": SLO_ERR_PCT}}
    for c in ("c1", "c2", "c3", "failover"):
        p = out_dir / f"summary_{c}.part.json"
        if p.exists():
            summ[c] = json.loads(p.read_text(encoding="utf-8"))
    (out_dir / "summary.json").write_text(json.dumps(summ, indent=2), encoding="utf-8")
    print("wrote", out_dir / "summary.json")


def main():
    global WARMUP_S, MEASURE_S
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", choices=["c1", "c2", "c3", "failover"])
    ap.add_argument("--merge", action="store_true", help="รวม summary_*.part.json เป็น summary.json")
    ap.add_argument("--base", default="http://127.0.0.1:8080")
    ap.add_argument("--model", default="voc", help="voc (trained) หรือ " + BASE_MODEL)
    ap.add_argument("--out-dir", default="results/serving")
    ap.add_argument("--hidden-dir", default="hidden_eval")
    ap.add_argument("--manifest", default="results/quality/manifest.csv")
    ap.add_argument("--levels", type=int, nargs="*", default=LEVELS)
    ap.add_argument("--run", type=int, default=1)
    ap.add_argument("--capacity-c3", type=int, default=0, help="ความจุของ c3 (ใช้คำนวณ N_f ของ failover)")
    ap.add_argument("--warmup-s", type=float, default=WARMUP_S, help="ค่ามาตรฐานของโจทย์ = 10 (เปลี่ยนเฉพาะตอนทดสอบสคริปต์)")
    ap.add_argument("--measure-s", type=float, default=MEASURE_S, help="ค่ามาตรฐานของโจทย์ = 60 (เปลี่ยนเฉพาะตอนทดสอบสคริปต์)")
    ap.add_argument("--kill-cmd", default="", help="คำสั่งหยุด vLLM ทั้งกลุ่ม GPU 1 (พอร์ต 8002) ที่วินาทีที่ --stop-at (ค่ามาตรฐาน 30)")
    ap.add_argument("--restart-cmd", default="", help="(ไม่บังคับ) คำสั่งเปิด GPU 1 กลับ รันหลังครบ --duration เท่านั้น · บันทึกเป็น restart_utc")
    ap.add_argument("--duration", type=int, default=90, help="ค่ามาตรฐานของโจทย์ = 90 วินาที (เปลี่ยนเฉพาะตอนซ้อมสคริปต์)")
    ap.add_argument("--stop-at", type=int, default=30, help="ค่ามาตรฐานของโจทย์ = 30 วินาที (เปลี่ยนเฉพาะตอนซ้อมสคริปต์)")
    ap.add_argument("--stopped-upstream", default="127.0.0.1:8002")
    args = ap.parse_args()
    WARMUP_S, MEASURE_S = args.warmup_s, args.measure_s
    if args.merge:
        merge(args.out_dir)
        return
    if not args.config:
        ap.error("--config required")
    args.key = os.environ.get("AI_API_KEY", "")
    items = load_items(args.hidden_dir, args.manifest)
    system_prompt = load_system_prompt()
    if args.config == "failover":
        if not args.kill_cmd or args.capacity_c3 < 1:
            ap.error("failover ต้องมี --kill-cmd และ --capacity-c3")
        if args.stop_at + 10 >= args.duration:
            ap.error("--duration ต้องมากกว่า --stop-at + 10")
        asyncio.run(failover_run(args, items, system_prompt))
    else:
        asyncio.run(capacity_run(args, items, system_prompt))


if __name__ == "__main__":
    main()
