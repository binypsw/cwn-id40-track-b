"""LoRA/QLoRA บน Qwen/Qwen3-4B-Instruct-2507 สำหรับ VoiceOfCustomer (แทร็ก B ข้อ 2)

สถานะ: ซ้อมบน CPU ด้วยโมเดลเล็ก (--smoke) แล้ว · ยังไม่เคยรันบน GPU จริง (ดู RUNBOOK.md หัวข้อ "สิ่งที่ยังพิสูจน์ไม่ได้")

รัน (เครื่องเช่า 2 GPU · DDP):  torchrun --nproc_per_node 2 train_qwen.py --out ~/hw/results/train
รัน (GPU เดียว):               python train_qwen.py --out ~/hw/results/train
ซ้อม CPU:                      python train_qwen.py --smoke --base-model <โฟลเดอร์/ชื่อโมเดลเล็ก> --out <โฟลเดอร์ชั่วคราว>
วัดความเร็วอย่างเดียวแล้วจบ:    torchrun --nproc_per_node 2 train_qwen.py --bench-only --out /tmp/bench

ข้อมูล: pythainlp/wisesight_sentiment · train 8,000 + validation 800 แถวตามสูตรโจทย์ (SEED จาก nonce) · ตัดข้อความ 500 ตัวอักษร
  ห้ามแตะ split test: ตัวโหลด data/wisesight.py ปฏิเสธ "test" · เลือก checkpoint จาก macro_f1 ของ validation เท่านั้น
รูปแบบข้อมูลเทรน = results/train/prompt.md (system) + user = ข้อความ · assistant = {"label": "<l>"}<|im_end|> · loss เฉพาะส่วนคำตอบ

ผลลัพธ์ใน --out: split.json train-config.json train-log.csv val-log.csv model-card.json curves.png
  adapter/ (โฟลเดอร์ที่ vLLM โหลด) · weights/adapter.tar.gz (asset ของ Release · sha256 อยู่ใน model-card.json)
  val-metrics.jsonl (เสริม: F1 รายคลาสต่อ epoch)

----- ความเสี่ยงด้านเวลา (ประเมินจากตัวเลขจริงของข้อมูล · ไม่ใช่ผลวัดบน GPU) -----
  โทเค็นต่อ epoch (tokenizer จริงของ Qwen3, 8,000 แถว): รวม 2.11 ล้าน (เฉลี่ย 264/แถว · มัธยฐาน 239 · p95 404 · สูงสุด 570)
  โดย system prompt ปัจจุบัน 208 token = ~79% ของทุกแถว -> ย่อ prompt เป็นตัวเร่งที่แรงที่สุด (ต้องแก้ prompt.md ก่อน "ล็อก")
  FLOPs ต่อ token ≈ 4·N (LoRA ไม่มี weight-grad) หรือ 6·N (เปิด gradient checkpointing) เมื่อ N≈4.0e9 (รวม lm_head)
  สมมติ RTX 3090 bf16 ใช้ได้จริง 20–30 TFLOPs (peak 71 · MFU 30–40%) · QLoRA ช้ากว่า LoRA ราว 25–35% (dequant)
  จัดชุดความยาวใกล้กัน (ในสคริปต์นี้) -> padding ~5% (สุ่มล้วน ๆ ได้ 40–60%)
  => 1 epoch ≈ 3.5e16 (ไม่เปิด ckpt) – 5.3e16 FLOPs (เปิด ckpt) ≈ 900–1,900 token/วินาที/GPU
     GPU เดียว: 20–29 นาที (ไม่ ckpt) / 29–44 นาที (ckpt) ต่อ epoch -> 2 epochs ไม่พอใน 50 นาทีถ้าช้าสุด
     2 GPU DDP: ครึ่งหนึ่ง = 10–15 / 15–22 นาทีต่อ epoch -> 2 epochs = 20–44 นาที (+ โหลดโมเดล ~2 + eval ~1.5 นาที/epoch)
     QLoRA: ช้ากว่าอีก ~30% -> 2 epochs เสี่ยงเกิน 50 นาที ไม่แนะนำ · ถ้า --bench-only ได้ tokens_per_s_per_gpu < ~600 แปลว่ามีอะไรผิด
  ค่าเริ่มต้นที่ปลอดภัย: LoRA bf16 (ไม่ใช่ QLoRA) · 2 GPU DDP · 2 epochs · batch/GPU 8 · accum 2 (global 32) · max_len 768
     · gradient checkpointing เปิด · class-power 0.5 (ถ่วง q/neg ภายใน 8,000 แถวโดยจำนวนตัวอย่างต่อ epoch คงที่ 8,000)
  --auto-fit (เปิดเป็นค่าเริ่มต้น): วัดความเร็วจริง 1 นาทีก่อนเทรน (รวมทดสอบ OOM ด้วยชุดที่ยาวที่สุด) แล้วลด max_steps ให้
     จบก่อนเวลา --max-minutes ถ้าช้ากว่าที่คิด -> ตัด LR schedule ให้ถูกต้องแทนการหยุดกลางคัน
  --max-minutes (ค่าเริ่มต้น 55 นับตั้งแต่สคริปต์เริ่ม รวมโหลดโมเดล/eval/บันทึก): ตัวกันสุดท้าย หยุดเทรนเมื่อเวลาที่เหลือ
     น้อยกว่า --finish-reserve-min (ค่าเริ่มต้น 4) แล้ว eval ท้าย + บันทึก adapter ตามปกติ
"""
import argparse
import csv
import hashlib
import json
import math
import os
import random
import sys
import tarfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
AI = HERE.parent
for p in (AI, AI / "eval", AI / "data", HERE):
    sys.path.insert(0, str(p))
import wisesight as ws  # noqa: E402
from chat_format import encode_example, render_prompt  # noqa: E402
from common import BASE_MODEL, HW_DIR, SEED, TAG, load_system_prompt, now_utc, prompt_sha256  # noqa: E402
from metrics import compute_metrics  # noqa: E402
from parse_answer import parse_label_content  # noqa: E402

SMOKE_MODEL = "Qwen/Qwen2.5-0.5B-Instruct"
LABELS = ws.LABELS


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", default=None, help="ค่าเริ่มต้น <hw>/results/train (โหมด --smoke บังคับระบุเอง กันเขียนทับผลจริง)")
    ap.add_argument("--data-dir", default=None, help="โฟลเดอร์ parquet ของ wisesight (ค่าเริ่มต้น env WISESIGHT_DIR หรือ ~/hw/data/wisesight)")
    ap.add_argument("--base-model", default=None, help=f"ค่าเริ่มต้น {BASE_MODEL} (โหมด --smoke: {SMOKE_MODEL})")
    ap.add_argument("--smoke", action="store_true", help="ซ้อมบน CPU: โมเดลเล็ก · ≤200 แถว · ~20 step · ไม่ auto-fit/qlora")
    ap.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    ap.add_argument("--method", choices=["lora", "qlora"], default="lora")
    ap.add_argument("--lora-rank", type=int, default=16)
    ap.add_argument("--lora-alpha", type=int, default=32)
    ap.add_argument("--epochs", type=int, default=2)
    ap.add_argument("--max-steps", type=int, default=None, help="จำกัดจำนวน optimizer step (ค่าเริ่มต้น: ไม่จำกัด · smoke: 20)")
    ap.add_argument("--batch-size", type=int, default=None, help="ต่อ GPU/โปรเซส (ค่าเริ่มต้น 8 · smoke 4)")
    ap.add_argument("--grad-accum", type=int, default=None, help="ค่าเริ่มต้น 2 (smoke 1)")
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--max-len", type=int, default=768, help="ยาวเกิน = error ไม่ตัดเงียบ ๆ (ข้อมูลจริงยาวสุด 570)")
    ap.add_argument("--class-power", type=float, default=0.5,
                    help="สัดส่วนคลาสต่อ epoch ∝ จำนวนแถวของคลาส^p ภายใน 8,000 แถวที่เลือก (1=ตามธรรมชาติ · 0.5=ถ่วงพอประมาณ · 0=เท่ากันหมด)")
    ap.add_argument("--train-n", type=int, default=None, help="ใช้เฉพาะ n แถวจาก 8,000 (smoke: 200)")
    ap.add_argument("--val-n", type=int, default=None, help="ใช้เฉพาะ n แถวจาก 800 (smoke: 32)")
    ap.add_argument("--grad-ckpt", action=argparse.BooleanOptionalAction, default=None, help="ค่าเริ่มต้น: เปิดบน GPU · ปิดบน CPU")
    ap.add_argument("--auto-fit", action=argparse.BooleanOptionalAction, default=None, help="วัดความเร็วแล้วจำกัด max_steps (ค่าเริ่มต้น: เปิดบน GPU)")
    ap.add_argument("--bench-only", action="store_true", help="วัดความเร็ว/หน่วยความจำแล้วจบ (ไม่เทรน ไม่เขียนไฟล์ผล)")
    ap.add_argument("--max-minutes", type=float, default=55.0)
    ap.add_argument("--finish-reserve-min", type=float, default=4.0)
    args = ap.parse_args(argv)
    if args.smoke and not args.out:
        ap.error("--smoke ต้องระบุ --out เป็นโฟลเดอร์ชั่วคราวนอก hw/results (กันเขียนทับผลจริง)")
    args.out = args.out or str(HW_DIR / "results" / "train")
    sm = args.smoke
    args.base_model = args.base_model or (SMOKE_MODEL if sm else BASE_MODEL)
    if args.train_n is None and sm:
        args.train_n = 200
    if args.val_n is None and sm:
        args.val_n = 32
    if args.max_steps is None and sm:
        args.max_steps = 20
    args.batch_size = args.batch_size or (4 if sm else 8)
    args.grad_accum = args.grad_accum or (1 if sm else 2)
    return args


def pick(rows, n, salt):
    """ย่อยแถวแบบกำหนดผลได้ (เฉพาะโหมดซ้อม) · คง q ให้มีอย่างน้อยบางส่วนโดยสุ่มแยกตามคลาส"""
    if not n or n >= len(rows):
        return rows
    rng = random.Random(SEED + salt)
    by = {}
    for r in rows:
        by.setdefault(r["label"], []).append(r)
    out = []
    for l, rs in sorted(by.items()):
        k = max(2, round(n * len(rs) / len(rows)))
        out += rng.sample(rs, min(k, len(rs)))
    return sorted(out, key=lambda r: int(r["id"]))[: max(n, 8)]


def class_quotas(counts, total, power):
    w = {c: n ** power for c, n in counts.items() if n}
    s = sum(w.values())
    q = {c: int(round(total * v / s)) for c, v in w.items()}
    diff = total - sum(q.values())
    q[max(q, key=q.get)] += diff
    return q


def main(argv=None):
    for st in (sys.stdout, sys.stderr):  # เครื่อง locale ไม่ใช่ UTF-8 (เช่น Windows) พิมพ์ภาษาไทยได้
        try:
            st.reconfigure(encoding="utf-8", errors="replace")
        except Exception:  # noqa: BLE001
            pass
    args = parse_args(argv)
    t_begin = time.time()
    import torch
    from peft import LoraConfig, get_peft_model
    from transformers import AutoModelForCausalLM, AutoTokenizer, Trainer, TrainerCallback, TrainingArguments

    rank = int(os.environ.get("RANK", 0))
    local_rank = int(os.environ.get("LOCAL_RANK", 0))
    world = int(os.environ.get("WORLD_SIZE", 1))
    main_proc = rank == 0
    use_cuda = (args.device == "cuda") or (args.device == "auto" and torch.cuda.is_available() and not args.smoke)
    if args.device == "cuda" and not torch.cuda.is_available():
        sys.exit("--device cuda แต่ไม่พบ GPU")
    device = torch.device("cuda", local_rank) if use_cuda else torch.device("cpu")
    if use_cuda:
        torch.cuda.set_device(device)
    grad_ckpt = args.grad_ckpt if args.grad_ckpt is not None else use_cuda
    auto_fit = args.auto_fit if args.auto_fit is not None else (use_cuda and not args.smoke)
    method = args.method
    if method == "qlora" and not use_cuda:
        print("WARN: QLoRA ต้องใช้ bitsandbytes บน GPU -> ใช้ LoRA แทนในโหมด CPU", flush=True)
        method = "lora"
    if world > 1:  # ต้องมี process group ก่อนวัดความเร็ว เพื่อให้ทุก rank ตกลง max_steps เท่ากัน (Trainer/accelerate ใช้ group เดิมต่อ)
        import torch.distributed as dist
        if not dist.is_initialized():
            dist.init_process_group(backend="nccl" if use_cuda else "gloo")
    torch.manual_seed(SEED)
    random.seed(SEED)

    out = Path(args.out)
    if main_proc:
        out.mkdir(parents=True, exist_ok=True)

    def log(*a):
        if main_proc:
            print(f"[{now_utc()}]", *a, flush=True)

    # ---------- ข้อมูล ----------
    tr_all = ws.load_selected("train", args.data_dir)
    va_all = ws.load_selected("validation", args.data_dir)
    assert len(tr_all) == ws.N_TRAIN and len(va_all) == ws.N_VAL
    split = {"seed": SEED, "text_truncated_to": 500,
             "train": [{"id": r["id"], "sha256": hashlib.sha256(r["text"].strip().encode()).hexdigest()} for r in tr_all],
             "val": [{"id": r["id"], "sha256": hashlib.sha256(r["text"].strip().encode()).hexdigest()} for r in va_all]}
    if main_proc and not args.bench_only:
        (out / "split.json").write_text(json.dumps(split, ensure_ascii=False), encoding="utf-8")
    train_rows, val_rows = pick(tr_all, args.train_n, 1), pick(va_all, args.val_n, 2)
    log(f"train rows {len(train_rows)}/{len(tr_all)} · val rows {len(val_rows)}/{len(va_all)} · seed {SEED} · world {world} · device {device}")

    system_prompt = load_system_prompt()
    tok = AutoTokenizer.from_pretrained(args.base_model)
    tok.padding_side = "right"
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    enc_train = [encode_example(tok, system_prompt, r["text"], r["label"], args.max_len) for r in train_rows]
    enc_val = [encode_example(tok, system_prompt, r["text"], r["label"], args.max_len) for r in val_rows]
    lens_train = [len(e["input_ids"]) for e in enc_train]
    log(f"tokens/แถว: เฉลี่ย {sum(lens_train) / len(lens_train):.0f} สูงสุด {max(lens_train)} · รวมต่อ epoch {sum(lens_train):,}")

    counts = {}
    for r in train_rows:
        counts[r["label"]] = counts.get(r["label"], 0) + 1
    quotas = class_quotas(counts, len(train_rows), args.class_power)
    log(f"class counts {counts} -> quota/epoch (power {args.class_power}) {quotas}")

    class EpochData(torch.utils.data.Dataset):
        """จำนวนตัวอย่างต่อ epoch = จำนวนแถวเทรน (ค่าคงที่) · ถ่วงคลาสตาม quota (ใช้เฉพาะแถวที่เลือก) · จัดชุดความยาวใกล้กัน"""

        def __init__(self):
            self.n = len(enc_train)
            self.by = {}
            for i, r in enumerate(train_rows):
                self.by.setdefault(r["label"], []).append(i)
            self.order = list(range(self.n))
            self.epoch = -1
            self.set_epoch(0)

        def set_epoch(self, e):
            if e == self.epoch:
                return
            self.epoch = e
            rng = random.Random(SEED * 1000 + e)
            picked = []
            for c, rows_c in self.by.items():
                k = quotas[c]
                pool = []
                while len(pool) < k:
                    perm = rows_c[:]
                    rng.shuffle(perm)
                    pool += perm
                picked += pool[:k]
            rng.shuffle(picked)
            bs = args.batch_size
            chunk = bs * 16  # เรียงตามความยาวภายใน chunk (ลด padding) แล้วสลับลำดับ batch
            batches = []
            for j in range(0, len(picked), chunk):
                c = sorted(picked[j:j + chunk], key=lambda i: lens_train[i])
                batches += [c[k:k + bs] for k in range(0, len(c), bs)]
            rng.shuffle(batches)
            self.order = [i for b in batches for i in b]

        def __len__(self):
            return self.n

        def __getitem__(self, i):
            return enc_train[self.order[i]]

    class PlainRows(torch.utils.data.Dataset):
        def __init__(self, items):
            self.items = items

        def __len__(self):
            return len(self.items)

        def __getitem__(self, i):
            return self.items[i]

    def collate(batch):
        m = max(len(b["input_ids"]) for b in batch)
        ids = torch.full((len(batch), m), tok.pad_token_id, dtype=torch.long)
        lab = torch.full((len(batch), m), -100, dtype=torch.long)
        att = torch.zeros((len(batch), m), dtype=torch.long)
        for i, b in enumerate(batch):
            n = len(b["input_ids"])
            ids[i, :n] = torch.tensor(b["input_ids"])
            lab[i, :n] = torch.tensor(b["labels"])
            att[i, :n] = 1
        return {"input_ids": ids, "labels": lab, "attention_mask": att}

    train_ds = EpochData()

    # ---------- โมเดล ----------
    dtype = torch.bfloat16 if use_cuda else torch.float32
    kw = {}
    if method == "qlora":
        from transformers import BitsAndBytesConfig
        kw["quantization_config"] = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.bfloat16,
                                                       bnb_4bit_use_double_quant=True)
    def load_model():
        for key in ("dtype", "torch_dtype"):  # transformers 5 ใช้ dtype · รุ่นเก่าใช้ torch_dtype
            try:
                return AutoModelForCausalLM.from_pretrained(args.base_model, **{key: dtype}, **kw)
            except TypeError:
                continue
        raise RuntimeError("from_pretrained ไม่รับทั้ง dtype และ torch_dtype")
    model = load_model()
    if method == "qlora":
        from peft import prepare_model_for_kbit_training
        model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=grad_ckpt,
                                                gradient_checkpointing_kwargs={"use_reentrant": False})
    else:
        model = model.to(device)
        if grad_ckpt:
            model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
            model.config.use_cache = False
    model = get_peft_model(model, LoraConfig(
        r=args.lora_rank, lora_alpha=args.lora_alpha, lora_dropout=0.05, task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]))
    if main_proc:
        model.print_trainable_parameters()
    model_device = next(model.parameters()).device

    # ---------- วัด macro_f1 บน validation (generate ด้วย greedy) ----------
    @torch.no_grad()
    def val_predict(rows, bs=16):
        was_training = model.training
        model.eval()
        tok.padding_side = "left"
        preds = []
        for i in range(0, len(rows), bs):
            texts = [render_prompt(tok, system_prompt, r["text"]) for r in rows[i:i + bs]]
            enc = tok(texts, return_tensors="pt", padding=True, add_special_tokens=False).to(model_device)
            gen = model.generate(**enc, max_new_tokens=16, do_sample=False, pad_token_id=tok.pad_token_id, use_cache=True)
            for g in gen[:, enc["input_ids"].shape[1]:]:
                preds.append(parse_label_content(tok.decode(g, skip_special_tokens=True)))
        tok.padding_side = "right"
        if was_training:
            model.train()
        return preds

    def val_metrics():
        m = compute_metrics([r["label"] for r in val_rows], val_predict(val_rows))
        return m

    # ---------- วัดความเร็วก่อนเทรน (OOM ด้วยชุดที่ยาวที่สุด + ประเมิน max_steps) ----------
    steps_per_epoch = max(1, math.ceil(len(train_ds) / (args.batch_size * args.grad_accum * world)))
    planned_steps = steps_per_epoch * args.epochs if args.max_steps is None else min(args.max_steps, steps_per_epoch * args.epochs)
    fit_info = {"enabled": bool(auto_fit or args.bench_only)}
    if auto_fit or args.bench_only:
        model.train()
        order = sorted(range(len(enc_train)), key=lambda i: lens_train[i])
        longest = [enc_train[i] for i in order[-args.batch_size:]]
        nb = len(train_ds) // args.batch_size
        probe_idx = [int(j * (nb - 1) / 5) for j in range(6)]
        probes = [[train_ds[b * args.batch_size + k] for k in range(args.batch_size)] for b in probe_idx]

        def run_micro(items):
            batch = {k: v.to(model_device) for k, v in collate(items).items()}
            t = time.time()
            loss = model(**batch).loss
            loss.backward()
            if use_cuda:
                torch.cuda.synchronize()
            model.zero_grad(set_to_none=True)
            return time.time() - t, int(batch["attention_mask"].sum())

        if use_cuda:
            torch.cuda.reset_peak_memory_stats()
        run_micro(longest)  # อุ่นเครื่อง + ทดสอบ OOM กับ batch ที่ยาวที่สุด
        peak_mb = int(torch.cuda.max_memory_allocated() / 1e6) if use_cuda else 0
        times = [run_micro(p) for p in probes]
        sec_micro = sum(t for t, _ in times) / len(times)
        tok_per_s = sum(n for _, n in times) / sum(t for t, _ in times)
        t_eval0 = time.time()
        val_predict(val_rows[:min(len(val_rows), 16)])
        eval_sec = (time.time() - t_eval0) * max(1, len(val_rows) / 16) * 1.3 + 15  # generate + eval_loss โดยประมาณ
        step_sec = sec_micro * args.grad_accum
        elapsed = time.time() - t_begin
        n_evals = max(1, min(args.epochs, math.ceil(planned_steps / steps_per_epoch)))
        budget = args.max_minutes * 60 - elapsed - args.finish_reserve_min * 60 - n_evals * eval_sec
        fit_steps = max(0, int(budget / step_sec * 0.95))
        fit_local = fit_steps
        if world > 1:  # แต่ละ rank วัดเวลาเอง -> ต้องใช้ค่าต่ำสุดร่วมกัน ไม่งั้น rank หนึ่งหยุดก่อนแล้วอีก rank ค้างใน collective
            import torch.distributed as dist
            t = torch.tensor([fit_steps], device=model_device)
            dist.all_reduce(t, op=dist.ReduceOp.MIN)
            fit_steps = int(t.item())
        fit_info.update({"sec_per_microbatch": round(sec_micro, 3), "step_sec": round(step_sec, 3), "tokens_per_s_per_gpu": int(tok_per_s),
                         "peak_mem_mb_longest_batch": peak_mb, "eval_sec_est": int(eval_sec), "budget_sec": int(budget),
                         "steps_per_epoch": steps_per_epoch, "planned_steps": planned_steps, "fit_steps": fit_steps, "fit_steps_this_rank": fit_local,
                         "est_train_min_planned": round(planned_steps * step_sec / 60, 1)})
        print(f"[{now_utc()}] BENCH rank{rank}", json.dumps(fit_info), flush=True)
        if args.bench_only:
            return fit_info
        if fit_steps < planned_steps:
            log(f"WARN: ช้ากว่าแผน -> จำกัด max_steps {planned_steps} -> {fit_steps} (ให้ LR schedule จบพอดีเวลา)")
            args.max_steps, planned_steps = fit_steps, fit_steps
            fit_info["capped"] = True
        if fit_steps < 10:
            sys.exit("เวลา/ความเร็วไม่พอให้เทรนอย่างน้อย 10 step · ปรับ --batch-size/--epochs หรือย่อ prompt")
        # ใช้ model ต่อได้: ไม่มีการอัปเดตน้ำหนักระหว่างวัด (ไม่เรียก optimizer.step)

    # ---------- เทรน ----------
    train_log = vw = tw = val_log = None
    if main_proc:
        train_log = open(out / "train-log.csv", "w", newline="", encoding="utf-8")
        val_log = open(out / "val-log.csv", "w", newline="", encoding="utf-8")
        tw, vw = csv.writer(train_log), csv.writer(val_log)
        tw.writerow(["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"])
        vw.writerow(["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"])
        vm_log = open(out / "val-metrics.jsonl", "w", encoding="utf-8")
    state = {"best_f1": -1.0, "best_epoch": None, "stopped_by_time": False, "last_eval_step": -1, "val_loss": None}
    best_dir = out / "adapter"
    stop_at = t_begin + (args.max_minutes - args.finish_reserve_min) * 60

    def record_eval(step, epoch_f, val_loss):
        """รัน val F1 (เฉพาะ rank 0) · เขียน val-log · เก็บ adapter ถ้าดีที่สุด"""
        if not main_proc:
            return
        m = val_metrics()
        ep = max(1, math.ceil(epoch_f - 1e-6))  # หยุดกลาง epoch = นับเป็น epoch ที่กำลังเทรน
        vw.writerow([TAG, now_utc(), ep, step, "" if val_loss is None else val_loss, m["macro_f1"]])
        val_log.flush()
        vm_log.write(json.dumps({"epoch": ep, "step": step, **m}, ensure_ascii=False) + "\n")
        vm_log.flush()
        log(f"val epoch {ep} step {step}: loss={val_loss} macro_f1={m['macro_f1']} f1={m['f1_per_class']}")
        if m["macro_f1"] > state["best_f1"]:  # เลือก checkpoint จาก validation เท่านั้น
            state["best_f1"], state["best_epoch"] = m["macro_f1"], ep
            model.save_pretrained(best_dir)

    def sync_stop(flag):
        if world > 1:
            import torch.distributed as dist
            t = torch.tensor([1 if flag else 0], device=model_device)
            dist.all_reduce(t, op=dist.ReduceOp.MAX)
            return bool(t.item())
        return flag

    class Hooks(TrainerCallback):
        def on_epoch_begin(self, a, s, c, **k):
            train_ds.set_epoch(int(s.epoch or 0))

        def on_log(self, a, s, c, logs=None, **k):
            if main_proc and logs and "loss" in logs:
                mem = int(torch.cuda.max_memory_allocated() / 1e6) if use_cuda else 0
                tw.writerow([TAG, now_utc(), s.global_step, round(s.epoch or 0, 4), logs["loss"], logs.get("learning_rate", ""), mem])
                train_log.flush()

        def on_step_end(self, a, s, c, **k):
            if sync_stop(time.time() > stop_at):
                state["stopped_by_time"] = True
                c.should_training_stop = True

        def on_evaluate(self, a, s, c, metrics=None, **k):
            state["last_eval_step"] = s.global_step  # ทุก rank (ใช้ตัดสินใจ eval ท้ายให้ตรงกัน)
            record_eval(s.global_step, s.epoch or 0, (metrics or {}).get("eval_loss"))

    class GroupedTrainer(Trainer):
        def _get_train_sampler(self, *a, **k):  # ลำดับกำหนดโดย EpochData (จัดชุดตามความยาวแล้ว) · accelerate แบ่ง batch ให้แต่ละ rank
            return torch.utils.data.SequentialSampler(self.train_dataset)

    warmup = max(1, int(0.03 * planned_steps))
    targs = dict(
        output_dir=str(out / "_trainer"), num_train_epochs=args.epochs, per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=args.batch_size, gradient_accumulation_steps=args.grad_accum, learning_rate=args.lr,
        lr_scheduler_type="cosine", warmup_steps=warmup, logging_steps=1, eval_strategy="epoch", save_strategy="no",
        report_to="none", seed=SEED, data_seed=SEED, remove_unused_columns=False, dataloader_num_workers=0,
        prediction_loss_only=True, bf16=use_cuda, use_cpu=not use_cuda, gradient_checkpointing=grad_ckpt,
        gradient_checkpointing_kwargs={"use_reentrant": False}, ddp_find_unused_parameters=False, disable_tqdm=not main_proc)
    if args.max_steps is not None:
        targs["max_steps"] = args.max_steps
    trainer = GroupedTrainer(model=model, args=TrainingArguments(**targs), train_dataset=train_ds, eval_dataset=PlainRows(enc_val),
                             data_collator=collate, callbacks=[Hooks()])
    t_train = time.time()
    trainer.train()
    train_seconds = int(time.time() - t_train)
    gs = trainer.state.global_step
    if state["last_eval_step"] != gs:  # หยุดกลางคัน (เวลา/max_steps) -> eval ท้ายหนึ่งรอบ · ทุก rank ต้องเรียก (มี collective) · callback บันทึกเฉพาะ rank 0
        trainer.evaluate()
    if world > 1:
        import torch.distributed as dist
        dist.barrier()
    if not main_proc:
        return
    train_log.close()
    val_log.close()
    vm_log.close()

    # ---------- สรุปผล ----------
    (out / "train-config.json").write_text(json.dumps({
        "tag": TAG, "base_model": args.base_model, "method": method, "seed": SEED, "epochs": args.epochs,
        "batch_size": args.batch_size * args.grad_accum * world, "per_device_batch_size": args.batch_size,
        "grad_accum": args.grad_accum, "learning_rate": args.lr, "lora_rank": args.lora_rank, "lora_alpha": args.lora_alpha,
        "max_len": args.max_len, "gpus": world if use_cuda else 0, "processes": world, "class_power": args.class_power,
        "train_rows": len(train_rows), "val_rows": len(val_rows), "optimizer_steps": gs, "max_steps": args.max_steps,
        "gradient_checkpointing": grad_ckpt, "selected_checkpoint": f"epoch-{state['best_epoch']}",
        "best_val_macro_f1": state["best_f1"], "prompt_sha256": prompt_sha256(), "stopped_by_time_guard": state["stopped_by_time"],
        "max_minutes": args.max_minutes, "auto_fit": fit_info, "smoke": bool(args.smoke),
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    (out / "weights").mkdir(exist_ok=True)
    tar_path = out / "weights" / "adapter.tar.gz"
    with tarfile.open(tar_path, "w:gz") as tf:
        tf.add(best_dir, arcname="adapter")
    h = hashlib.sha256(tar_path.read_bytes()).hexdigest()
    (out / "model-card.json").write_text(json.dumps({
        "tag": TAG, "base_model": args.base_model, "train_seconds": train_seconds, "best_epoch": state["best_epoch"],
        "val_macro_f1": state["best_f1"],
        "files": [{"name": "adapter.tar.gz", "sha256": h, "bytes": tar_path.stat().st_size}],
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        from make_curves import make_curves
        make_curves(out)
    except Exception as e:  # noqa: BLE001  กราฟพลาดต้องไม่ทำให้ผลเทรนหาย
        print("WARN curves.png:", repr(e))
    shutil_clean = out / "_trainer"
    if shutil_clean.exists():
        import shutil
        shutil.rmtree(shutil_clean, ignore_errors=True)
    log(f"done: train_seconds={train_seconds} steps={gs} best_epoch={state['best_epoch']} val_macro_f1={state['best_f1']} "
        f"elapsed_total_min={(time.time() - t_begin) / 60:.1f} adapter.tar.gz sha256={h}")


if __name__ == "__main__":
    main()
