"""รูปแบบ prompt/คำตอบของข้อมูลเทรน (ต้องเหมือนตอน serve ทุกประการ)

- prompt = chat template ของโมเดล (system + user + generation prompt) แปลงเป็นข้อความก่อนแล้วค่อย tokenize
  (vLLM ทำแบบเดียวกัน: render template -> tokenize) ไม่ใช้ apply_chat_template(tokenize=True) เพราะ transformers 5 คืน BatchEncoding
- คำตอบ = {"label": "<l>"} + <|im_end|> tokenize แยกจาก prompt (ตอน serve โมเดลสร้าง token ต่อจาก prompt ที่ tokenize แยกอยู่แล้ว)
- labels: -100 ทั้งส่วน prompt, ค่าจริงเฉพาะส่วนคำตอบ (รวม <|im_end|>) -> คิด loss จากคำตอบอย่างเดียว
- ห้ามตัดจนคำตอบหาย: ยาวเกิน max_len -> ValueError (ไม่ตัดเงียบ ๆ)
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import assistant_answer, build_messages  # noqa: E402

EOS_TEXT = "<|im_end|>"


def render_prompt(tok, system_prompt, text):
    return tok.apply_chat_template(build_messages(system_prompt, text), add_generation_prompt=True, tokenize=False)


def encode_example(tok, system_prompt, text, label, max_len):
    prompt_ids = list(tok(render_prompt(tok, system_prompt, text), add_special_tokens=False)["input_ids"])
    ans_ids = list(tok(assistant_answer(label) + EOS_TEXT, add_special_tokens=False)["input_ids"])
    if len(prompt_ids) + len(ans_ids) > max_len:
        raise ValueError(f"ตัวอย่างยาว {len(prompt_ids) + len(ans_ids)} token เกิน max_len={max_len}")
    return {"input_ids": prompt_ids + ans_ids, "labels": [-100] * len(prompt_ids) + ans_ids, "n_prompt": len(prompt_ids)}
