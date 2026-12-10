"""Scope checks for the calibrated release using the 1981 service notes, printed page 14."""
from pathlib import Path

import numpy as np


SOURCE = "https://www.florian-anwander.de/roland_tr808/roland_TR-808_service-manual.pdf#page=14"
# A repeated oscillator in the table has separate rows for its low and high modes.
# Compare the low resonator of SD and the low oscillator of CB with the same mode in the WAVs.
MID_HZ = {"BD": 56, "SD": 238, "LT": 90, "MT": 135, "HT": 185, "LC": 185,
          "MC": 280, "HC": 400, "CL": 2500, "CB": 540}
ENDPOINT_HZ = {"LT": (80, 100), "MT": (120, 160), "HT": (165, 220),
               "LC": (165, 220), "MC": (250, 310), "HC": (370, 455)}
BD_DECAYS = {"00": 50, "50": 300, "10": 800}


def cases(parameters, rate):
    probes = []
    for mark, accent in [("00", 0), ("50", 0), ("10", 0), ("50", 1)]:
        board, _ = parameters("BD50" + mark)
        # Keep the accent step present while moving ACCENT between pot endpoints.
        board["knobs"] = [[i, accent if i == 0 else value] for i, value in board["knobs"]]
        probes.append(dict(id=f"scope-bd-{mark}-{accent}", sampleRate=rate, frames=3 * rate,
                           accent=1, **board))
    return probes


def measure_bd(raw, rate):
    signal = np.fromfile(raw, dtype="<f4").astype(float) * 10  # jack scale: 10 volts per full scale
    onset = np.flatnonzero(abs(signal) >= np.max(abs(signal)) * .01)[0]
    signal = signal[onset:]
    first = np.ptp(signal[:round(1.25 * rate / 56)])
    # Read a local peak-to-peak envelope over one nominal cycle every ms. Its timestamp is the
    # center of that window. Require four consecutive readings at or below 1/10 first swing.
    width, hop = round(rate / 56), round(rate / 1000)
    window = np.lib.stride_tricks.sliding_window_view(signal, width)[::hop]
    low = np.ptp(window, axis=1) <= .1 * first
    crossed = np.flatnonzero(np.convolve(low, np.ones(4, dtype=int), "valid") == 4)
    decay_ms = (crossed[0] * hop + width / 2) * 1000 / rate if len(crossed) else None
    return {"first_swing_vpp": first, "decay_to_tenth_ms": decay_ms}


def report(raw_dir, rows, rate):
    pitch = []
    for row in rows:
        stem = Path(row["file"]).stem
        voice, controls = stem[:2], row["controls"]
        if voice in MID_HZ and all(value == .5 for value in controls):
            nominal = MID_HZ[voice]
        elif voice in ENDPOINT_HZ and controls in ([0], [1]):
            nominal = ENDPOINT_HZ[voice][int(controls[0])]
        else:
            continue
        pitch.append(dict(file=row["file"], printed_hz=nominal, model_hz=row["model_peak_hz"],
                          measured_unit_hz=row["reference_peak_hz"]))
    scopes = {mark: measure_bd(raw_dir / f"scope-bd-{mark}-0.f32", rate) for mark in BD_DECAYS}
    accent = measure_bd(raw_dir / "scope-bd-50-1.f32", rate)
    return dict(source=SOURCE, frequency=pitch,
                bd_amplitude_vpp={
                    "accent_min": dict(printed=3.5, model=scopes["50"]["first_swing_vpp"]),
                    "accent_max": dict(printed=10, model=accent["first_swing_vpp"])},
                bd_decay_ms={name: dict(printed=BD_DECAYS[mark], model=scopes[mark]["decay_to_tenth_ms"])
                             for mark, name in [("00", "short"), ("50", "mid"), ("10", "long")]})
