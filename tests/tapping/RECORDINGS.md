# Recorded fixtures

All files are mono PCM16 at 24,000 Hz, decoded from the authors’ publicly available high-quality Freesound MP3 previews. Each source page identifies the recording and its CC0 dedication. Source publication uses different microphone setups. Timings in `marks.json` refer to the distributed decodes.

| File | Author and source | Audio used |
| --- | --- | --- |
| `563819.wav` | Churrumaki, [dedos tocando mesa](https://freesound.org/people/Churrumaki/sounds/563819/) | Whole preview. Seven distinct table contacts |
| `180623.wav` | pjboyd, [RhythmicPB](https://freesound.org/people/pjboyd/sounds/180623/) | Whole preview. The composite tests cut the first seven principal strikes. The recording also contains lighter precursors |
| `709869.wav` | Félix Blume, [Office interior with fan](https://freesound.org/people/felix.blume/sounds/709869/) | Seconds 4–44 of the preview |
| `215744.wav` | supersnd, [typing on a laptop keyboard](https://freesound.org/people/supersnd/sounds/215744/) | Whole preview |
| `440172.wav` | shadownote0828, [hands hitting table](https://freesound.org/people/shadownote0828/sounds/440172/) | First 16 seconds, from the fingertip portion the author describes |
| `678902.wav` | K_AOS, [fingers tapping](https://freesound.org/people/K_AOS/sounds/678902/) | Whole preview. The author describes simultaneous finger taps on a wooden table |

Reference times were marked on the waveform before running the detector on each performance. For isolated contacts, the annotation used a short search around the visually identified attack and a one-millisecond broadband envelope crossing. These are acoustic reference times with manual uncertainty. There was no synchronized contact sensor. For `678902`, the annotation uses time intervals around visually separable **bursts** containing several finger contacts. The initial recorder transition is outside the evaluation. The eight group windows define a separate gesture-count test. No intended BPM or meter was assigned to these free human recordings.

For composites, the first three strike exemplars of each tap recording are available to calibration, at varied gains. The next four exemplars supply the takes. The bright variant applies an 880 Hz, first-order high-pass to the strike before re-leveling it. Only one version of the recording and one spectral transformation are involved for each performer. The four combinations do not represent four independently measured surfaces.

The example, composites, labels, splits and comparison detectors can be reproduced locally. See `fixtures.mjs`, `baseline.mjs`, `evaluate.mjs` and `scripts/build-tap-example.mjs`. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
