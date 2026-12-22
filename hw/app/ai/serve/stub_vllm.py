"""stub ของ vLLM (OpenAI-compatible) สำหรับซ้อมระบบวัดผลบนเครื่องที่ไม่มี GPU — ห้ามใช้เป็นหลักฐาน

  python stub_vllm.py --port 18001 --name gpu0 [--ttft-ms 40] [--tps 120] [--max-num-seqs 64]

ทำอะไร: ตอบ /v1/chat/completions แบบ vLLM (non-stream และ stream: chunk เปิด content ว่าง · logprobs ต่อ token · chunk สุดท้าย
  finish_reason · chunk usage ถ้า stream_options.include_usage · [DONE]) · token ตามการ tokenize จริงของ Qwen3:
  {" | label | ": |  " | neg | "} (+ <|im_end|> ใน logprobs แต่ไม่อยู่ใน content เหมือน vLLM) · neu = "ne" + "u"
  ชื่อโมเดล: Qwen/Qwen3-4B-Instruct-2507 (baseline) และ voc (trained) · ชื่ออื่น -> 404 แบบ vLLM
  label ได้จากคำสำคัญไทย + สัญญาณรบกวนที่กำหนดผลได้ (voc แม่นกว่า baseline) · conf สุ่มแต่กำหนดผลได้ (ไม่คงที่)
  --max-num-seqs จำลองความจุ: เกินจากนี้ต้องรอคิว (TTFT โตตามโหลด) · /health · /v1/models · /stub/stats
"""
import argparse
import asyncio
import hashlib
import json
import math
import time

import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse

BASE = "Qwen/Qwen3-4B-Instruct-2507"
Q_WORDS = ["ไหม", "มั้ย", "หรือเปล่า", "เท่าไหร่", "ยังไง", "อย่างไร", "หรือไม่", "กี่", "ที่ไหน", "ใคร", "อะไร", "?", "ได้บ้าง"]
NEG_WORDS = ["แย่", "ห่วย", "ช้า", "ไม่ดี", "เสีย", "โกง", "แพง", "ผิดหวัง", "ไม่พอใจ", "เลว", "ปัญหา", "โมโห", "ไม่ได้", "ไม่ค่อย"]
POS_WORDS = ["ดี", "ชอบ", "เยี่ยม", "สุดยอด", "ขอบคุณ", "ประทับใจ", "อร่อย", "เลิศ", "ปัง", "รัก", "สวย"]
LABELS = ["pos", "neu", "neg", "q"]
state = {"n": 0, "active": 0, "peak": 0, "per_model": {}}


def h(s):
    return int(hashlib.sha256(s.encode("utf-8")).hexdigest()[:12], 16)


def guess(text):
    t = text.strip()
    if any(w in t for w in Q_WORDS):
        return "q"
    neg = sum(w in t for w in NEG_WORDS)
    pos = sum(w in t for w in POS_WORDS)
    return "neg" if neg > pos else "pos" if pos > neg else "neu"


def decide(model, text):
    base = guess(text)
    r = h(f"{model}|{text}") % 100
    acc = 88 if model == "voc" else 58
    if r < acc:
        return base
    return LABELS[h(f"x|{model}|{text}") % 4]


def token_plan(model, text):
    lab = decide(model, text)
    conf = 0.35 + 0.64 * ((h(f"c|{model}|{text}") % 1000) / 1000.0)
    toks = ['{"', "label", '":', ' "'] + (["ne", "u"] if lab == "neu" else [lab]) + ['"}']
    lps = [-0.0001, -0.0, -0.0001, -0.0] + ([math.log(conf), -0.0007] if lab == "neu" else [math.log(conf)]) + [-0.0003]
    return lab, toks, lps


def lp_entry(tok, lp):
    b = list(tok.encode("utf-8"))
    return {"token": tok, "logprob": lp, "bytes": b, "top_logprobs": [{"token": tok, "logprob": lp, "bytes": b}]}


def create_app(a):
    app = FastAPI()
    sem = asyncio.Semaphore(a.max_num_seqs)
    names = [BASE, "voc"]

    @app.get("/health")
    async def health():
        return JSONResponse({}, status_code=200)

    @app.get("/v1/models")
    async def models():
        return {"object": "list", "data": [{"id": n, "object": "model"} for n in names]}

    @app.get("/stub/stats")
    async def stats():
        return {"name": a.name, **state}

    @app.post("/v1/chat/completions")
    async def chat(req: Request):
        body = await req.json()
        model = body.get("model")
        if model not in names:
            return JSONResponse({"object": "error", "message": f"The model `{model}` does not exist.", "type": "NotFoundError", "code": 404}, status_code=404)
        msgs = body.get("messages") or []
        user = next((m["content"] for m in reversed(msgs) if m.get("role") == "user"), "")
        want_lp = bool(body.get("logprobs"))
        max_tokens = int(body.get("max_tokens") or 16)
        lab, toks, lps = token_plan(model, user)
        toks_all, lps_all = toks + ["<|im_end|>"], lps + [-0.0002]
        finish = "stop"
        if max_tokens < len(toks_all):
            toks_all, lps_all, finish = toks_all[:max_tokens], lps_all[:max_tokens], "length"
        content = "".join(t for t in toks_all if t != "<|im_end|>")
        ct = len(toks_all)
        prompt_tokens = 208 + max(1, len(user) // 2)
        usage = {"prompt_tokens": prompt_tokens, "completion_tokens": ct, "total_tokens": prompt_tokens + ct}
        rid = f"chatcmpl-stub-{state['n']}"
        state["n"] += 1
        state["per_model"][model] = state["per_model"].get(model, 0) + 1
        await sem.acquire()
        state["active"] += 1
        state["peak"] = max(state["peak"], state["active"])
        streaming = bool(body.get("stream"))
        try:
            await asyncio.sleep(a.ttft_ms / 1000.0)
            if not streaming:
                await asyncio.sleep(ct / a.tps)
                ch = {"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": finish,
                      "logprobs": {"content": [lp_entry(t, l) for t, l in zip(toks_all, lps_all)]} if want_lp else None}
                return {"id": rid, "object": "chat.completion", "created": int(time.time()), "model": model, "choices": [ch], "usage": usage}
        except BaseException:
            if streaming:  # ถูกยกเลิกก่อนเริ่มสตรีม
                state["active"] -= 1
                sem.release()
            raise
        finally:
            if not streaming:  # โหมด stream คืนช่องใน gen() ตอนจบ
                state["active"] -= 1
                sem.release()

        async def gen():
            try:
                def chunk(delta, lp=None, fin=None, usage_=None, choices=True):
                    o = {"id": rid, "object": "chat.completion.chunk", "created": int(time.time()), "model": model,
                         "choices": [{"index": 0, "delta": delta, "logprobs": lp, "finish_reason": fin}] if choices else []}
                    if usage_:
                        o["usage"] = usage_
                    return "data: " + json.dumps(o, ensure_ascii=False) + "\n\n"
                yield chunk({"role": "assistant", "content": ""})  # chunk เปิด: content ว่าง (ไม่นับเป็น t_first)
                for i, (t, l) in enumerate(zip(toks_all, lps_all)):
                    await asyncio.sleep(1.0 / a.tps)
                    lp = {"content": [lp_entry(t, l)]} if want_lp else None
                    yield chunk({"content": "" if t == "<|im_end|>" else t}, lp, fin=(finish if i == len(toks_all) - 1 else None))
                if (body.get("stream_options") or {}).get("include_usage"):
                    yield chunk({}, choices=False, usage_=usage)
                yield "data: [DONE]\n\n"
            finally:
                state["active"] -= 1
                sem.release()
        return StreamingResponse(gen(), media_type="text/event-stream")

    return app


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--port", type=int, required=True)
    ap.add_argument("--name", default="stub")
    ap.add_argument("--ttft-ms", type=float, default=40.0)
    ap.add_argument("--tps", type=float, default=120.0, help="token ต่อวินาทีต่อคำขอ")
    ap.add_argument("--max-num-seqs", type=int, default=64)
    a = ap.parse_args()
    uvicorn.run(create_app(a), host=a.host, port=a.port, log_level="warning", access_log=False)


if __name__ == "__main__":
    main()
