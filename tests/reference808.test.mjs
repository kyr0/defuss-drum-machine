import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const samples = new URL("../samples/dm808/", import.meta.url);
const evidence = new URL("../evidence/dm808/", import.meta.url);
const engineDir = process.env.DM808_ENGINE_DIR || fileURLToPath(new URL("../engines/", import.meta.url));
const readJSON = (path) => JSON.parse(readFileSync(path, "utf8"));
const marks = ["00", "25", "50", "75", "10"];
const instruments = { BD: 2, SD: 2, LT: 1, MT: 1, HT: 1, LC: 1, MC: 1, HC: 1,
                      RS: 0, CL: 0, CP: 0, MA: 0, CB: 0, CY: 2, OH: 1, CH: 0 };
const report = readJSON(new URL("fischer.json", evidence));

function wave(data) {
  assert.equal(data.toString("ascii", 0, 4), "RIFF");
  assert.equal(data.toString("ascii", 8, 12), "WAVE");
  let format, dataSize;
  for (let cursor = 12; cursor + 8 <= data.length;) {
    const type = data.toString("ascii", cursor, cursor + 4);
    const size = data.readUInt32LE(cursor + 4);
    const offset = cursor + 8;
    assert.ok(offset + size <= data.length, "truncated WAV chunk");
    if (type === "fmt ") {
      format = [data.readUInt16LE(offset), data.readUInt16LE(offset + 2),
                data.readUInt32LE(offset + 4), data.readUInt16LE(offset + 14)];
    }
    if (type === "data") dataSize = size;
    cursor = offset + size + size % 2;
  }
  assert.ok(format && dataSize > 0);
  return { format, frames: dataSize / (format[1] * format[3] / 8) };
}

function checkMedians(rows, actual) {
  assert.equal(actual.recordings, rows.length);
  const keys = { spectral_db: "spectral_db", abs_level_error_db: "level_error_db",
                 abs_pitch_error_cents: "pitch_error_cents", abs_t90_error_percent: "t90_error_percent" };
  for (const [summary, metric] of Object.entries(keys)) {
    const values = rows.map(r => r[metric]).filter(v => v !== null).map(Math.abs).sort((a, b) => a - b);
    if (!values.length) {
      assert.equal(actual[summary], null);
      continue;
    }
    const mid = Math.floor(values.length / 2);
    const median = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
    assert.ok(Math.abs(actual[summary] - median) < .00002, summary);
  }
}

test("Fischer provenance, complete knob grid and per-recording measurements", () => {
  assert.match(readFileSync(new URL("LICENSE", samples), "utf8"), /CC0 1\.0 Universal/);
  assert.match(readFileSync(new URL("README.md", samples), "utf8"), /103852/);
  assert.equal(report.sample_rate, 44100);
  assert.equal(report.oversampling, "reference");
  assert.match(report.wasm_sha256, /^[0-9a-f]{64}$/);
  const rows = new Map(report.measurements.map(row => [row.file, row]));
  assert.equal(rows.size, 116);
  assert.equal(report.measurements.length, 116);
  let auditionFrames = 0;
  for (const [voice, controls] of Object.entries(instruments)) {
    const dir = voice.toLowerCase() + "8";
    const files = readdirSync(new URL(dir + "/", samples)).filter(f => f.endsWith(".WAV"));
    let codes = [""];
    for (let i = 0; i < controls; i++) codes = codes.flatMap(prefix => marks.map(mark => prefix + mark));
    assert.deepEqual(files.sort(), codes.map(code => voice + code + ".WAV").sort());
    const metadata = readJSON(new URL("_soundmeta/" + dir + ".json", samples));
    assert.equal(metadata.license, "cc0");
    assert.match(metadata.copyright, /Michael Fischer/);
    assert.deepEqual(metadata.sounds.map(s => s.filename).sort(), files.map(f => dir + "/" + f));
    const group = [];
    for (const file of files) {
      const path = dir + "/" + file;
      const audio = readFileSync(new URL(path, samples));
      const { format, frames } = wave(audio);
      assert.deepEqual(format, [1, 1, 44100, 16]);
      const row = rows.get(path);
      assert.equal(row.sha256, createHash("sha256").update(audio).digest("hex"));
      assert.match(row.model_pcm_sha256, /^[0-9a-f]{64}$/);
      assert.deepEqual(row.controls, (file.slice(2, -4).match(/../g) ?? [])
        .map(mark => [0, .25, .5, .75, 1][marks.indexOf(mark)]));
      assert.ok(row.reference_onset >= 0 && row.model_onset >= 0);
      assert.ok(row.spectral_db >= 0 && Number.isFinite(row.spectral_db));
      assert.ok(row.reference_t90_ms > 0 && row.model_t90_ms > 0);
      assert.ok(Math.abs(row.level_error_db - row.model_minus_recording_db - report.level_correction_db) < .00002);
      if (row.reference_peak_hz === null) {
        assert.equal(row.pitch_error_cents, null);
      } else {
        assert.ok(row.reference_peak_hz > 0 && row.model_peak_hz > 0);
        assert.ok(Math.abs(row.pitch_error_cents - 1200 * Math.log2(row.model_peak_hz / row.reference_peak_hz)) < .001);
      }
      if (row.controls.every(v => v === .5)) auditionFrames += frames - Math.max(row.reference_onset, row.model_onset) + 5292;
      group.push(row);
    }
    checkMedians(group, report.voices[voice]);
  }
  checkMedians(report.measurements, report.overall);
  const audition = wave(readFileSync(new URL("fischer-ab.wav", evidence)));
  assert.deepEqual(audition.format, [1, 2, 44100, 16]);
  assert.equal(audition.frames, auditionFrames);
});

test("shipped scalar and SIMD modules produce identical Fischer PCM at both board rates", () => {
  const moduleHash = name => createHash("sha256").update(readFileSync(join(engineDir, name))).digest("hex");
  for (const mode of ["reference", "1x"]) {
    const suffix = mode === "1x" ? "-1x" : "";
    const simd = readJSON(new URL("fischer" + suffix + ".json", evidence));
    const scalar = readJSON(new URL("fischer-scalar" + suffix + ".json", evidence));
    const native = readJSON(new URL("fischer-native" + suffix + "-linux.json", evidence));
    assert.equal(simd.wasm_sha256, moduleHash("dm808-simd.wasm"));
    assert.equal(scalar.wasm_sha256, moduleHash("dm808-scalar.wasm"));
    assert.deepEqual(scalar.measurements, simd.measurements);
    for (const candidate of [simd, scalar, native]) {
      assert.equal(candidate.oversampling, mode);
      assert.equal(candidate.measurements.length, report.measurements.length);
      for (const [i, row] of candidate.measurements.entries()) {
        const original = report.measurements[i];
        assert.equal(row.file, original.file);
        assert.equal(row.sha256, original.sha256);
        assert.deepEqual(row.controls, original.controls);
      }
      checkMedians(candidate.measurements, candidate.overall);
    }
  }
});

test("service spot checks use the same release and compare corresponding modes", () => {
  for (const suffix of ["", "-1x"]) {
    const scope = readJSON(new URL("service" + suffix + ".json", evidence));
    const run = readJSON(new URL("fischer" + suffix + ".json", evidence));
    assert.equal(scope.wasm_sha256, run.wasm_sha256);
    assert.equal(scope.oversampling, run.oversampling);
    assert.equal(scope.frequency.length, 22);
    for (const check of scope.frequency) {
      const fischer = run.measurements.find(r => r.file === check.file);
      assert.equal(check.model_hz, fischer.model_peak_hz);
      assert.equal(check.measured_unit_hz, fischer.reference_peak_hz);
      assert.ok(check.printed_hz > 0);
    }
    const { accent_min, accent_max } = scope.bd_amplitude_vpp;
    assert.ok(accent_min.model > 0 && accent_max.model > accent_min.model);
    const { short, mid, long } = scope.bd_decay_ms;
    assert.ok(short.model > 0 && short.model < mid.model && mid.model < long.model);
  }
});
