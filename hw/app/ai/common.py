"""ค่าร่วมของสคริปต์ฝั่ง GPU (ร่างที่ยังไม่เคยรันบน GPU) · ตรรกะ conf_pct ต้องตรงกับ web/lib/confidence.js"""
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / "eval"))

NONCE = "0f4bd9qr42ne"
TAG = "hw-40b-0f4bd9"
SEED = int(hashlib.sha256(NONCE.encode()).hexdigest()[:8], 16)  # = 4035676113
BASE_MODEL = "Qwen/Qwen3-4B-Instruct-2507"
LABELS = ["pos", "neu", "neg", "q"]  # category 0 1 2 3 ของ wisesight_sentiment
MAX_CHARS = 500
HW_DIR = Path(__file__).resolve().parents[2]  # .../hw
PROMPT_PATH = HW_DIR / "results" / "train" / "prompt.md"


def extract_system_prompt(md):
    idx = md.find("## System prompt")
    rest = md[idx:] if idx >= 0 else md
    m = re.search(r"```[a-zA-Z]*\n(.*?)```", rest, re.S)
    return (m.group(1) if m else md).strip()


def load_system_prompt(path=PROMPT_PATH):
    return extract_system_prompt(Path(path).read_text(encoding="utf-8"))


def prompt_sha256(path=PROMPT_PATH):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def clean_text(text):
    """trim แล้วตัดเหลือ 500 ตัวอักษรแรก (code point)"""
    return text.strip()[:MAX_CHARS]


def text_sha256(text):
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()


def order_ids(ids):
    return sorted(ids, key=lambda i: hashlib.sha256(f"{NONCE}:{i}".encode()).hexdigest())


def iso_ms(ts=None):
    dt = datetime.fromtimestamp(ts, tz=timezone.utc) if ts is not None else datetime.now(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def now_utc():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def build_messages(system_prompt, text):
    return [{"role": "system", "content": system_prompt}, {"role": "user", "content": clean_text(text)}]


def assistant_answer(label):
    return json.dumps({"label": label}, ensure_ascii=False)  # {"label": "neg"}


from parse_answer import (answer_from_completion, conf_pct_from_logprobs, find_label_value_span as label_value_span,  # noqa: E402,F401
                          parse_label_content as parse_label)
