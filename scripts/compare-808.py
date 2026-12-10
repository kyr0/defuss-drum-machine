#!/usr/bin/env python3
"""Compare the release circuit's individual outputs with the 116 Fischer recordings. Requires NumPy and Node."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

import numpy as np
from compare808 import service


ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / "samples/dm808"
SR = 44100
LEVELS = [1, 4, 7, 9, 11, 13, 14, 15, 16, 19, 21]
# Voice is an individual-output jack index. Alternate switches select the shared hardware rows.
# The following knob indices are the C ABI's Controls declaration order. The recording filenames carry
# the first knob first (TONE before DECAY/SNAPPY) and a two-digit mark for each control.
INSTRUMENTS = {
    "BD": (0, None, [2, 3]), "SD": (1, None, [5, 6]),
    "LT": (2, None, [8]), "MT": (3, None, [10]), "HT": (4, None, [12]),
    "LC": (2, 0, [8]), "MC": (3, 1, [10]), "HC": (4, 2, [12]),
    "RS": (5, None, []), "CL": (5, 3, []), "CP": (6, None, []), "MA": (6, 4, []),
    "CB": (7, None, []), "CY": (8, None, [17, 18]), "OH": (9, None, [20]), "CH": (10, None, []),
}
MARKS = {"00": 0.0, "25": 0.25, "50": 0.5, "75": 0.75, "10": 1.0}
# Windows isolate a sustained modal peak. The cowbell has two oscillators; select the lower carrier.
# No modal pitch estimate is assigned to noise/metal mixtures or the short, multi-mode rim shot.
PEAK_BANDS = {
    "BD": (25, 150), "SD": (90, 300),
    "LT": (45, 600), "MT": (45, 650), "HT": (45, 850),
    "LC": (45, 700), "MC": (45, 850), "HC": (45, 1200),
    "CL": (1000, 4200), "CB": (420, 650),
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_pcm(path):
    with wave.open(str(path), "rb") as wav:
        if (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) != (SR, 1, 2):
            raise ValueError(f"{path}: expected mono 44.1 kHz PCM16")
        return np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(float) / 32768


def parameters(stem):
    inst = stem[:2]
    voice, alt, control_ids = INSTRUMENTS[inst]
    digits = stem[2:]
    if len(digits) != 2 * len(control_ids):
        raise ValueError(f"Unrecognized panel setting in {stem}")
    values = [MARKS[digits[i:i + 2]] for i in range(0, len(digits), 2)]
    knobs = [[0, 0], [22, 0]]  # ACCENT and MASTER minimum; the reference was taken at MULTI OUT.
    knobs += [[level, int(index == voice)] for index, level in enumerate(LEVELS)]
    knobs += list(zip(control_ids, values))
    return dict(voice=voice, alternate=alt, knobs=knobs), values


def align(signal):
    peak = np.max(np.abs(signal))
    if not np.isfinite(peak) or peak < 1e-6:
        raise ValueError("Missing or non-finite one-shot")
    onset = int(np.flatnonzero(np.abs(signal) >= 0.01 * peak)[0])
    return signal[onset:], onset


def t90_ms(x):
    energy = np.cumsum(np.square(x))
    return 1000 * (np.searchsorted(energy, .9 * energy[-1]) + 1) / SR


def decay20_ms(x):
    """First run of four 2 ms RMS blocks at least 20 dB below the loudest block."""
    width = round(.002 * SR)
    energy = np.mean(np.square(x[:len(x) // width * width]).reshape(-1, width), axis=1)
    peak = int(np.argmax(energy))
    quiet = energy[peak:] <= energy[peak] * .01
    if len(quiet) < 4:
        return None
    crossings = np.flatnonzero(np.convolve(quiet, np.ones(4, dtype=int), "valid") == 4)
    return 1000 * crossings[0] * width / SR if len(crossings) else None


def spectral_profile(x):
    """Normalized third-octave energy of the first 350 ms. Center windows on the attack."""
    n_fft, hop = 4096, 1024
    x = x[:round(.35 * SR)]
    padded = np.pad(x, (n_fft // 2, n_fft // 2))
    frames = np.lib.stride_tricks.sliding_window_view(padded, n_fft)[::hop]
    power = np.square(np.abs(np.fft.rfft(frames * np.hanning(n_fft)))).sum(axis=0)
    hz = np.fft.rfftfreq(n_fft, 1 / SR)
    bounds = np.r_[40 * 2.0 ** (np.arange(26) / 3), 16000.]
    energy = np.array([power[(hz >= a) & (hz < b)].sum() for a, b in zip(bounds, bounds[1:])])
    return 10 * np.log10(np.maximum(energy / energy.sum(), 10 ** -5.5))


def modal_frequency(x, instrument):
    if instrument not in PEAK_BANDS:
        return None
    start, end = (.001, .026) if instrument == "CL" else (.015, .110)
    z = x[round(start * SR):round(end * SR)]
    if len(z) < 128:
        return None
    n_fft = 65536
    spectrum = np.log(np.maximum(1e-25, np.abs(np.fft.rfft(z * np.hanning(len(z)), n_fft))))
    lo, hi = PEAK_BANDS[instrument]
    lower, upper = int(np.ceil(lo * n_fft / SR)), int(np.floor(hi * n_fft / SR))
    peak = lower + np.argmax(spectrum[lower:upper + 1])
    left, middle, right = spectrum[peak - 1:peak + 2]
    curvature = 2 * (left + right - 2 * middle)
    offset = np.clip((left - right) / curvature, -.5, .5) if curvature != 0 else 0
    return (peak + offset) * SR / n_fft


def compare(x, y, inst):
    a, b = spectral_profile(x), spectral_profile(y)
    significant = (a >= a.max() - 35) | (b >= b.max() - 35)
    ref_time, model_time = t90_ms(x), t90_ms(y)
    ref_hz, model_hz = modal_frequency(x, inst), modal_frequency(y, inst)
    ref_decay, model_decay = decay20_ms(x), decay20_ms(y)
    gain_db = 10 * np.log10(np.square(y).sum() / np.square(x).sum())
    return dict(spectral_db=float(np.sqrt(np.mean(np.square(a[significant] - b[significant])))),
                model_minus_recording_db=gain_db,
                reference_t90_ms=ref_time, model_t90_ms=model_time,
                t90_error_percent=100 * (model_time / ref_time - 1),
                reference_decay20_ms=ref_decay, model_decay20_ms=model_decay,
                reference_peak_hz=ref_hz, model_peak_hz=model_hz,
                pitch_error_cents=1200 * np.log2(model_hz / ref_hz) if ref_hz and model_hz else None)


def summarize(rows):
    def median(key, absolute=False):
        vals = [r[key] for r in rows if r[key] is not None]
        if not vals:
            return None
        return float(np.median(np.abs(vals) if absolute else vals))
    return dict(recordings=len(rows), spectral_db=median("spectral_db"),
                abs_level_error_db=median("level_error_db", True),
                abs_t90_error_percent=median("t90_error_percent", True),
                abs_pitch_error_cents=median("pitch_error_cents", True))


def rounded(x):
    if isinstance(x, dict):
        return {k: rounded(v) for k, v in x.items()}
    if isinstance(x, list):
        return [rounded(v) for v in x]
    if isinstance(x, (float, np.floating)):
        return round(float(x), 5)
    return x


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", type=Path, default=ROOT / "engines/dm808-simd.wasm",
                        help="Release Wasm module or native diagnostic library (.so, .dylib, .dll)")
    parser.add_argument("--oversampling", choices=("reference", "1x"), default="reference",
                        help="Run the same board at the calibrated reference rate or at the host rate")
    parser.add_argument("--voices", nargs="+", choices=list(INSTRUMENTS), default=list(INSTRUMENTS))
    parser.add_argument("--jobs", type=int, default=1, help="Independent engine processes to run concurrently")
    parser.add_argument("--json", type=Path, help="Write all measurements and the engine/content digests")
    parser.add_argument("--audition", type=Path, help="Stereo WAV at midpoint settings: Fischer left, circuit right")
    parser.add_argument("--service", type=Path, help="Write independent service-note pitch and bass drum scope checks")
    opt = parser.parse_args()
    if opt.jobs < 1:
        parser.error("--jobs must be positive")
    engine = opt.engine.resolve()
    is_wasm = engine.suffix == ".wasm"
    if not is_wasm and engine.suffix.lower() not in (".so", ".dylib", ".dll"):
        parser.error("--engine requires a Wasm module or native shared library")
    scripts = ROOT / "scripts/compare808"
    renderer = ["node", str(scripts / "render-jacks.mjs")] if is_wasm else [sys.executable, str(scripts / "render-native.py")]
    cases, settings = [], {}
    for inst in INSTRUMENTS:
        files = sorted((SAMPLES / (inst.lower() + "8")).glob("*.WAV"))
        expected = 5 ** len(INSTRUMENTS[inst][2])
        if len(files) != expected:
            raise ValueError(f"Expected {expected} {inst} recordings, found {len(files)}")
        if inst not in opt.voices:
            continue
        for path in files:
            board, values = parameters(path.stem)
            with wave.open(str(path), "rb") as wav:
                frames = wav.getnframes()
            cases.append(dict(id=path.stem, sampleRate=SR, frames=frames, **board))
            settings[path.stem] = (path, values)
    rows, audition = [], []
    with tempfile.TemporaryDirectory() as temp:
        dest = Path(temp)
        # A concurrent build can replace the source binary. All workers and the reported
        # checksum must refer to the same bytes across a full run.
        image = dest / engine.name
        image.write_bytes(engine.read_bytes())
        engine_hash = digest(image)
        renders = cases + (service.cases(parameters, SR) if opt.service else [])
        for case in renders:
            case["oversampling"] = opt.oversampling
        def run_shard(number):
            manifest = dest / f"shard-{number}.json"
            manifest.write_text(json.dumps(renders[number::opt.jobs]))
            subprocess.run(renderer + [str(image), str(manifest), str(dest)], check=True)
        with ThreadPoolExecutor(max_workers=min(len(renders), opt.jobs)) as pool:
            list(pool.map(run_shard, range(min(len(renders), opt.jobs))))
        for case in cases:
            stem = case["id"]
            path, values = settings[stem]
            rendered_path = dest / (stem + ".f32")
            raw = np.fromfile(rendered_path, dtype="<f4").astype(float)
            if len(raw) != case["frames"]:
                raise ValueError(f"{stem}: incomplete render")
            ref, offset_a = align(read_pcm(path))
            mod, offset_b = align(raw)
            end = min(len(ref), len(mod))
            ref, mod = ref[:end], mod[:end]
            result = compare(ref, mod, stem[:2])
            rows.append(dict(file=path.relative_to(SAMPLES).as_posix(), sha256=digest(path),
                             model_pcm_sha256=digest(rendered_path),
                             controls=values, reference_onset=offset_a, model_onset=offset_b, **result))
            if opt.audition and all(v == .5 for v in values):
                # Match peaks for an A/B of timbre and envelope. Retain the full recording's tail.
                stereo = .80 * np.column_stack((ref / abs(ref).max(), mod / abs(mod).max()))
                audition.extend([stereo, np.zeros((int(.12 * SR), 2))])
        service_report = service.report(dest, rows, SR) if opt.service else None
    # A single recording-chain gain is unknown. Use one midpoint per selected instrument, so
    # the 25-setting instruments do not dominate this offset. The residual preserves level errors.
    correction_db = -float(np.median([r["model_minus_recording_db"] for r in rows
                                      if all(value == .5 for value in r["controls"])]))
    for row in rows:
        row["level_error_db"] = row["model_minus_recording_db"] + correction_db
    groups = {name: summarize([r for r in rows if Path(r["file"]).stem.startswith(name)])
              for name in dict.fromkeys(opt.voices)}
    provenance = {"engine": engine.name, "oversampling": opt.oversampling,
                  "wasm_sha256" if is_wasm else "native_sha256": engine_hash}
    report = rounded(dict(**provenance, sample_rate=SR,
                          calibration="Lemus unitCalibration, fitted in part to these Fischer recordings",
                          output="plugged individual mono jack; plain hit; 50 ms pre-roll",
                          level_correction_db=correction_db,
                          overall=summarize(rows), voices=groups, measurements=rows))
    if opt.json:
        opt.json.parent.mkdir(parents=True, exist_ok=True)
        opt.json.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    if opt.service:
        opt.service.parent.mkdir(parents=True, exist_ok=True)
        scope = rounded(dict(**provenance, **service_report))
        opt.service.write_text(json.dumps(scope, indent=2, allow_nan=False) + "\n")
    if opt.audition:
        opt.audition.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(opt.audition), "wb") as wav:
            wav.setparams((2, 2, SR, 0, "NONE", "not compressed"))
            wav.writeframes(np.rint(np.concatenate(audition) * 32767).astype("<i2").tobytes())
    print(json.dumps({k: report[k] for k in ("engine", "overall", "voices")}, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
