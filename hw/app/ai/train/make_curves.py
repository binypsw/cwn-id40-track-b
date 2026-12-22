"""สร้าง curves.png จาก train-log.csv และ val-log.csv · python make_curves.py <โฟลเดอร์ results/train>"""
import csv
import sys
from pathlib import Path


def make_curves(out_dir):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    out_dir = Path(out_dir)
    tr = list(csv.DictReader(open(out_dir / "train-log.csv", encoding="utf-8")))
    va = list(csv.DictReader(open(out_dir / "val-log.csv", encoding="utf-8")))
    fig, ax = plt.subplots(1, 2, figsize=(11, 4))
    xs, ys = [int(r["step"]) for r in tr], [float(r["train_loss"]) for r in tr]
    ax[0].plot(xs, ys, lw=1, alpha=0.45, label="train loss (per step)")
    k = max(1, len(ys) // 20)
    if len(ys) > k:
        sm = [sum(ys[max(0, i - k + 1):i + 1]) / len(ys[max(0, i - k + 1):i + 1]) for i in range(len(ys))]
        ax[0].plot(xs, sm, lw=2, label=f"train loss (avg {k} steps)")
    vl = [(int(r["step"]), float(r["val_loss"])) for r in va if r["val_loss"] not in ("", None)]
    if vl:
        ax[0].plot(*zip(*vl), "o-", label="val loss")
    ax[0].set_xlabel("optimizer step")
    ax[0].set_ylabel("loss")
    ax[0].legend()
    ax[0].grid(alpha=0.3)
    f1 = [(int(r["step"]), float(r["val_metric"])) for r in va]
    if f1:
        ax[1].plot(*zip(*f1), "o-", color="tab:green")
    ax[1].set_xlabel("optimizer step")
    ax[1].set_ylabel("val macro_f1")
    ax[1].set_ylim(0, 1)
    ax[1].grid(alpha=0.3)
    fig.suptitle("hw-40b-0f4bd9 · VoiceOfCustomer · train / validation")
    fig.tight_layout()
    fig.savefig(out_dir / "curves.png", dpi=110)
    plt.close(fig)


if __name__ == "__main__":
    make_curves(sys.argv[1])
