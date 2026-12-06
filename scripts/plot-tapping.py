#!/usr/bin/env python3
"""Recreate the acoustic figure in TAPPING.md from the included public recordings."""

from pathlib import Path
import subprocess, json
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

root = Path(__file__).resolve().parents[1]
d = json.loads(subprocess.check_output(["node", root / "scripts/tap-figure-data.mjs"]))
fig, axes = plt.subplots(
    1,
    2,
    figsize=(11.6, 3.8),
    gridspec_kw={"width_ratios": [1.25, 1]},
    layout="constrained",
)
for ax in axes:
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", alpha=0.16)
a = axes[0]
a.set_title("When a desk tap arrives", loc="left", fontweight="bold")
for k, label, color in [
    ("envelope", "Broadband RMS · 1 ms", "#8793a0"),
    ("spectrum", "28–200 Hz · trailing FFT", "#155976"),
]:
    t, y = np.array(d[k]).T
    a.plot(t, y, color=color, lw=1.6 if k == "spectrum" else 1, label=label)
if abs(d["timestamp"]) < 1:
    a.axvline(
        d["timestamp"],
        color="#198754",
        linestyle="--",
        lw=1.5,
        label="Backdated tap / marked onset",
    )
else:
    a.axvline(0, color="#202633", linestyle=":", lw=1.5, label="Marked onset")
    a.axvline(
        d["timestamp"], color="#198754", linestyle="--", lw=1.5, label="Backdated tap"
    )
a.axvline(
    d["decision"], color="#cd5c20", linestyle="-.", lw=1.4, label="Decision available"
)
a.set(
    xlim=(-42, 135),
    ylim=(-83, -5),
    xlabel="Time from marked acoustic onset (ms)",
    ylabel="Level (dBFS)",
)
a.legend(fontsize=8, frameon=False, ncol=2, loc="lower right")
a = axes[1]
a.set_title("What calibration learns", loc="left", fontweight="bold")
k = np.arange(7)
width = 0.37
for i, (c, label) in enumerate(
    [
        ("#155976", "Churrumaki · original taps"),
        ("#cd5c20", "pjboyd · 880 Hz high-pass test"),
    ]
):
    a.bar(k + (i - 0.5) * width, d["profiles"][i], width, color=c, label=label)
a.set(
    xticks=k,
    xticklabels=[
        "28–65",
        "65–115",
        "115–200",
        "200–450",
        "450–1.2k",
        "1.2–3.2k",
        "3.2–10k",
    ],
    ylabel="Median tap excess (dB above room + spread)",
    xlabel="Analysis band (Hz)",
)
a.tick_params(axis="x", labelrotation=30)
a.legend(frameon=False, fontsize=8)
fig.savefig(root / "demo/tap-analysis.png", dpi=150, bbox_inches="tight")
plt.close(fig)
