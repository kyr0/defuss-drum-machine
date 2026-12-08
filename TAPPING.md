# Composing kick patterns by tapping a table

`defuss-drum-machine/tapping` converts a monophonic mic signal into contact times, a musical pulse and editable kick events. It targets one person tapping in ordinary room noise. The acoustics of the desk, microphone position and input gain are learned locally. A short count-in or the DAW transport establishes what a quarter note and a bar mean for the take.

## What the spectra suggest

The supplied AKG C44-USB screenshots show substantial energy below 200 Hz in the louder frame, and a quieter frame with a different spectral shape. The displayed microphone meter changes from −64 to −29 dB across two snapshots. Those observations motivate a low-frequency detector. A snapshot provides neither an inter-tap interval nor the position of acoustic contact within an attack. The displayed whistle low-cut is 351 Hz. Branch the tap analyzer from microphone PCM before the whistle filter and YIN smoothing.

A table can ring after contact. A low-band volume maximum then timestamps the resonance. A quiet finger pad can produce that resonance with little treble, while a fingernail can produce a short, bright click. Use low-frequency changes as strong evidence when they match the calibrated surface. Let a short broadband envelope date the attack and let the learned spectrum decide how much weight to give the upper bands. The observation that the rest of the spectrum is quieter is useful, but a mandatory treble veto loses bright taps.

![Broadband acoustic onset, trailing low-frequency FFT energy, and two calibrated tap profiles](./demo/tap-analysis.png)

On the first held-out Churrumaki strike, the trailing low-band FFT peaked **28 ms** after the waveform mark. The detector reported the event at **36 ms** and dated it to the same 1 ms bin as the mark. The curve includes the trailing window's delay. The right panel shows measured training-band excess for an original and an intentionally bass-attenuated fixture. [Recreate the figure](./scripts/plot-tapping.py)

## Research behind the choices

| Method | Relevance to this input |
| --- | --- |
| Hanna & Robine, ICASSP 2009 | Their query-by-tapping system detects manual taps or claps into a microphone from positive changes in waveform kurtosis. This is the closest published onset baseline tested here. [Paper](https://dept-info.labri.fr/~mrobine/papers/robine-HR.ICASSP09.pdf) |
| Stefanakis, Mastorakis & Mouchtaris, ICMC/SMC 2014 | Their interactive impact detector learns object resonances from training sounds captured with one microphone. This directly motivates positive examples from the actual surface. [Paper](https://speech.di.uoa.gr/ICMC-SMC-2014/images/VOL_2/1178.pdf) |
| Stowell & Plumbley, ICMC 2007 | Adaptive spectral whitening addresses frequency-dependent levels in real-time onset detection. Here the reference comes from an explicitly recorded room and is updated conservatively during quiet frames. [Paper record](https://openresearch.surrey.ac.uk/esploro/outputs/conferencePresentation/Adaptive-whitening-for-improved-real-time-audio-onset-detection/99513962202346) |
| Böck & Widmer, DAFx 2013 | SuperFlux suppresses false novelty from vibrato with a frequency-direction maximum filter. Positive spectral change transfers to this task. Vibrato suppression has little role in an isolated table impact. [Paper](https://www.dafx.de/paper-archive/details/0oee-99Z88WL7pSo749gcA) |
| Dixon, Journal of New Music Research 36(1) | BeatRoot uses intervals between onsets to propose multiple beat rates and phases. Sparse composition input benefits from retaining those alternatives. [Paper](https://webspace.eecs.qmul.ac.uk/s.e.dixon/pub/2007/jnmr07.pdf) |
| Ellis, Journal of New Music Research 36(1), and Cemgil & Kappen, JAIR 2003 | These distinguish measured attacks, an underlying clock and the score. Their sequence-fitting formulations motivate fitting several events jointly and preserving raw timing after quantization. This implementation uses a bounded search and robust regression. [Ellis](https://doi.org/10.1080/09298210701653344) · [Cemgil & Kappen](https://doi.org/10.1613/jair.1121) |

## Calibrate the actual input

1. Select the mic and name the surface. Capture **2.4 s of normal room tone** with the desk and gain in playing position. Leave the fan or computer running as it will be during composition. Save each band's median log power and estimate its spread from the 90th percentile. A separate fast-envelope percentile captures the broadband floor. Muted input and significant clipping cause calibration to fail.
2. Play **eight isolated, cued taps** at soft, normal and firm levels. The program measures each spectrum, its excess above room tone and its relative level. It retains coherent examples and estimates band reliability, shape tolerance and the velocity range. A user who plays quiet or varied taps should include those taps here. The data measures effective tap-to-noise sensitivity across this entire acoustic path. Absolute microphone sensitivity in mV/Pa would require a calibrated acoustic source.
3. Optionally teach **eight unwanted impacts** such as keystrokes, one per cue. The classifier checks the margin between held-out positive and negative calibration exemplars before enabling rejection. If the two sound classes overlap too closely, the existing tap profile stays active. Spectrally similar impacts can still trigger it.
4. A single cue can also demonstrate one short **multi-finger roll**. When at least three examples and 65% of the submitted windows show several closely spaced contacts, the profile records their gap and total span. Select **One kick per trained roll** only when that is the intended gesture. The default counts separate contacts. Both modes retain the raw contact list.

The demo stores profile statistics and templates per microphone, reported settings, AudioContext rate and surface name. The calibration waveform is transient. A material change in surface, mic position, gain or capture processing calls for another calibration. Browser capture requests mono input and asks to disable AGC, noise suppression and echo cancellation. Effective settings come from `getSettings()` and appear in the calibration panel. [Media Capture and Streams](https://www.w3.org/TR/mediacapture-streams/)

## Detect and timestamp a contact

| Layer | Implementation |
| --- | --- |
| Input clock | The AudioWorklet timestamps mono PCM in AudioContext frames and transfers 512-frame packets to a dedicated analysis worker. Offline and live analysis use the same detector. The microphone is never routed audibly to the output. |
| Frequency analysis | Causal Hann FFT, nearest power of two to 42.667 ms. At 48 kHz that is 2,048 samples, a 23.44 Hz bin spacing, and a 192-sample hop (4 ms). DC removal precedes analysis. Fractional edge-bin weights integrate 28–65, 65–115, 115–200, 200–450, 450–1,200, 1,200–3,200 and 3,200–10,000 Hz, bounded by Nyquist. The three low bands overlap in effective resolution. |
| Candidate | For band log power `L`, calibrated floor `F` and spread `s`, compute excess `max(0,L−F−s)` and growth `max(0,L−max(F,L[t−2 hops]))`. Take the smaller of the two, apply the band's learned weight, then pool the two strongest bands. An isolated strong band can still propose a tap. |
| Identity | Collect the early spectral peak across the following half-window plus 8 ms. Compare a level-normalized, noise-subtracted seven-band vector with the personal templates. Enforce calibrated minimum SNR and, when trained, the margin above unwanted sounds. An interpretable low-to-high energy ratio is included with each event. |
| Time | Four time-domain energy slices per hop give approximately 1 ms resolution. Backtrack to the earliest supported rise above local and calibrated fast noise near the candidate. A 55 ms minimum contact spacing suppresses duplicate ringing. Each event stores the acoustic frame and the later decision frame. |
| Adaptation | Quiet frames slowly update working floors, capped at ±8 dB relative to calibration. Onsets and active tails freeze adaptation. Positive templates remain fixed for the take. |

The freestanding C FFT compiles with `-O3 -flto -ffp-contract=off`, occupies 3,013 bytes in this release, and requires no runtime dependency. Its trigonometric imports run only when initializing tables. FFT work stays outside the audio callback. At 24 kHz the end-to-end offline detector processed the 154 seconds of benchmark input over 100× faster than real time on the test Xeon. Hardware capture latency, worklet packet delivery and UI scheduling are additional to the reported detector latency.

## Recover the intended pulse and kick rhythm

**Count-in** is the default when composing a new song. Four deliberately equal quarter-note taps establish the period and phase. A fit with irregular intervals is declined. The beat after tap four is bar one, including when that beat contains a rest. After the take, search a bounded neighborhood of the count-in (±4% in period and ±48 ms in phase), score the count-in and subdivision agreement jointly, and refit close inliers. Counts, pickups and kick hits remain distinct in the data.

**Existing transport** supplies both BPM and the audio-clock time of a known downbeat. Use `anchoredClock()` in the same timebase as the taps. For a live capture, convert the transport downbeat to take-relative seconds by subtracting `take.startFrame / take.sampleRate`. A fixed input-device delay can be subtracted separately when aligning to an external metronome. Self-tapped count-ins and kicks share the same input delay. Their relative timing cancels a constant offset.

**Free capture** proposes tempo and phase from pairwise inter-onset intervals and scores quarter, eighth and sixteenth positions over the last 32 contacts. It retains half-/double-time candidates within 40–240 BPM. An extended pause restarts this local estimate. The score and margin describe relative fit. Neither is a calibrated probability of intent. Equally spaced 500 ms contacts can mean 120 BPM quarters, 60 BPM eighths or 240 BPM half notes. Even exact timing does not identify which beat starts a bar. Free mode lets the musician choose a tempo and a played downbeat. The tempo model covers approximately steady phrases. It does not construct an expressive tempo map.

**Quantize** only played hits against a confirmed clock. Default to straight sixteenths, snap when `|error| ≤ min(38 ms, 0.38 × shortest grid spacing)`, retain signed residual and original timestamp, and leave an uncertain hit at its performed time. Two hits that collide in one cell keep both raw times. The API supports quarters, eighths, sixteenths, triplet grids, adjustable strength and explicit swing. The demo's 16-step row imports snapped hits from one selected 4/4 bar. JSON and `kickEvents()` retain the fuller timing. A live kick heard before the tempo was known can be aligned in the clip or scheduled in a subsequent loop.

## Validation

The comparison used a one-to-one assignment within ±25 ms. Each composite consists of four metrical count-in taps and three syncopated bars. We varied strike exemplar, level, timing jitter, BPM, and the low-frequency response against recorded office fan noise. Each recording's calibration uses separate strikes from those scheduled in the take. The 16 main takes contain 400 expected contacts, including 336 kick steps. They are **constructed performances with real acoustic samples**. The ground truth for their tempo comes from the scheduler.

| Detector | Hits / 400 | Extra | Missed | F1 | Median / p95 absolute timing error on matched contacts |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low-band peaks with upper-band contrast | 259 | 99 | 141 | 0.6834 | 8.49 / 17.10 ms |
| Positive change in kurtosis | 387 | 16 | 13 | 0.9639 | 4.92 / 8.10 ms |
| Multiband attack, room calibration only | 397 | 5 | 3 | 0.9900 | 0.41 / 9.09 ms |
| Multiband attack and personal tap calibration | 397 | 3 | 3 | 0.9925 | 0.41 / 8.89 ms |

The low-band baseline combines integrated power through 200 Hz, the median level of three low slices, a soft high-band penalty, peak picking and a minimum rise. It is an executable interpretation of the proposed strategy. The kurtosis comparator implements positive changes on 512-sample frames at 8 kHz, with 64-sample hops, the published derivative threshold of 4.5, and a 64 ms exclusion interval. Neither baseline uses a learned positive template. The calibrated path's p95 acoustic timestamp-to-decision interval was **46 ms**. This measures when software has enough samples to classify, independently from its backdated timestamp.

- **Kick grid.** Count-in mode recovered **334/336** exact sixteenth-note positions. Median absolute BPM error was **0.0355** and the maximum was **0.357** across the 16 takes (74, 103, 127 and 162 BPM). Against the same kick patterns with the count-in removed, free mode ranked the intended tempo first within 1% on **11/16**. It offered it among its candidates on **16/16** and marked all 16 syncopated takes ambiguous. Four additional takes used a different pattern starting with a rest at 88 and 138 BPM. All 48 kick steps were recovered. These four used the same recorded timbres.
- **Natural single contacts.** An untouched suffix of Churrumaki's desk recording contained four annotated contacts after three examples for calibration. All four methods got 4/4 with zero extras. On a second performer's untouched suffix (shadownote0828), the personalized detector got **9/10 with two extras**. Kurtosis got **10/10 with zero extras**. The low-band detector got 10/10 with 13 extras. Personalization can narrow acceptance too much when calibration misses a playing style.
- **Natural finger rolls.** K_AOS's recording contains clustered impacts. After three labelled example bursts, five later burst windows contained 14 accepted contacts. The optional trained grouping produced **one kick in each of the five windows** and kept all 14 contacts. The evaluation uses manually identified gesture windows. Individual finger contact and the player's intended meter were not independently instrumented.
- **Background only.** Each calibrated profile produced **zero false taps** on the same 37 s of held-out office fan audio, and zero on a 10 s room-plus-50 Hz hum ramp. On an 8.61 s typing segment, the four profiles produced 0, 9, 32 and 40 false taps. Optional keystroke training on a separate segment changed these to 0, 7, 10 and 40. The final profile detected overlap and declined to enable the negative classifier. Active typing remains a hard confound on some desks.
- **Browser integration.** Chromium 158 used its actual `getUserMedia` path with an injected audio device, calibrated through the UI, captured a 120 BPM sequence, applied all six kick cells, and restored the saved profile. The file-input path produced the same six cells. This checks software routing and clocks. The supplied AKG microphone and desk have not been acoustically tested.

The results include only a few people and surfaces. A decisive local check is an independent take from the actual desk after calibration, plus a minute of room tone and representative keyboard or mouse use. Label the intended contacts and compare onset precision/recall, signed timing error, half/double-tempo errors, exact kick cells and false triggers per background minute. Keep that take out of calibration.

## Use the API

The following function takes mono Float32 PCM arrays at one known rate. The four count-in taps are part of the performance recording. `clipStart` is the established first downbeat, so an absent first kick leaves a rest. To retain pickups in an exported sequence, pass an earlier clip start.

```js
import {
  measureRoom, learnTaps, detectTaps, refineCountIn, quantizeKicks, kickEvents,
} from 'defuss-drum-machine/tapping';

export async function transcribeKickTake(roomPCM, isolatedTapClips, performancePCM, sampleRate) {
  const room = await measureRoom(roomPCM, sampleRate);
  const profile = await learnTaps(room, isolatedTapClips);
  const raw = await detectTaps(performancePCM, profile);
  const lead = raw.slice(0, 4).map(t => t.time);
  const clock = refineCountIn(lead, raw.slice(4));
  if (!clock) return { raw, clock, profile };
  const kicks = quantizeKicks(raw.slice(4), clock, { division: 4 });
  return { raw, clock, profile, kicks, midi: kickEvents(kicks, sampleRate, clock.downbeat) };
}
```

For streaming PCM, open `TapDetector.open(profile)`, pass arbitrary contiguous blocks to `push()`, and call `finish()` to flush the last attack. For the browser microphone, `TapMicrophone.open({context, deviceId, onTap, onProgress})` owns its media tracks. `measureRoom()`, `learnTaps()`, optional `learnDistractors()`, `record()`, and `finish()` implement the interactive sequence. By default `learnTaps(count, seconds)` captures `count` back-to-back windows of `seconds` from the call on, so the caller cues the player once per window. With `{wait: true}` it waits for the player instead: each onset that the room calibration detects (the detector without tap templates, at 13 dB above the room) opens one window 0.1 s before it, onsets inside a window belong to it, and the call resolves after the `count`-th window. `learnDistractors()` takes the same option. `setProfile()` reuses an existing profile at the same sample rate. `close()` releases the input. The caller owns the AudioContext. `groupTaps(taps, profile.roll)` and `TapGestureGrouper` opt into learned rolls when that profile field exists.

## Reproduce

```sh
node scripts/serve.mjs
bun install --frozen-lockfile
bun run build
bun run test
bun run bench:tapping
python3 tests/tapping/browser.py
```

The browser test requires Python Playwright and Chromium. Set `CHROME_PATH` to an installed executable if necessary. To rebuild the tap Wasm alone, set `WASI_SDK_PATH` to WASI SDK 34 and run `python3 scripts/build-tap.py`. The ZIP includes the prebuilt binary, the browser example, [fixture provenance](./tests/tapping/RECORDINGS.md) and [machine-readable benchmark results](./tests/tapping/results.json).
