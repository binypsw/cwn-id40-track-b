"""ทดสอบรูปแบบข้อมูลเทรนกับ tokenizer จริง · รัน: TOK_DIR=<โฟลเดอร์ tokenizer> python -m unittest test_chat_format.py
(ถ้าไม่มี TOK_DIR จะดาวน์โหลด tokenizer ของ Qwen/Qwen3-4B-Instruct-2507 จาก HF)"""
import os
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
from chat_format import encode_example, render_prompt  # noqa: E402
from common import BASE_MODEL, load_system_prompt  # noqa: E402

TEXTS = ["มีแอลกอฮอลมั้ยคะ", "ทีเด็ดครับบอกเลย", "ภาคเหนือไม่ค่อยมีสาขาเลย สองมาตรฐานมาก!! เพิ่มสาขาหน่อยสิครับ", "ดี"]


class Format(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from transformers import AutoTokenizer
        cls.tok = AutoTokenizer.from_pretrained(os.environ.get("TOK_DIR") or BASE_MODEL)
        cls.sp = load_system_prompt()

    def test_prompt_is_exact_chatml(self):
        for t in TEXTS:
            manual = f"<|im_start|>system\n{self.sp}<|im_end|>\n<|im_start|>user\n{t}<|im_end|>\n<|im_start|>assistant\n"
            self.assertEqual(render_prompt(self.tok, self.sp, t), manual)

    def test_target_is_exactly_json_and_loss_masked(self):
        for lab in ["pos", "neu", "neg", "q"]:
            e = encode_example(self.tok, self.sp, TEXTS[0], lab, 1024)
            ids, labels, n = e["input_ids"], e["labels"], e["n_prompt"]
            self.assertEqual(len(ids), len(labels))
            self.assertTrue(all(x == -100 for x in labels[:n]))
            self.assertTrue(all(x != -100 for x in labels[n:]))
            self.assertEqual(labels[n:], ids[n:])
            self.assertEqual(self.tok.decode(labels[n:]), '{"label": "%s"}<|im_end|>' % lab)
            self.assertEqual(ids[-1], self.tok.convert_tokens_to_ids("<|im_end|>"))
            # prompt ส่วนต้นเท่ากับที่ serve จะ tokenize
            self.assertEqual(ids[:n], self.tok(render_prompt(self.tok, self.sp, TEXTS[0]), add_special_tokens=False)["input_ids"])

    def test_too_long_raises_not_truncates(self):
        with self.assertRaises(ValueError):
            encode_example(self.tok, self.sp, "ก" * 500, "neg", 100)


if __name__ == "__main__":
    unittest.main()
