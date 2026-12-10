# DM-808 audio measurements

The release SIMD WebAssembly circuit was compared with all 116 one-shots that Michael Fischer recorded from the 808 with serial number 103852. Across those recordings, median spectral distance was **1.11 dB**, median absolute relative-level error **0.93 dB** and median absolute energy-duration error **3.72%**. The 82 recordings with a measured tonal mode had a median absolute error of **9.77 cents**. Lemus used this unit to set circuit component values, trimmers and some knob curves. These numbers measure agreement with that calibration target. Accuracy on another physical unit is unmeasured here. [Recording notes](../../samples/dm808/README.md) · [Lemus calibration](https://github.com/lemus-dev/lemus/blob/295a68f5f30896d67d532f4cdf606d0aaae00189/machines/tr808/docs/model.md#calibration)

The stereo audition has Fischer's selected take on the left and the rendered individual output on the right. Each channel is separately peak-matched to 80% of full scale. Use the level column below to judge the original level differences. [Play or download the 15.91 s WAV](fischer-ab.wav)

| Instrument | Takes | Spectrum (dB) | Level (dB) | T90 (%) | Pitch (cents) | Audition start (s) |
|---|---:|---:|---:|---:|---:|---:|
| Bass drum | 25 | 0.66 | 1.52 | 9.9 | 14.2 | 0.00 |
| Snare drum | 25 | 1.37 | 1.14 | 4.6 | 9.8 | 1.62 |
| Low tom | 5 | 0.51 | 0.65 | 1.2 | 5.0 | 2.24 |
| Mid tom | 5 | 1.30 | 0.40 | 2.5 | 8.1 | 3.36 |
| High tom | 5 | 0.91 | 0.90 | 3.9 | 2.3 | 4.48 |
| Low conga | 5 | 0.20 | 0.37 | 0.9 | 1.6 | 5.60 |
| Mid conga | 5 | 0.25 | 1.09 | 2.1 | 1.2 | 6.22 |
| High conga | 5 | 0.34 | 1.17 | 1.8 | 3.0 | 6.84 |
| Rim shot | 1 | 1.64 | 0.08 | 0.4 | n/a | 7.45 |
| Claves | 1 | 1.12 | 0.32 | 5.3 | 0.5 | 7.82 |
| Handclap | 1 | 2.05 | 9.09 | 11.5 | n/a | 8.19 |
| Maracas | 1 | 2.44 | 1.93 | 0.9 | n/a | 10.31 |
| Cowbell | 1 | 1.29 | 0.40 | 21.4 | 0.2 | 10.68 |
| Cymbal | 25 | 1.14 | 0.20 | 6.9 | n/a | 12.30 |
| Open hi-hat | 5 | 1.08 | 2.02 | 4.2 | n/a | 14.92 |
| Closed hi-hat | 1 | 1.38 | 1.47 | 9.7 | n/a | 15.54 |

### Audible and measured differences

- At maximum tone and decay the cymbal reached 90% of its energy at 330 ms. Fischer's take reached it at 207 ms (**+59.8%**). At center tone and decay the kick reached T90 at 165 ms versus 250 ms (**−34.0%**) and its measured mode was 52.28 versus 53.33 Hz (**−34.5 cents**). High tom at maximum tuning had the largest spectral distance, **3.42 dB**. [Per-setting results](fischer.json)
- The handclap was **9.09 dB louder** after matching one recording-chain gain across instruments. Lemus selected a clap trim setting of 0.37 from three other units. Its measured setting for Fischer's unit was 0.26. The CC0 files contain one selected hit per setting, which limits comparisons between random noise realizations and leaves hit-to-hit variance unknown. [Lemus model and trim measurements](https://github.com/lemus-dev/lemus/blob/295a68f5f30896d67d532f4cdf606d0aaae00189/machines/tr808/docs/model.md#calibration) · [Fischer recording procedure](../../samples/dm808/README.md)

### Board rate

Each engine was tested at a 44.1 kHz sample rate. The reference setting runs the voice board at 88.2 kHz. The 1× setting runs it at 44.1 kHz. The metal group retains its internal oversampling. Medians use all 116 takes, except the pitch column which uses 82. The native runs exercised the C ABI with the same controls.

| Engine and board rate | Spectrum (dB) | Level (dB) | T90 (%) | Pitch (cents) |
|---|---:|---:|---:|---:|
| Wasm, reference ([SIMD](fischer.json) / [scalar](fischer-scalar.json)) | 1.105 | 0.925 | 3.723 | 9.770 |
| Wasm, 1× ([SIMD](fischer-1x.json) / [scalar](fischer-scalar-1x.json)) | 1.115 | 1.146 | 4.376 | 9.727 |
| [Linux native, reference](fischer-native-linux.json) | 1.104 | 0.925 | 3.684 | 9.767 |
| [Linux native, 1×](fischer-native-1x-linux.json) | 1.115 | 1.137 | 4.158 | 9.744 |

Scalar and SIMD Wasm produced byte-identical single-channel float32 output for **all 6,317,433 frames at each board rate**. Each row's `model_pcm_sha256` hashes the complete rendered output before alignment or level matching. The package test checks these hashes in both modes and verifies each report against the shipped module's SHA-256. [Test](../../tests/reference808.test.mjs)

### Service-note checks

The 1981 service notes give typical scope values at the individual output, with full voice level. On the bass drum with tone and decay centered, moving the accent pot from minimum to maximum yielded **3.89 and 12.24 Vpp**, beside the printed **3.5 and 10 Vpp**. The model's short, center and long decay to one tenth of the first swing measured **47.8, 337 and 1309 ms**, beside **50, 300 and 800 ms**. This release uses the 585 kilohm bass-drum decay pot fitted to Fischer's unit. The schematic gives 500 kilohms. The 22 frequency checks include the low snare mode at 173.0 Hz on the model, 172.0 Hz in the recording and 238 Hz in the early table. The late circuit uses revised snare components. [Reference scope measurements](service.json) · [1× scope measurements](service-1x.json) · [1981 service notes, printed p. 14](https://www.florian-anwander.de/roland_tr808/roland_TR-808_service-manual.pdf#page=14) · [Lemus component and revision notes](https://github.com/lemus-dev/lemus/blob/295a68f5f30896d67d532f4cdf606d0aaae00189/machines/tr808/docs/model.md#calibration)

For the scope test the harness programs an accent hit at both pot endpoints and converts jack samples at 10 V per full scale. First-swing amplitude is peak to peak over the first 1.25 nominal cycles. Decay is the center of the first one-cycle window in four consecutive 1 ms readings at or below 10% of that first swing. The service estimate and energy T90 measure different features of the envelope. [Scope protocol](../../scripts/compare808/service.py)

### Recording and measurement protocol

All 134 files were verified byte-for-byte against the supplied archive `sounds-tr808-fischer-main.zip` (SHA-256 `b1a868c406f18e1f4ed760e8e40a00dd5c26b99c6ba81359601ce3688b0ae11f`). Each WAV is mono 16-bit PCM at 44.1 kHz. Fischer used the individual outputs with the measured voice level at maximum, all other levels and master at minimum. Fischer sampled five positions for each tone, tuning, decay or snappy control. Each two-control instrument covers the complete 5 × 5 grid. The harness selects the corresponding jack and switches, initializes a fresh machine, settles it for 50 ms, then triggers the circuit once without accent. The auditions and metrics use the aligned overlap of the two recordings, beginning at each signal's first crossing of 1% of its own peak. Every reference file and the tested binary have a SHA-256 digest in the results. [Source recordings and CC0](../../samples/dm808/) · [Wasm renderer](../../scripts/compare808/render-jacks.mjs)

| Metric | Measurement |
|---|---|
| Spectrum | RMS difference between gain-normalized band energies from 40 Hz to 16 kHz, in nominal ⅓-octave bands with the final band truncated at 16 kHz. Uses the first 350 ms, 4096-sample Hann windows and a 1024-sample hop. Includes the union of bands within 35 dB of either spectrum's strongest band. The numerical floor is −55 dB of total band energy. |
| Level | Difference in integrated signal energy in dB. One gain correction, **+11.885 dB** in the reference Wasm run, matches the median recording-to-model level ratio across the 16 midpoint takes. The same correction applies to every take. This assumes a common capture gain. Absolute recorder sensitivity is unknown. |
| T90 | Elapsed time until accumulated squared samples reach 90% of the aligned hit energy. Each row gives both times and the signed percentage difference. Aggregates use absolute differences. |
| Pitch | Dominant local spectral maximum in a voice-specific modal range using a Hann window from 15 to 110 ms. Claves use 1 to 26 ms. The estimator interpolates a log-spectrum peak. The cowbell measurement follows its lower carrier. Noise-dominated and multimodal hits without a selected mode have no pitch score. |

The JSON also includes time from maximum RMS until four consecutive 2 ms windows fall 20 dB below it. Spectra and durations exclude pre-onset samples. Repeated isolated shots characterize individual voices and give no measure of sequencer timing, simultaneous load, crosstalk or hi-hat choking. [Analysis script](../../scripts/compare-808.py)

### Reproduce

Requires Python with NumPy and Node.js. The Wasm driver imports the project's built `dist/wasm.js`. Run `npm run build` first in a source checkout. These commands render the actual audio, write both reports and recreate the audition.

```sh
python3 scripts/compare-808.py --jobs 4 --json evidence/dm808/fischer.json \
  --service evidence/dm808/service.json --audition evidence/dm808/fischer-ab.wav
python3 scripts/compare-808.py --jobs 4 --oversampling 1x --json evidence/dm808/fischer-1x.json \
  --service evidence/dm808/service-1x.json
node --test tests/reference808.test.mjs
```

To repeat the two scalar runs, pass `--engine engines/dm808-scalar.wasm` and write the corresponding `fischer-scalar*.json` files. For the two native runs, build with `python3 scripts/build-808.py native` and pass `--engine build/native/dm808.so` on Linux or the corresponding platform library. For selected instruments, use `--voices BD CY`. The gain correction is then estimated from the selected midpoint takes. Each run snapshots the binary before launching any workers. The committed measurements used Python 3.12.16, NumPy 2.3.5 and Node.js 24.22.3. [Native renderer](../../scripts/compare808/render-native.py)
