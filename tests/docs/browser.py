#!/usr/bin/env python3
"""The docs site served statically (as `make start` does) in Chromium with a clocked fake microphone: panel build,
step keys and pattern grid editing one pattern, a knob, the sound and pattern presets, live playback with the output meter,
Start/Pause and Space, Record's dialog (Tap-to-program with calibration, MIDI input with lowest-key calibration), the
Latency step-up, the WAV export, the 1995 hat and cymbal recordings standing in for missing ROMs (live, from a pad,
and in an export), and the site served without isolation headers, as GitHub Pages serves it.

Usage: python3 tests/docs/browser.py [output-dir]   (needs `make docs` first; writes docs.json, docs.png, docs.wav)"""
from pathlib import Path
from array import array
import json, math, os, shutil, subprocess, sys, tempfile, wave
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, sync_playwright

root = Path(__file__).resolve().parents[2]
out = Path(sys.argv[1]) if len(sys.argv) > 1 else None


# The pattern chooser sits in the deck directly under the transport buttons, right of the LCD and above Instrument
# select (human request 2026-12-06); on a phone the deck is one column, so only under/above/inside apply.
PATSEL = """() => { const r = s => document.querySelector(s).getBoundingClientRect(), sel = r('.dm-patsel');
  const buttons = Math.max(...['#dm-start', '#dm-clear', '#dm-rec', '#dm-pat-save'].map(id => r(id).bottom));
  return {under: sel.top >= buttons, right: sel.left >= r('.dm-lcd').right, above: sel.bottom <= r('.dm-select-wrap').top,
          inside: sel.right <= r('.dm-deck').right}; }"""
# The deck (knobs, LCD, transport) fits its width and no LCD field is cut. A flex-row transport with Record and the delay
# readout once squeezed the LCD to 216 px at 1100 px (instrument name cut) and pushed the deck past a 390 px phone.
DECK = """() => { const over = el => el.scrollWidth - el.clientWidth;
  return {deck: over(document.querySelector('.dm-deck')), page: over(document.documentElement),
          cut: [...document.querySelectorAll('.dm-lcd-cell b')].filter(b => over(b) > 0).map(b => b.textContent)}; }"""


def preset(page, name):
    value = page.evaluate("n => [...document.querySelectorAll('#dm-pat option')].find(o => o.text.endsWith(n))?.value", name)
    assert value is not None, name
    page.locator("#dm-pat").select_option(value)


def pause(page):
    """Start/Pause is the only transport key: pause if it plays."""
    if page.locator("#dm-start").text_content().strip() == "Pause":
        page.locator("#dm-start").click()
    page.wait_for_function("!document.querySelector('#dm-start').hasAttribute('data-running')")


def save_as(page, button, name):
    page.locator(button).click()
    assert page.locator("#dm-save-dialog").get_attribute("open") == ""
    page.locator("#dm-save-name").fill("")
    page.locator("#dm-save-name").press_sequentially(name)  # typed: Space goes into the name, not to Start
    assert page.locator("#dm-save-name").input_value() == name
    page.locator("#dm-save-dialog button[value=save]").click()
    assert page.locator("#dm-save-dialog").get_attribute("open") is None


def first_group(page, select):
    return page.evaluate("""s => { const g = document.querySelector(s + ' optgroup');
      return [g.label, [...g.children].map(o => o.text), document.querySelector(s).selectedOptions[0].text]; }""", select)


def export(page, path):
    with page.expect_download() as download:
        page.locator("#dm-export").click()
    download.value.save_as(path)
    with wave.open(str(path)) as w:
        assert (w.getnchannels(), w.getframerate(), w.getsampwidth()) == (2, 48000, 2)
        pcm = array("h", w.readframes(w.getnframes()))
        return w.getnframes(), max(abs(x) for x in pcm) / 32768


def row(page, name):
    return page.evaluate(
        """name => [...document.querySelectorAll(`.dm-cell[aria-label^="${name} step "]`)]
             .flatMap((c, i) => c.getAttribute('aria-pressed') === 'true' ? [i] : [])""",
        name,
    )


DROP = """async ([selector, url, name]) => {
  const bytes = await (await fetch(url)).arrayBuffer();
  const transfer = new DataTransfer();
  transfer.items.add(new File([bytes], name, {type: 'audio/wav'}));
  const target = document.querySelector(selector);
  for (const type of ['dragenter', 'dragover', 'drop'])
    target.dispatchEvent(new DragEvent(type, {bubbles: true, cancelable: true, dataTransfer: transfer}));
  const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.slice(0));
  return buffer.duration;
}"""


with tempfile.TemporaryDirectory() as tmp:
    mic, take, overdub = Path(tmp) / "mic.wav", Path(tmp) / "take.wav", Path(tmp) / "overdub.wav"
    subprocess.run(["node", root / "tests/tapping/make-browser-audio.mjs", mic, take, overdub], check=True)
    server = subprocess.Popen(["node", root / "scripts/serve.mjs", "docs"], cwd=root,
                              env={**os.environ, "PORT": "0"}, stdout=subprocess.PIPE, text=True)
    try:
        url = server.stdout.readline().strip()
        assert url.startswith("http://127.0.0.1:") and url.endswith("/"), url
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get("CHROME_PATH") or None,
                args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required",
                      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                      "--use-file-for-fake-audio-capture=" + str(mic)],
            )
            page = browser.new_page(accept_downloads=True, viewport={"width": 1360, "height": 900})
            page.set_default_timeout(15000)
            page.add_init_script("""const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
              navigator.mediaDevices.getUserMedia=async o=>{const s=await gum(o);window.micOpened=performance.now();return s;};""")
            # Keep the real microphone track, resampler, capture worklet and FFT. Expose its physical
            # graph input so a recorded tabletop phrase can be played in sync with the *running* grid.
            # An independently started file can land exactly halfway between steps. Then small clock
            # differences legitimately quantize identical intervals to opposite sides of the tie.
            page.route("**/__tabletop-take.wav", lambda route: route.fulfill(path=overdub, content_type="audio/wav"))
            page.add_init_script("""(() => {
              const connect = MediaStreamAudioSourceNode.prototype.connect;
              MediaStreamAudioSourceNode.prototype.connect = function(destination, ...args) {
                window.tabletopInput = destination;
                return connect.call(this, destination, ...args);
              };
            })();""")
            # Records each AudioBufferSourceNode start with its buffer's length, to see dropped samples play.
            page.add_init_script("""(() => { window.sampleStarts = [];
              const start = AudioBufferSourceNode.prototype.start;
              AudioBufferSourceNode.prototype.start = function(...args) {
                window.sampleStarts.push(this.buffer ? this.buffer.length / this.buffer.sampleRate : 0);
                return start.apply(this, args); }; })();""")
            # Chromium has no fake MIDI device (as it has --use-fake-device-for-media-stream for audio), so this stands
            # in for one connected input; window.fakeMidi(bytes) delivers a real MIDIMessageEvent through onmidimessage.
            page.add_init_script("""(() => {
              const input = {id: 'test-pads', name: 'Test pads', manufacturer: 'test', type: 'input', state: 'connected',
                             connection: 'open', onmidimessage: null};
              const access = {inputs: new Map([['test-pads', input]]), outputs: new Map(), sysexEnabled: false,
                              onstatechange: null};
              navigator.requestMIDIAccess = async () => access;
              window.fakeMidi = bytes => input.onmidimessage?.(new MIDIMessageEvent('midimessage', {data: new Uint8Array(bytes)}));
            })();""")
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: m.type == "error" and errors.append(m.text))
            page.on("requestfailed", lambda r: errors.append("request failed: " + r.url))
            page.goto(url)
            page.wait_for_function("document.documentElement.dataset.ready !== undefined")
            assert page.locator("#dm-latency").input_value() == "1024"  # fresh profile, before audio can adapt
            assert page.evaluate("crossOriginIsolated")
            built = page.evaluate("""() => ({knobs: document.querySelectorAll('.knob[data-init]').length,
              instruments: document.querySelectorAll('#dm-inst .toggle').length,
              keys: document.querySelectorAll('#dm-keys .toggle').length,
              cells: document.querySelectorAll('.dm-cell').length})""")
            assert built == {"knobs": 28, "instruments": 11, "keys": 16, "cells": 176}, built
            # Layout regressions seen while building the page: core CSS gives every svg display:block, which beat the
            # sprite's `hidden` and pushed the page down; and the voice plate must fit all ten voices at desktop width.
            layout = page.evaluate("""() => ({sprite: document.querySelector('.dm-sprite').getBoundingClientRect().height,
              overflow: (v => v.scrollWidth - v.clientWidth)(document.getElementById('dm-voices'))})""")
            assert layout == {"sprite": 0, "overflow": 0}, layout
            assert page.evaluate(PATSEL) == {"under": True, "right": True, "above": True, "inside": True}, page.evaluate(PATSEL)

            # Step keys and the grid are two views of one pattern.
            page.locator("#dm-inst [data-row='1']").click()
            assert page.locator("#dm-keys-for").text_content() == "Snare drum"
            page.get_by_role("button", name="Step 2", exact=True).click()
            assert row(page, "Snare drum") == [1], row(page, "Snare drum")  # the first preset has no snare
            page.get_by_role("button", name="Snare drum step 2", exact=True).click()
            assert page.get_by_role("button", name="Step 2", exact=True).get_attribute("aria-pressed") == "false"
            page.locator("#dm-inst [data-row='1']").click()  # pressing the selected instrument keeps it selected
            assert page.locator("#dm-inst [data-row='1']").get_attribute("aria-pressed") == "true"
            page.locator("#k-bdDecay").focus()
            for _ in range(5):
                page.keyboard.press("ArrowUp")
            assert float(page.locator("#k-bdDecay").input_value()) > 0.5

            # Sound presets: the chooser in the plate header sets every voice knob (unlisted ones to power-on) and leaves
            # the master volume alone; its caret buttons wrap.
            kits = page.locator("#dm-kit option").count()
            # Every pattern style has sound presets under its own name (human request 2026-12-10).
            labels = "id => [...document.querySelectorAll(id + ' optgroup')].map(g => g.label)"
            styles, kit_groups = page.evaluate(labels, "#dm-pat"), page.evaluate(labels, "#dm-kit")
            assert len(styles) == 18 and set(styles) <= set(kit_groups), (styles, kit_groups)
            volume = page.locator("#dm-volume").input_value()
            page.locator("#dm-kit").select_option(label="Schranz tight")
            knobs = page.evaluate("Object.fromEntries([...document.querySelectorAll('.knob-input[data-knob]')].map(i => [i.dataset.knob, Number(i.value)]))")
            assert (knobs["chDecay"], knobs["bdAttack"], knobs["sdSnappy"], knobs["bdDecay"]) == (0.05, 1, 0.5, 0.35), knobs
            assert page.locator("output[for='k-chDecay']").text_content() == "5%"  # the knob redrew
            assert page.locator("#dm-volume").input_value() == volume
            page.locator("#dm-kit").select_option("0")
            page.locator("#dm-kit-prev").click()
            assert page.locator("#dm-kit").input_value() == str(kits - 1)
            page.locator("#dm-kit-next").click()
            assert page.locator("#dm-kit").input_value() == "0"
            assert float(page.locator("#k-chDecay").input_value()) == 0.5 and float(page.locator("#k-bdDecay").input_value()) == 0.5

            # Pattern presets: the select at the card's top right, caret buttons that wrap, and per-slot memory.
            options = page.locator("#dm-pat option").count()
            assert options == 176, options
            assert page.locator("#dm-lcd-pat").text_content() == "001"
            assert float(page.locator("#dm-tempo").input_value()) == 138
            page.locator("#dm-pat-prev").click()
            assert page.locator("#dm-pat").input_value() == str(options - 1)
            page.locator("#dm-pat-next").click()
            assert page.locator("#dm-pat").input_value() == "0"
            preset(page, "Goa gallop")
            assert float(page.locator("#dm-tempo").input_value()) == 145
            assert row(page, "Bass drum") == [0, 4, 8, 12] and row(page, "Closed hat") == [1, 2, 5, 6, 9, 10, 13, 14]
            page.get_by_role("button", name="Bass drum step 2", exact=True).click()
            page.locator("#dm-pat-next").click()
            assert row(page, "Bass drum") != [0, 1, 4, 8, 12]
            page.locator("#dm-pat-prev").click()
            assert row(page, "Bass drum") == [0, 1, 4, 8, 12], row(page, "Bass drum")  # the edit stayed with its slot
            assert float(page.locator("#dm-tempo").input_value()) == 145
            preset(page, "Fill: tom run")  # builds, fills and breakdowns keep the tempo that is playing
            assert float(page.locator("#dm-tempo").input_value()) == 145
            assert row(page, "Low tom") == [15], row(page, "Low tom")
            page.locator("#dm-pat").select_option("0")
            assert float(page.locator("#dm-tempo").input_value()) == 138
            # A factory pattern brings its style's sound preset (human request 2026-12-10): the chosen one stays when it
            # has the pattern's style, else the style's first preset replaces it. After a knob change defuss-shadcn's
            # alert dialog asks first and Escape does not close it; "Keep my sound" keeps the sound for the next
            # patterns until a sound preset is chosen, "Use …" replaces it.
            kit = "document.querySelector('#dm-kit option:checked').textContent"
            confirm = page.locator("#sound-confirm")
            asking = "document.querySelector('#sound-confirm').open"  # it fades out for 0.2 s after closing
            assert page.evaluate(kit) == "Classic trance"
            preset(page, "Goa gallop")
            assert page.evaluate(kit) == "Psy trance tight" and not page.evaluate(asking)
            page.locator("#k-bdDecay").focus()
            page.keyboard.press("ArrowUp")
            turned = page.locator("#k-bdDecay").input_value()
            preset(page, "Detroit four")
            confirm.wait_for(state="visible")
            assert "“Detroit low kick”" in confirm.text_content() and "“Psy trance tight”" in confirm.text_content(), confirm.text_content()
            page.keyboard.press("Escape")
            assert page.evaluate(asking)
            page.get_by_role("button", name="Keep my sound", exact=True).click()
            assert not page.evaluate(asking) and page.evaluate(kit) == "Psy trance tight" and page.locator("#k-bdDecay").input_value() == turned
            preset(page, "Gabber four")  # kept: no question, no new sound
            assert not page.evaluate(asking) and page.evaluate(kit) == "Psy trance tight"
            page.locator("#dm-kit").select_option(label="Schranz tight")
            page.locator("#k-bdDecay").focus()
            page.keyboard.press("ArrowUp")
            preset(page, "Detroit four")
            confirm.wait_for(state="visible")
            page.get_by_role("button", name="Use Detroit low kick", exact=True).click()
            assert not page.evaluate(asking) and page.evaluate(kit) == "Detroit low kick" and page.locator("#dm-kit-save").is_disabled()
            page.locator("#dm-pat").select_option("0")  # unchanged knobs: the style's preset without a question
            assert not page.evaluate(asking) and page.evaluate(kit) == "Classic trance"

            # Saving (human request 2026-12-06): a turned knob lights the save key beside the sound preset chooser, an
            # edited pattern lights Save in the transport. The name dialog stores the preset on this device under
            # User presets, the first group of its list, and selects it; saving again under that name replaces it.
            page.locator("#dm-kit").select_option("0")
            assert page.locator("#dm-kit-save").is_disabled()
            page.locator("#k-bdDecay").focus()
            for _ in range(3):
                page.keyboard.press("ArrowUp")
            assert page.locator("#dm-kit-save").is_enabled()
            save_as(page, "#dm-kit-save", "My kick")
            assert first_group(page, "#dm-kit") == ["User presets", ["My kick"], "My kick"], first_group(page, "#dm-kit")
            assert page.locator("#dm-kit-save").is_disabled()
            user_kits = json.loads(page.evaluate("localStorage.getItem('dm909.userKits')"))
            assert [k["name"] for k in user_kits] == ["My kick"] and user_kits[0]["knobs"]["bdDecay"] == 0.53, user_kits
            assert page.locator("#dm-pat-save").is_disabled()  # pattern 001 as loaded
            page.get_by_role("button", name="Snare drum step 4", exact=True).click()
            assert page.locator("#dm-pat-save").is_enabled()
            save_as(page, "#dm-pat-save", "My groove")
            assert first_group(page, "#dm-pat") == ["User presets", ["U01 · My groove"], "U01 · My groove"], first_group(page, "#dm-pat")
            assert page.locator("#dm-lcd-pat").text_content() == "U01"
            assert page.locator("#dm-pat-save").is_disabled()
            page.get_by_role("button", name="Snare drum step 6", exact=True).click()
            save_as(page, "#dm-pat-save", "my groove")  # same name: replaced, not added
            assert first_group(page, "#dm-pat")[1] == ["U01 · my groove"], first_group(page, "#dm-pat")
            assert page.locator("#dm-start").text_content().strip() == "Start"  # the names' spaces started nothing
            # They outlive a reload; the user pattern brings back its steps and tempo.
            page.reload()
            page.wait_for_selector("html[data-ready]")
            assert first_group(page, "#dm-kit")[:2] == ["User presets", ["My kick"]]
            assert first_group(page, "#dm-pat")[:2] == ["User presets", ["U01 · my groove"]]
            page.locator("#dm-pat").select_option(str(options))  # the first user pattern follows the 176 presets
            assert row(page, "Snare drum") == [3, 5], row(page, "Snare drum")
            assert float(page.locator("#dm-tempo").input_value()) == 138
            page.locator("#dm-kit").select_option(str(kits))
            assert float(page.locator("#k-bdDecay").input_value()) == 0.53
            page.locator("#dm-kit").select_option("0")
            page.locator("#dm-pat").select_option("0")

            # Live playback: the playhead runs and the output needle leaves its rest.
            page.locator("#dm-start").click()
            page.wait_for_function("document.documentElement.dataset.audio !== undefined")
            page.wait_for_function("document.querySelector('#dm-lcd-step').textContent !== '--'")
            page.wait_for_function("document.querySelector('#dm-out meter').value > -50")
            variant = page.evaluate("document.documentElement.dataset.audio")
            # Start became Pause, and the LCD's status line shows the sample rate and the running session's signal
            # chain delay (ring + browser audio), nothing about mode, engine variant or circuit rate.
            assert page.locator("#dm-start").text_content().strip() == "Pause"
            page.wait_for_function(r"/^\d+(\.\d+)? kHz · signal chain delay \d+\.\d ms$/.test(document.querySelector('#dm-engine').textContent)")
            delay = float(page.locator("#dm-engine").text_content().split()[-2])
            assert 1 < delay < 1000, delay
            # The audio thread may already have raised the ring capacity after a genuine underrun.
            # Read all three values in one browser task so the delay is checked against the selected buffer.
            capacity, rate_khz, ring_ms = page.evaluate("""() => {
              const meter = document.querySelector('#dm-engine');
              return [+document.querySelector('#dm-latency').value, +meter.textContent.split(' ')[0],
                +meter.title.split(' ')[2]];
            }""")
            assert capacity in (1024, 2048, 4096), capacity
            assert ring_ms <= capacity / rate_khz + 0.05, (ring_ms, rate_khz, capacity)
            # Space pauses and resumes from anywhere, even with a select focused (which neither opens nor changes);
            # Start then plays the step after the last one heard.
            keys_state = "[...document.querySelectorAll('#dm-keys button')].map(k => k.getAttribute('aria-pressed'))"
            steps_before = page.evaluate(keys_state)
            page.locator("#dm-keys button").nth(1).focus()  # Space would toggle a focused step key
            page.keyboard.press("Space")
            page.wait_for_function("document.querySelector('#dm-start').hasAttribute('data-paused')")
            paused = int(page.locator("#dm-lcd-step").text_content())
            assert page.locator("#dm-stop").count() == 0  # Start/Pause is the only transport key
            assert page.locator("#dm-engine").text_content() == "paused · resume or restart"
            # Paused, the start key is split in two icon keys (human request 2026-12-06): Restart and Resume.
            assert page.locator("#dm-restart").is_visible()
            assert page.get_by_role("button", name="Resume", exact=True).is_visible()
            assert page.locator("#dm-start .dm-start-label").is_hidden()
            page.evaluate("""() => {
                const lcd = document.querySelector('#dm-lcd-step');
                window.stepLog = [];
                new MutationObserver(() => stepLog.push(lcd.textContent)).observe(lcd, {childList: true, characterData: true, subtree: true});
            }""")
            assert page.evaluate(keys_state) == steps_before
            page.locator("#dm-pat").focus()
            chosen = page.locator("#dm-pat").input_value()
            page.keyboard.press("Space")
            page.wait_for_function("window.stepLog.length > 0")
            assert int(page.evaluate("window.stepLog[0]")) == paused % 16 + 1, (paused, page.evaluate("window.stepLog"))
            assert page.locator("#dm-pat").input_value() == chosen
            assert page.locator("#dm-restart").is_hidden()  # playing: one Pause key again
            # Restart plays from step 1.
            pause(page)
            page.evaluate("window.stepLog = []")
            page.locator("#dm-restart").click()
            page.wait_for_function("window.stepLog.length > 0")
            assert page.evaluate("window.stepLog[0]") == "01", page.evaluate("window.stepLog")
            assert page.locator("#dm-restart").is_hidden()
            pause(page)

            # MIDI in, the default MIDI mode: General MIDI drum notes on any channel play their instruments with no
            # setup, as from a DAW's drum track; other notes play nothing.
            page.locator("#dm-midi-in").click()
            page.wait_for_function("document.querySelector('#dm-midi-in .dm-midi-state').textContent === 'Test pads'")
            assert page.locator("#dm-midi-in").get_attribute("aria-pressed") == "true"
            flashed = "[...document.querySelectorAll('#dm-inst [data-row]')].flatMap(k => k.querySelector('.dm-led.dm-flash') ? [+k.dataset.row] : [])"
            page.evaluate("document.querySelectorAll('#dm-inst .dm-led').forEach(l => l.classList.remove('dm-flash'))")
            page.evaluate("fakeMidi([0x99, 60, 100])")
            page.evaluate("fakeMidi([0x93, 40, 112]); fakeMidi([0x99, 44, 90])")  # electric snare on channel 4, pedal hat
            page.wait_for_function(f"{flashed}.length === 2")
            assert page.evaluate(flashed) == [1, 7], page.evaluate(flashed)
            page.wait_for_function("+document.querySelector('#dm-out meter').value > -40")

            # A WAV dropped on an instrument key replaces that row's sound on this device: the sequencer plays the
            # file (one AudioBufferSourceNode start per kick), the key and pad are marked, and the list resets it.
            seconds = page.evaluate(DROP, ["#dm-inst [data-row='0']", "./lib/samples/dm808/bd8/BD5050.WAV", "my-kick.wav"])
            page.wait_for_function("document.querySelector(\"#dm-inst [data-row='0']\").hasAttribute('data-user')")
            assert "my-kick.wav" in page.locator("#dm-samples").text_content()
            assert page.locator(".dm-pad[data-row='0']").get_attribute("data-user") == ""
            page.locator("#dm-pat").select_option(index=0)
            page.evaluate("window.sampleStarts = []")
            page.locator("#dm-start").click()
            page.wait_for_function("d => window.sampleStarts.filter(s => Math.abs(s - d) < 0.01).length >= 2", arg=seconds)
            pause(page)
            page.locator("#dm-samples [data-reset='0']").click()
            page.wait_for_function("!document.querySelector(\"#dm-inst [data-row='0']\").hasAttribute('data-user')")

            # Tap-to-program inside Record's dialog: open the microphone, measure the room, learn eight taps, record.
            # Taps go into the selected instrument while the pattern plays, on top of the steps it has. The fake
            # microphone plays eight training taps from 4.35 s and the earlier phrase ends by 17 s.
            # Once armed, play the recorded contacts at 120 BPM from a visible transport step.
            def at(t):
                page.wait_for_function("t => performance.now() - window.micOpened >= t", arg=t * 1000, timeout=60_000)

            page.evaluate("""v => { const t = document.querySelector('#dm-tempo'); t.value = v;
              t.dispatchEvent(new Event('input', {bubbles: true})); }""", "120")
            # This take checks nearest-step placement against a fixed microphone recording. A larger
            # ring keeps an adaptive transport restart from changing its grid phase during the take.
            # The separate underrun test below explicitly exercises the low-latency recovery path.
            page.locator("#dm-latency").select_option("4096")
            page.locator("#dm-inst [data-row='5']").click()  # Rim shot
            page.locator("#dm-clear").click()
            page.locator("#dm-keys button").nth(0).click()
            assert row(page, "Rim shot") == [0]
            page.locator("#dm-rec").click()  # opens the dialog, which asks for the microphone and MIDI
            assert page.locator("#dm-rec-dialog").get_attribute("open") == ""
            assert page.locator("#dm-rec-inst").text_content() == "Rim shot"
            page.wait_for_function("document.querySelector('#dm-perm-mic').textContent === 'allowed'")
            page.wait_for_function("document.querySelector('#dm-perm-midi').textContent === 'allowed · Test pads'")
            assert page.locator("#dm-rec-choose [data-start]").is_disabled()  # no input set up yet
            page.locator("#dm-rec-tap").click()
            page.wait_for_function("!document.querySelector('#tap-room').disabled")
            assert page.locator("#dm-rec-tap-view [data-start]").is_disabled()  # not calibrated yet
            assert page.locator("#tap-room").text_content() == "Measure room"
            page.locator("#tap-room").click()
            # The room measurement shows a countdown from 2.4 s; it is gone when the room is measured.
            assert page.locator("#tap-countdown").is_visible()
            assert 0 < float(page.locator("#tap-countdown b").text_content()) <= 2.4
            page.wait_for_function("!document.querySelector('#tap-learn').disabled")
            assert page.locator("#tap-countdown").is_hidden()
            # Learning waits for the taps (human request 2026-12-06): started before the first training tap (4.35 s),
            # it still asks for the first one just before that tap, and it cannot end before the eighth (10.3 s).
            page.locator("#tap-learn").click()
            at(4.2)
            assert page.locator("#tap-status").text_content() == "Tap 1 of 8 · soft", page.locator("#tap-status").text_content()
            page.wait_for_function("!document.querySelector('#dm-rec-tap-view [data-start]').disabled")
            learned_at = page.evaluate("(performance.now() - window.micOpened) / 1000")
            assert learned_at >= 10.3, learned_at
            assert page.locator("#tap-cal").text_content() == "calibrated · 8 taps", page.locator("#tap-cal").text_content()
            at(17)
            page.locator("#dm-rec-tap-view [data-start]").click()
            page.wait_for_function("document.querySelector('#dm-rec').getAttribute('aria-pressed') === 'true'")
            assert page.locator("#dm-rec-dialog").get_attribute("open") is None
            page.wait_for_function("document.querySelector('#dm-start').textContent.trim() === 'Pause'")  # it plays
            page.evaluate("""async () => {
              const input = window.tabletopInput, ctx = input.context;
              const response = await fetch('/__tabletop-take.wav');
              const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
              const source = new AudioBufferSourceNode(ctx, {buffer});
              source.connect(input);
              await new Promise((resolve, reject) => {
                const timer = setTimeout(() => { observer.disconnect(); reject(Error('Step clock stalled')); }, 4000);
                const observer = new MutationObserver(() => {
                  observer.disconnect(); clearTimeout(timer);
                  // The first recorded transient is 0.6 s into the WAV. With this 0.4 s lead it lands
                  // exactly two quarter notes after the displayed step, away from a rounding boundary.
                  source.onended = resolve;
                  source.start(ctx.currentTime + 0.4);
                });
                observer.observe(document.querySelector('#dm-lcd-step'), {childList:true, characterData:true, subtree:true});
              });
              source.disconnect();
            }""")
            recorded = row(page, "Rim shot")
            page.locator("#dm-rec").click()  # while recording, Record stops it without the dialog
            assert page.locator("#dm-rec").get_attribute("aria-pressed") == "false"
            assert page.locator("#dm-rec-dialog").get_attribute("open") is None
            # The phrase's taps fall on these 16ths at 120 BPM. Recording began at an arbitrary point of the pattern,
            # so the bar holds them shifted by some k, together with the step set before.
            phrase = [0, 4, 8, 12, 16, 19, 22, 24, 27, 30]
            assert any(set(recorded) == {0} | {(p + k) % 16 for p in phrase} for k in range(16)), recorded
            pause(page)
            page.locator("#dm-clear").click()
            assert row(page, "Rim shot") == []

            # The microphone stays set up after recording. Recalibrate forgets the calibration and measures the room
            # again (the fake file has room tone up to 40 s); an uncalibrated microphone closes on Back, so the
            # sections below record without it.
            page.locator("#dm-rec").click()
            page.wait_for_function("document.querySelector('#dm-perm-mic').textContent === 'on · calibrated'")
            page.locator("#dm-rec-tap").click()
            assert page.get_by_role("button", name="Turn off microphone").count() == 0
            assert page.locator("#tap-forget").text_content() == "Recalibrate"
            page.locator("#tap-forget").click()
            try:
                page.wait_for_function("document.querySelector('#tap-cal').textContent === 'room measured'")
            except PlaywrightTimeoutError as exc:
                raise AssertionError("Room recalibration: " + page.locator("#tap-status").inner_text()) from exc
            assert page.locator("#dm-rec-tap-view [data-start]").is_disabled()
            page.locator("#dm-rec-tap-view [data-back]").click()
            assert page.locator("#dm-perm-mic").text_content() == "allowed"

            # Computer keyboard: the middle letter row by physical key (KeyboardEvent.code), in the panel's instrument
            # order. A key plays its instrument; without recording it writes nothing.
            page.locator("#dm-rec-keys").click()
            board = page.evaluate("[...document.querySelectorAll('#keys-board [data-row]')].map(k => [k.dataset.code, Number(k.dataset.row)])")
            assert board == [["KeyA", 0], ["KeyS", 1], ["KeyD", 2], ["KeyF", 3], ["KeyG", 4], ["KeyH", 5], ["KeyJ", 6],
                             ["KeyK", 7], ["KeyL", 8], ["Semicolon", 9], ["Quote", 10]], board
            before = [row(page, r) for r in ("Bass drum", "Snare drum")]
            page.keyboard.press("KeyA")
            page.wait_for_function("document.querySelector('#dm-engine').textContent.includes('signal chain delay')")  # it sounded
            assert [row(page, r) for r in ("Bass drum", "Snare drum")] == before
            page.locator("#dm-rec-keys-view [data-back]").click()
            assert page.locator("#dm-src-keys").text_content().startswith("on · ")

            # MIDI input inside the dialog: the player presses the lowest key. A black key (A#2) makes the white key
            # above it (B2) the bass drum, and the white keys above follow kick, snare, closed hat, open hat, clap,
            # rim, toms, crash, ride; black keys play the selected instrument.
            page.get_by_role("button", name="Close", exact=True).click()  # the X closes the dialog without recording
            assert page.locator("#dm-rec-dialog").get_attribute("open") is None
            assert page.locator("#dm-rec").get_attribute("aria-pressed") == "false"
            page.locator("#dm-inst [data-row='3']").click()  # Mid tom
            page.locator("#dm-clear").click()
            page.locator("#dm-rec").click()
            page.wait_for_function("!document.querySelector('#dm-rec-midi').disabled")
            page.locator("#dm-rec-midi").click()
            assert page.locator("#midi-status").text_content().startswith("Press the lowest key")
            assert page.locator("#midi-learn").text_content() == "Recalibrate"
            assert page.get_by_role("button", name="Turn off MIDI").count() == 0
            page.evaluate("fakeMidi([0x90, 46, 90])")
            page.wait_for_function("document.querySelectorAll('#midi-piano .dm-wkey').length === 11")
            keys_shown = page.evaluate("""() => ({white: [...document.querySelectorAll('#midi-piano .dm-wkey')].map(k =>
              k.querySelector('small').textContent + ' ' + k.querySelector('b').textContent),
              black: document.querySelectorAll('#midi-piano .dm-bkey').length})""")
            assert keys_shown == {"white": ["B2 Bass drum", "C3 Snare drum", "D3 Closed hat", "E3 Open hat", "F3 Hand clap",
                                            "G3 Rim shot", "A3 Low tom", "B3 Mid tom", "C4 High tom", "D4 Crash", "E4 Ride"],
                                  "black": 7}, keys_shown
            assert page.evaluate("localStorage.getItem('dm909.midiLowestWhite')") == "47"
            # Inputs are not exclusive: C3 (snare), C#4 (black: the selected Mid tom) and the computer key H (rim shot)
            # all arrive the moment the LCD shows a new step, so all three belong on that step (it has left the
            # engine; the ears get it one output latency later, well inside half a 16th).
            page.evaluate("""() => {
              const lcd = document.querySelector('#dm-lcd-step');
              const seen = new MutationObserver(() => {
                if (lcd.textContent === '--') return;
                seen.disconnect();
                window.midiStep = Number(lcd.textContent) - 1;
                fakeMidi([0x90, 48, 100]);
                fakeMidi([0x90, 61, 100]);
                window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyH', key: 'h', bubbles: true}));
              });
              seen.observe(lcd, {childList: true, characterData: true, subtree: true});
            }""")
            page.locator("#dm-rec-midi-view [data-start]").click()
            page.wait_for_function("window.midiStep !== undefined")
            midi_step = page.evaluate("window.midiStep")
            assert row(page, "Mid tom") == [midi_step], (midi_step, row(page, "Mid tom"))
            assert row(page, "Rim shot") == [midi_step], (midi_step, row(page, "Rim shot"))
            assert midi_step in row(page, "Snare drum"), (midi_step, row(page, "Snare drum"))
            page.locator("#dm-rec").click()
            assert page.locator("#dm-rec").get_attribute("aria-pressed") == "false"
            pause(page)
            # Turning the keyboard off gives the keys back.
            page.locator("#dm-rec").click()
            page.locator("#dm-rec-keys").click()
            page.locator("#keys-off").click()
            assert page.locator("#dm-src-keys").text_content() == "off"
            page.get_by_role("button", name="Close", exact=True).click()
            tempo = float(page.locator("#dm-tempo").input_value())

            # Export: one bar plus a 1.5 s tail at 48 kHz stereo.
            wav = Path(tmp) / "docs.wav"
            frames, _ = export(page, wav)
            assert frames == math.ceil(48000 * (240 / tempo + 1.5)), frames

            # Without ROMs the hats and cymbals play the 1995 recordings. A hats-only preset has no emulated voice that
            # could sound, so any level live, from a pad or in the export comes from the recordings.
            assert page.evaluate("fetch('./lib/samples/TR909SET.TXT').then(r => r.ok)")
            preset(page, "Breakdown: hats only")
            assert page.locator("#dm-inst [data-row='8']").get_attribute("data-recorded") == ""
            page.locator("#dm-start").click()
            page.wait_for_function("document.querySelector('#dm-lcd-step').textContent !== '--'")
            page.wait_for_function("document.querySelector('#dm-out meter').value > -40")
            pause(page)
            page.wait_for_function("document.querySelector('#dm-out meter').value <= -59")
            page.get_by_role("button", name="Play Open hat", exact=True).click()  # a pad sounds without the sequencer
            page.wait_for_function("document.querySelector('#dm-out meter').value > -40")
            hats_frames, hats_peak = export(page, Path(tmp) / "hats.wav")
            hats_bpm = float(page.locator("#dm-tempo").input_value())
            assert hats_frames == math.ceil(48000 * (240 / hats_bpm + 1.5)) and hats_peak > 0.1, (hats_frames, hats_peak)
            # When the engine falls behind, the ring steps up one size and playback carries on, remembered on this
            # device. Four times as many busy workers as cores starve the renderer at the Lowest size; they spin until the
            # step-up shows (a fixed stress time once ended before any dropout), then they are stopped.
            page.locator("#dm-latency").select_option("512")
            page.locator("#dm-start").click()
            page.wait_for_function("document.querySelector('#dm-lcd-step').textContent !== '--'")
            page.evaluate("""() => { const src = URL.createObjectURL(new Blob(
                ['for (;;) {}'], {type: 'text/javascript'}));
              window.busy = Array.from({length: navigator.hardwareConcurrency * 4}, () => new Worker(src)); }""")
            page.wait_for_function("document.querySelector('#dm-latency').value !== '512'", timeout=30_000)
            page.wait_for_function("document.querySelector('#dm-message').textContent.includes('fell behind')")
            page.evaluate("busy.forEach(w => w.terminate())")
            page.wait_for_timeout(1000)  # a step-up still in progress settles
            page.wait_for_function("document.querySelector('#dm-start').textContent.trim() === 'Pause'")
            # One step, or more if the stress outlasted one; read together, as a late step-up may land between reads.
            stepped, stored = page.evaluate("[document.querySelector('#dm-latency').value, localStorage.getItem('dm909.latencyFrames')]")
            assert stepped in ("1024", "2048", "4096") and stored == stepped, (stepped, stored)
            pause(page)

            desktop = page.viewport_size
            page.locator("#dm-inst [data-row='0']").click()  # Bass drum: the LCD's instrument field holds its name
            for width in (desktop["width"], 1100, 800, 390):
                page.set_viewport_size({"width": width, "height": 844})
                assert page.evaluate(DECK) == {"deck": 0, "page": 0, "cut": []}, (width, page.evaluate(DECK))
            phone = page.evaluate(PATSEL)
            assert phone["under"] and phone["above"] and phone["inside"], phone
            page.set_viewport_size(desktop)
            assert not errors, errors

            # Served without COOP/COEP, as GitHub Pages serves it: docs/coi.js registers its service worker and
            # reloads once, after which the page is cross-origin isolated, has every preset and plays.
            plain = subprocess.Popen(["node", root / "scripts/serve.mjs", "docs"], cwd=root,
                                     env={**os.environ, "PORT": "0", "COI": "0"}, stdout=subprocess.PIPE, text=True)
            try:
                pages = browser.new_page()
                pages_errors = []
                pages.on("pageerror", lambda e: pages_errors.append(str(e)))
                pages.on("console", lambda m: m.type == "error" and pages_errors.append(m.text))
                pages.goto(plain.stdout.readline().strip())
                pages.wait_for_function("crossOriginIsolated && document.documentElement.hasAttribute('data-ready')")
                assert pages.evaluate("[document.querySelectorAll('#dm-kit option').length, document.querySelectorAll('#dm-pat option').length]") == [kits, options]
                pages.locator("#dm-start").click()
                pages.wait_for_function("document.querySelector('#dm-lcd-step').textContent !== '--'")
                assert not pages_errors, pages_errors
                pages.close()
            finally:
                plain.terminate()
                plain.wait(timeout=5)
            result = {"browser": browser.version, "variant": variant, "exportFrames": frames,
                      "patterns": options, "kits": kits, "recordedHatsPeak": round(hats_peak, 3), "chainDelayMs": delay, "recordedSteps": recorded, "midiStep": midi_step, "withoutHeaders": "isolated by service worker", "docs": "pass"}
            if out:
                out.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(out / "docs.png"), full_page=True)
                shutil.copy(wav, out / "docs.wav")
                (out / "docs.json").write_text(json.dumps(result, indent=2) + "\n")
            print(json.dumps(result), flush=True)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)
