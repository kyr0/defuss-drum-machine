# Episodes

<!-- Newest last. The gate appends FAIL|DONE|FINDING; past 100 entries it trims only its own oldest DONE|FAIL|learned
FINDING (git keeps them). Leads (LESSON, FINDING learn=none) stay until wrap settles them; doctor fails above 30.
Agents append `<UTC ISO> s=<session> LESSON <VAE-DIALECT>` only for a falsified HYPOTHESIS, a dead end, or a root cause.
Session start injects the 3 newest open entries: LESSON, FINDING learn=none, FAIL without a later DONE.
Wrap: EVERY lead becomes a test | .vae/VERIFY.py rule | one MEMORY line with BC, then delete; OR delete BC evidence. -->

2026-12-05T21:31:44Z s=c681ae8c FINDING Makefile:lint learn=none: fixed with a loop that exits 1; probe with a planted broken .mjs and .py gave exit 2; no general rule expresses 'find -exec masks failures'
2026-12-05T21:31:44Z s=c681ae8c FINDING Makefile:e2e learn=none: fixed: output to a file, the browser test's status is propagated; pipe-masking has no cheap mechanical check
2026-12-05T22:22:34Z s=c681ae8c FINDING ARCH.md:8 L04 learn=none: rewritten as audio seconds per wall-clock second with the run date; a unit-direction error in prose has no mechanical check
2026-12-05T22:22:34Z s=c681ae8c FINDING ARCH.md:7 B01 learn=none: now names the port changes; overclaim needs reading, not a rule
2026-12-05T22:22:34Z s=c681ae8c FINDING ARCH.md:27 B01 learn=none: narrowed to rhythm.ts and named the worklet-to-worker path (microphone.ts:94,112)
2026-12-05T22:22:34Z s=c681ae8c FINDING ARCH.md:10 L01, ARCH.md:31 B01 learn=none: bounded to 'at most that share'; the cost line now states only the documented circuit-rate setting
2026-12-05T22:22:34Z s=c681ae8c FINDING ARCH.md:14 T07/A09 learn=none: added the stating sentence; the Mermaid block passes the static check but was not rendered, since mermaid-cli would need a download this session may not make
2026-12-05T22:22:34Z s=c681ae8c FINDING docs/app.js needle comment B01 learn=none: comment now states only what the probe showed
2026-12-05T22:22:34Z s=c681ae8c FINDING Makefile:lint learn=none: docs included (vendor and lib excluded); no rule kind expresses 'every code folder is linted'
2026-12-05T22:22:34Z s=c681ae8c FINDING tests/browser.py, tests/tapping/browser.py, tests/docs/browser.py CHROME_PATH learn=none: `or None` in all three; empty-means-unset matches how the ROM-dir readers already behave
2026-12-05T23:13:11Z s=c681ae8c FINDING tests/docs/browser.py:pad audition learn=none: test-authoring error, not a code defect
2026-12-05T23:13:11Z s=c681ae8c FINDING docs/app.js:pump comment; ARCH.md:Why this design learn=none: claim narrowed to evidence
2026-12-05T23:13:11Z s=c681ae8c FINDING docs/app.js:mixRecordings comment learn=none: comment-only change
2026-12-05T23:20:32Z s=c681ae8c FINDING docs/patterns.js:K3 comment learn=none: comment fix
2026-12-06T12:19:08Z s=c681ae8c FINDING docs/app.js:placeTap learn=test: additive recording is asserted (the step set before stays)
2026-12-06T12:19:08Z s=c681ae8c FINDING docs/app.js:Space listener|pause() learn=test: tests/docs/browser.py checks Pause label, delay readout, Space with a focused step key and select, and resume on the next step
2026-12-06T12:19:08Z s=c681ae8c FINDING engines/*.wasm learn=memory: CLI_GIST VERIFIED[wasm@macOS]; VERIFICATION.md documents the rebuild result
2026-12-06T12:19:08Z s=c681ae8c FINDING vendor/lemus/ learn=memory: CLI_GIST VERIFIED[vendor]; needs the network, so it is a make target, not a gate rule
2026-12-06T12:19:08Z s=c681ae8c FINDING .vae/checks/neutral_names.py learn=verifier: names.neutral rule in .vae/VERIFY.py
2026-12-06T12:19:08Z s=c681ae8c FINDING .vae/VERIFY.py:CONFIG.package learn=verifier: CONFIG['package'] with a WHY comment
2026-12-06T12:19:08Z s=c681ae8c FINDING src/wasm.ts|scripts/build.py|.env.example learn=none: requested rename at 0.2.0; no compatibility alias kept (YAGNI)
2026-12-06T12:19:08Z s=c681ae8c FINDING tests/docs/browser.py:at() learn=none: test-authoring error
2026-12-06T12:19:08Z s=c681ae8c FINDING scripts/vendor.py:docstring learn=none: comment-only change
2026-12-06T12:19:08Z s=c681ae8c FINDING scripts/toolchain.py:docstring|scripts/vendor.py:docstring learn=none: comment-only change
2026-12-06T12:56:12Z s=c681ae8c DONE fp=06f657b070d1 cov=76.0% paths=AGENTS.md,ARCH.md,Makefile,README.md(+34)
2026-12-06T12:56:12Z s=c681ae8c FINDING docs/site.css:.dm-transport learn=test: tests/docs/browser.py DECK asserts no deck or page overflow and no cut LCD field at 1360, 1100, 800 and 390 px; with the old CSS injected the same check reports
2026-12-06T12:56:12Z s=c681ae8c FINDING docs/site.css:.dm-deck grid-template-columns learn=test: PATSEL asserts the chooser is under the buttons, right of the LCD, above Instrument select and inside the deck; DECK covers the widths
2026-12-06T12:56:12Z s=c681ae8c FINDING docs/site.css:.dm-keys learn=none: visual fix, observed in screenshots
2026-12-06T12:56:12Z s=c681ae8c FINDING docs/app.js:onMidi|DRUM_NOTES learn=test: tests/docs/browser.py MIDI block; the dialog, both permission lines and both choices are exercised
2026-12-06T12:56:12Z s=c681ae8c FINDING docs/app.js:askMic learn=none: design choice that also spares users a second device open
2026-12-06T13:14:46Z s=c681ae8c FAIL tests.e2e.1
2026-12-06T13:20:28Z s=c681ae8c DONE fp=5661268fc939 cov=76.0% paths=AGENTS.md,ARCH.md,Makefile,README.md(+34)
2026-12-06T13:20:28Z s=c681ae8c FINDING docs/app.js:device|LiveDrumMachine.open latencyFrames learn=test: tests/docs/browser.py asserts the default Latency is 1,024 frames and that the ring's share never exceeds the capacity (a code bound, not an environment value)
2026-12-06T13:20:28Z s=c681ae8c FINDING docs/app.js:fellBehind learn=test: tests/docs/browser.py step-up block
2026-12-06T13:20:28Z s=c681ae8c FINDING docs/app.js:fellBehind message learn=none: ordering fix found in review
2026-12-06T13:44:53Z s=c681ae8c FAIL tests.e2e.1
2026-12-06T13:54:45Z s=c681ae8c FAIL tests.e2e.1
2026-12-06T14:05:34Z s=c681ae8c DONE fp=b8a5ab562e71 cov=76.0% paths=AGENTS.md,ARCH.md,Makefile,README.md(+34)
2026-12-06T14:05:34Z s=c681ae8c FINDING docs/index.html:dm-mic card|docs/mic.js learn=test: tests/docs/browser.py calibrates in the dialog and asserts the recorded steps match the fake phrase's rhythm
2026-12-06T14:05:34Z s=c681ae8c FINDING docs/app.js:MIDI lowest-key mapping learn=test: tests/docs/browser.py MIDI block
2026-12-06T14:05:34Z s=c681ae8c FINDING docs/app.js:keyboard input|inputs learn=test: tests/docs/browser.py asserts the code-to-row map, that a key sounds without writing when not recording, and the three-source step
2026-12-06T14:05:34Z s=c681ae8c FINDING docs/app.js:refresh|askMic learn=test: tests/docs/browser.py asserts 'allowed' after turning the microphone off
2026-12-06T14:05:34Z s=c681ae8c FINDING tests/docs/browser.py:Latency step-up learn=test: 3 of 3 and later runs pass
2026-12-06T16:16:00Z s=c681ae8c DONE fp=0f6e3fd34acb cov=76.0% paths=AGENTS.md,ARCH.md,Makefile,README.md(+34)
2026-12-06T16:16:00Z s=c681ae8c FINDING README.md learn=test: neutral_names.py and prose check pass on README; docs site behaviors are asserted by tests/docs/browser.py
2026-12-06T17:50:05Z s=c681ae8c FAIL env.example
2026-12-06T17:54:10Z s=c681ae8c DONE fp=16658f05a684 cov=76.0% paths=.github/workflows/pages.yml,ARCH.md,docs/coi.js,docs/index.html(+2)
2026-12-06T17:54:10Z s=c681ae8c FINDING GitHub Pages: docs/lib missing learn=test: simulated clean checkout build; the deploy is checked on the live URL after push
2026-12-06T17:54:10Z s=c681ae8c FINDING docs/coi.js learn=test: tests/docs/browser.py serves docs/ with COI=0 and asserts isolation, presets and playback
2026-12-06T17:54:10Z s=c681ae8c FINDING docs/coi.js:7-8 learn=test: tests/docs/browser.py header-less pass backs the comment
2026-12-06T18:18:47Z s=c681ae8c DONE fp=03c174f3ddd6 cov=75.8% paths=ARCH.md,README.md,TAPPING.md,docs/app.js(+7)
2026-12-06T18:18:47Z s=c681ae8c FINDING docs/app.js:saveKit|savePattern|saveState learn=test: tests/docs/browser.py saves a kit and a pattern, replaces by name, checks the first optgroup, the LCD U01, storage, and survival across a reload
2026-12-06T18:18:47Z s=c681ae8c FINDING docs/app.js:typing learn=test: the test types names containing spaces and asserts Start was not triggered
2026-12-06T18:18:47Z s=c681ae8c FINDING docs/index.html:transport|docs/app.js:stop learn=test: PATSEL checks the four transport buttons; the test asserts #dm-stop is gone
2026-12-06T18:18:47Z s=c681ae8c FINDING src/tapping/capture-worker.ts:waitFor|src/tapping/microphone.ts:learnTaps learn=test: tests/docs/browser.py waiting assertions; mutation run
2026-12-06T18:18:47Z s=c681ae8c FINDING docs/mic.js|docs/index.html:tap and MIDI views learn=test: the test checks the countdown, the labels, the missing off buttons, and Recalibrate ending at 'room measured'
2026-12-06T18:18:47Z s=c681ae8c FINDING src/tapping/capture-worker.ts:waitFor comment|src/tapping/microphone.ts:learnTaps doc learn=test: tests/docs/browser.py waiting assertions back both notes
2026-12-06T18:25:37Z s=c681ae8c DONE fp=f5eac71837aa cov=75.8% paths=ARCH.md,README.md,TAPPING.md,docs/app.js(+7)
2026-12-06T18:25:37Z s=c681ae8c FINDING docs/app.js:startButton|#dm-restart learn=test: tests/docs/browser.py: paused shows #dm-restart and a 'Resume' key with the label hidden, the engine line reads 'paused · resume or restart', Restart's first LC
2026-12-06T18:25:37Z s=c681ae8c FINDING docs/app.js:startOrPause learn=none: a one-line state fix; the window is the device open, too short for a deterministic browser test
2026-12-06T19:06:30Z s=c681ae8c DONE fp=f734c3924437 cov=75.8% paths=ARCH.md,README.md,TAPPING.md,docs/app.js(+7)
2026-12-06T19:06:30Z s=c681ae8c FINDING docs/index.html:.dm-startcell learn=test: verify re-ran green at this fingerprint
2026-12-06T19:06:30Z s=c681ae8c FINDING docs/app.js:saveState (human report: Save clickable without changes) learn=none: no code change without a reproduction
2026-12-08T21:33:45Z s=c681ae8c DONE fp=27b711ab125b cov=75.8% paths=ARCH.md,README.md,TAPPING.md,docs/app.js(+7)
2026-12-08T21:33:45Z s=c681ae8c FINDING docs/site.css:.dm-plate-key (human request: prev/next keys 2px more bottom margin to centre on the preset select) learn=none: a requested visual adjustment, not a defect; a pixel-position test would pin a layout value
2026-12-10T01:40:15Z s=09e1170d FAIL env.example,tests.unit,tests.e2e.1,coverage,hygiene.probes
2026-12-10T03:05:32Z s=09e1170d FAIL tests.e2e.1
2026-12-10T03:13:29Z s=09e1170d FAIL tests.e2e.1
2026-12-10T13:54:57Z s=09e1170d DONE fp=4b541b122c71 cov=79.5% paths=ARCH.md,DM808.md,Makefile,README.md(+109)
2026-12-10T13:54:57Z s=09e1170d FINDING tests/docs/browser.py:100 + tests/tapping/make-browser-audio.mjs:19 learn=test: the docs e2e asserts the recorded step set; the overdub file now holds the taps alone
2026-12-10T13:54:57Z s=09e1170d FINDING tests/docs/browser.py:419 (Recalibrate) learn=none: the discontinuity itself is audio-thread starvation under load (seen at load averages 12 to 47 from other projects' jobs); falsifier: it occurs on an idle machi
2026-12-10T13:54:57Z s=09e1170d FINDING Makefile:docs learn=test: tests/docs/dm808.py requests each license file from the served site
2026-12-10T13:54:57Z s=09e1170d FINDING Makefile:docs (samples/dm808) learn=test: tests/docs/dm808.py requests the dedication, notes, metadata and a recording
2026-12-10T13:54:57Z s=09e1170d FINDING tests/docs/dm808.py (headerless host) learn=test: the e2e now covers the Pages condition for both panels
2026-12-10T13:54:57Z s=09e1170d FINDING docs/dm808/audio.ts:120, evidence/dm808/README.md:3, evidence/dm808/track-interchange.md:1, native/dm808/engine.cpp:3, scripts/build-808.py:58, scripts/disassemble-808.py:5,41, scripts/vendor-808.py:2,40 learn=verifier: rule names.neutral now covers the 808
2026-12-10T13:54:57Z s=09e1170d FINDING tests/reference808.test.mjs:10 learn=none: single read site; the key is now documented in .env.example, which the gate checks
2026-12-10T13:54:57Z s=09e1170d FINDING .env.example learn=verifier: existing gate check env.example
2026-12-10T13:54:57Z s=09e1170d FINDING README.md:15, DM808.md:7 (B01) learn=none: page wording, checked by reading
2026-12-10T13:54:57Z s=09e1170d FINDING ARCH.md:58 (P02) learn=none: page wording
2026-12-10T13:54:57Z s=09e1170d FINDING evidence/dm808/README.md:17-24,46 (T02, T06) learn=verifier: vae.py prose
2026-12-10T13:54:57Z s=09e1170d FINDING docs/dm808/main.tsx:76 (trigger poll) learn=none: headless Playwright cannot background a tab to set document.hidden, so no browser regression test; the rule is recorded in ARCH.md
2026-12-10T13:54:57Z s=09e1170d FINDING native/dm808/engine.cpp:120-131 / src/dm808-offline.ts logTrigger learn=test: tests/triggers808.test.mjs covers the log's frames, masks, drain and option validation
2026-12-10T13:54:57Z s=09e1170d FINDING Makefile:139 (e2e) with the Stop hook learn=memory: .vae/CLI_GIST.md: run the gate in the foreground or wait for it inside the turn
2026-12-10T13:54:57Z s=09e1170d FINDING tests/docs/dm808.py (drop check) + tests/docs/browser.py (drop check) learn=test: covered by the e2e site tests
2026-12-10T14:00:09Z s=09e1170d DONE fp=1322fca18300 cov=79.6% paths=ARCH.md,DM808.md,Makefile,README.md(+109)
2026-12-10T14:00:09Z s=09e1170d FINDING Makefile:docs (samples/dm808) learn=test: tests/docs/dm808.py requests the dedication, notes, metadata and a recording
2026-12-10T14:41:51Z s=09e1170d FAIL names.neutral
2026-12-10T14:51:44Z s=09e1170d DONE fp=d5e90f5cb777 cov=79.5% paths=ARCH.md,DM808.md,Makefile,README.md(+111)
2026-12-10T14:51:44Z s=09e1170d FINDING docs/dm808/panel.tsx:Panel (.model) + docs/dm808/panel.css (.model-name) learn=test: tests/docs/dm808.py measures the chooser against the name's baseline and gap at 1440 px and checks the 390 px page for overflow
2026-12-10T14:51:44Z s=09e1170d FINDING tmp/vae review finding 'Makefile:docs' + .vae/EPISODES.md:107 learn=verifier: rule names.neutral scans .vae/EPISODES.md and caught it
2026-12-10T14:51:44Z s=09e1170d FINDING docs/dm808/patterns.ts:checkFactory + docs/dm808/kits.ts + docs/dm909/main.tsx (kit groups) learn=test: tests/docs/dm808.py and tests/docs/browser.py assert pattern styles are among the sound preset groups; the 808 test writes presets with the power on and off
2026-12-10T17:17:03Z s=09e1170d DONE fp=9ad6d8927e37 cov=79.5% paths=ARCH.md,DM808.md,Makefile,README.md(+111)
2026-12-10T17:17:03Z s=09e1170d FINDING docs/shared/presets.tsx:confirmSound learn=test: tests/docs/browser.py and tests/docs/dm808.py choose a pattern of another style right after Keep my sound and assert no new question and the same sound; Escape 
2026-12-10T17:17:03Z s=09e1170d FINDING docs/dm808/panel.css:button base rules learn=none: a style regression is visible in the screenshot review, not mechanically checkable here without pinning computed values
2026-12-10T17:19:33Z s=09e1170d DONE fp=6e9ac17de0c3 cov=79.6% paths=ARCH.md,DM808.md,Makefile,README.md(+109)
2026-12-10T17:46:31Z s=09e1170d FAIL tests.e2e.1
2026-12-10T17:53:40Z s=09e1170d DONE fp=082a801c96f0 cov=79.6% paths=ARCH.md,DM808.md,Makefile,README.md(+109)
2026-12-10T17:53:40Z s=09e1170d FINDING docs/dm808/panel.tsx:Dial, ControlSelect + docs/dm808/panel.css (.rotary, .dial-cap) learn=test: tests/docs/dm808.py drags the mode knob, asserts the tempo face's box is unchanged while turning, types tempo, fine and a voice value into readouts, checks the 
2026-12-10T17:53:40Z s=09e1170d FINDING docs/dm808/panel.css:.knob .knob-value learn=test: tests/docs/dm808.py double-clicks the tempo, fine and voice readouts, which needs a visible box.
2026-12-10T17:53:40Z s=09e1170d FINDING docs/dm808/panel.css:@media(max-width:760px) .voice-strip rows learn=none: visual layout checked by screenshots; a pixel assertion would pin one browser's font metrics
