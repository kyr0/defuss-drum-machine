#!/usr/bin/env python3
"""Exercise the published 808 panel, ROM and RAM files, offline WAV, and live worklet PCM in Chromium."""
import json
import os
import subprocess
import sys
import tempfile
import wave
from array import array
from pathlib import Path
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "output/e2e"
out.mkdir(parents=True, exist_ok=True)

# Compare the samples that reach an actual AudioWorklet to Offline808 at identical circuit rate.
capture = """async (captureSource) => {
  const {Offline808, Live808} = await import('../lib/dist/dm808.js');
  const rate = 48000, frames = 48000;
  const opts = {oversampling:'1x', captureOutputs:true, initialEvents: [
    {frame: 17, command:{type:'hit', voice:'bd', accent:true}},
    {frame: 12344, command:{type:'hit', voice:'sd'}},
    {frame: 20200, command:{type:'hit', voice:'ch'}},
    {frame: 20200, command:{type:'hit', voice:'cb'}},
  ]};
  const reference = await Offline808.open({...opts, sampleRate:rate});
  let expected;
  try { expected = reference.render(frames); } finally { reference.close(); }
  const ctx = new AudioContext({sampleRate:rate});
  let live;
  const url = URL.createObjectURL(new Blob([captureSource], {type:'text/javascript'}));
  try {
    await ctx.suspend();
    await ctx.audioWorklet.addModule(url);
    live = await Live808.open({...opts, context:ctx, latencyFrames:8192});
    const node = new AudioWorkletNode(ctx, 'record-test-output', {outputChannelCount:[2],processorOptions:{frames}});
    const recorded = new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('808 capture timed out')), 15000);
      node.port.onmessage = e => { clearTimeout(t); ok(e.data); };
    });
    live.output.connect(node).connect(ctx.destination);
    await ctx.resume();
    const {left, right} = await recorded;
    let error = 0, peak = 0;
    for (let i=0; i<frames; ++i) {
      peak = Math.max(peak, Math.abs(left[i]));
      error = Math.max(error, Math.abs(left[i]-expected[2*i]), Math.abs(right[i]-expected[2*i+1]));
    }
    const stats = live.stats();
    const pins = await live.readRearOutputs();
    const p = await live.panel();
    const ram = await live.saveRam(); await live.loadRam(ram);
    return {frames, peak, error, missing:stats.missingFrames, firmware:live.firmware, variant:live.variant, leds:p.leds.length, rearEvents:pins.transitions.length, lostPins:pins.lost};
  } finally { live?.close(); await ctx.close(); URL.revokeObjectURL(url); }
}"""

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


def ram_image(page, path):
    with page.expect_download() as downloaded:
        page.locator("#save-ram").click()
    downloaded.value.save_as(path)
    return path.read_bytes()


def check_matrix(page, path):
    """Use physical selectors, a step contact and the battery export to observe the actual CPU write."""
    if page.locator("#power").get_attribute("aria-pressed") == "false":
        page.locator("#power").click()
    page.wait_for_timeout(1100)  # finish the controller boot and initial switch scan
    page.locator("#switch-mode").select_option("0")
    page.wait_for_timeout(160)
    page.locator("#dm808-step-4").click()
    page.wait_for_timeout(400)
    page.locator("#clear").click()
    page.wait_for_timeout(300)
    page.locator("#switch-mode").select_option("1")
    page.locator("#switch-instrument").select_option("1")
    page.wait_for_timeout(150)
    page.locator("#run").click()
    page.wait_for_timeout(280)
    bits = [ram_image(page, path)[0x842] & 4]
    for _ in range(2):
        page.locator("#dm808-step-2").click()
        page.wait_for_timeout(300)
        bits.append(ram_image(page, path)[0x842] & 4)
    page.locator("#run").click()
    page.wait_for_timeout(300)
    assert bits == [0,4,0], bits
    return bits


def main():
    server = subprocess.Popen(["node", str(root / "scripts/serve.mjs"), "docs"], cwd=root,
                              env={**os.environ, "PORT":"0", "COI":"1"},
                              stdout=subprocess.PIPE, text=True)
    try:
        url = server.stdout.readline().strip() + "dm808/"
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROME_PATH") or None,
                args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
            page = browser.new_page(accept_downloads=True, viewport={"width":1440, "height":920}, device_scale_factor=1)
            page.set_default_timeout(20000)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            # Records each AudioBufferSourceNode start with its buffer's length, to see dropped samples play.
            page.add_init_script("""(() => { window.sampleStarts = [];
              const start = AudioBufferSourceNode.prototype.start;
              AudioBufferSourceNode.prototype.start = function(...args) {
                window.sampleStarts.push(this.buffer ? this.buffer.length / this.buffer.sampleRate : 0);
                return start.apply(this, args); }; })();""")
            # Chromium has no fake MIDI device: this stands in for one connected input, delivering real MIDIMessageEvents.
            page.add_init_script("""(() => {
              const input = {id: 'test-pads', name: 'Test pads', manufacturer: 'test', type: 'input', state: 'connected',
                             connection: 'open', onmidimessage: null};
              const access = {inputs: new Map([['test-pads', input]]), outputs: new Map(), sysexEnabled: false,
                              onstatechange: null};
              navigator.requestMIDIAccess = async () => access;
              window.fakeMidi = bytes => input.onmidimessage?.(new MIDIMessageEvent('midimessage', {data: new Uint8Array(bytes)}));
            })();""")
            page.goto(url)
            page.locator("#power").wait_for()
            assert page.evaluate("crossOriginIsolated")
            # The site redistributes the open controller image, the CC0 808 recordings with their dedication, and
            # bundles MIT and BSD code: each needs its file served.
            for asset in ["lib/engines/dm808-free.bin", "lib/licenses/defuss-morph.txt", "lib/licenses/defuss-query.txt",
                          "lib/licenses/lemus808-notices.txt", "lib/licenses/upd7810.txt", "lib/licenses/AGPL-3.0.txt",
                          "lib/samples/dm808/LICENSE", "lib/samples/dm808/README.md", "lib/samples/dm808/bd8/BD5050.WAV",
                          "lib/samples/dm808/_soundmeta/bd8.json"]:
                assert page.request.get(urljoin(url, "../" + asset)).ok, asset
            assert page.locator("button[data-step]").count() == 16
            assert page.locator("button[data-instrument]").count() == 12
            assert page.locator("button[data-alt]").count() == 5
            worklet = page.evaluate(capture, (root / "tests/capture-worklet.js").read_text())
            assert worklet["frames"] == 48000 and worklet["error"] == 0 and worklet["peak"] > .01, worklet
            assert worklet["firmware"] == "open" and worklet["leds"] == 20
            assert worklet["rearEvents"] >= 4 and worklet["lostPins"] == 0
            page.locator("#run").click()
            page.wait_for_function("document.querySelector('#run').getAttribute('aria-pressed') === 'true'")
            page.wait_for_function("document.querySelector('button[data-step][aria-pressed=true]')")
            page.locator(".chassis").screenshot(path=out / "dm808-panel.png")
            page.locator("#run").click()
            page.wait_for_function("document.querySelector('#run').getAttribute('aria-pressed') === 'false'")
            page.locator("#alt-lc").click()
            assert page.locator("#alt-lc").get_attribute("aria-pressed") == "true"
            page.locator("#alt-lc").click()
            page.locator("#switch-instrument").select_option("1")
            page.locator("#switch-mode").select_option("1")
            page.locator("#run").click()
            page.locator("#dm808-step-6").click()
            page.locator("#run").click()
            page.locator("#switch-mode").select_option("3")
            page.get_by_text("Memory & firmware", exact=True).click()
            with page.expect_download() as downloaded:
                page.locator("#save-ram").click()
            memory = Path(tmp) / "memory.bin"
            downloaded.value.save_as(memory)
            saved = memory.read_bytes()
            assert len(saved) == 4096 and max(saved) <= 15
            page.locator("#ram-file").set_input_files(memory)
            page.get_by_text("Render WAV", exact=True).click()
            page.locator("#render-beats").select_option("4")
            page.locator("#render").click()
            page.locator("#download").wait_for(state="visible", timeout=60000)
            with page.expect_download() as audio:
                page.locator("#download").click()
            path = out / "dm808-panel.wav"
            audio.value.save_as(path)
            with wave.open(str(path)) as w:
                assert w.getnchannels() == 2 and w.getsampwidth() == 2
                frames, rate = w.getnframes(), w.getframerate()
                pcm = array("h", w.readframes(frames))
            assert frames >= rate and max(abs(x) for x in pcm) > 300
            page.locator("#rom-file").set_input_files({
                "name":"short.bin", "mimeType":"application/octet-stream", "buffer":bytes(20)})
            page.wait_for_function("/2,?048|2 KiB|2048|2 KB/i.test(document.querySelector('#status').textContent)")
            matrix = {"open": check_matrix(page, memory)}
            if os.environ.get("DM808_ROM"):
                page.locator("#rom-file").set_input_files(os.environ["DM808_ROM"])
                page.wait_for_function("/stock|original/i.test(document.querySelector('#firmware-name').textContent)")
                matrix["stock"] = check_matrix(page, memory)
                page.locator("#use-free").click()
                page.wait_for_function("/open/i.test(document.querySelector('#firmware-name').textContent)")
            # The panel's knobs are defuss-shadcn's, as on the 909 (human report 2026-12-10: the rotary switches did not
            # turn, the tempo knob seemed to shift while it turned, and no value could be typed in). A drag turns a rotary
            # switch; the tempo knob's cap stays put while its pointer turns; a double click on a readout types a value in,
            # the tempo in BPM, and the fine knob moves the tempo range while the tempo knob keeps its position; a double
            # click on a dial resets it.
            def drag(selector, dx):
                page.locator(selector).scroll_into_view_if_needed()
                box = page.locator(selector).bounding_box()
                x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
                page.mouse.move(x, y)
                page.mouse.down()
                page.mouse.move(x + dx, y, steps=10)
                page.mouse.up()
            def type_in(knob, text):
                page.locator(knob + " .knob-value").dblclick()
                page.locator(knob + " .knob-editor input").fill(text)
                page.keyboard.press("Enter")
            mode = page.locator("#switch-mode").input_value()
            drag(".selector-knob:has(#turn-mode) .knob-dial", -60)  # left turns the switch down
            turned = page.locator("#switch-mode").input_value()
            assert int(turned) < int(mode), (mode, turned)
            assert page.locator("#turn-mode").get_attribute("aria-valuetext") == page.locator("#switch-mode option:checked").text_content()
            page.locator("#switch-mode").select_option(mode)
            assert page.locator("#turn-mode").input_value() == mode
            face = "() => { const r = document.querySelector('.tempo-pot .knob-face').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }"
            position = "() => document.querySelector('.tempo-pot .knob-dial').style.getPropertyValue('--knob-p')"
            still = page.evaluate(face)
            drag(".tempo-pot .knob-dial", 60)
            assert page.evaluate(face) == still and page.locator("#tempo-read").text_content() != "120.0 BPM"
            type_in(".tempo-pot", "100")
            page.wait_for_function("document.querySelector('#tempo-read').textContent === '100.0 BPM'")
            at = page.evaluate(position)
            type_in(".fine-pot", "80")
            page.wait_for_function("parseFloat(document.querySelector('#tempo-read').textContent) > 100.5")
            assert page.locator(".fine-pot .knob-value").text_content() == "80%" and page.evaluate(position) == at
            page.locator(".fine-pot .knob-dial").dblclick()
            page.locator(".tempo-pot .knob-dial").dblclick()
            page.wait_for_function("document.querySelector('#tempo-read').textContent === '120.0 BPM'")
            assert page.locator(".fine-pot .knob-value").text_content() == "50%"

            # Sound presets in the crown, as on the 909: choosing one sets the voice knobs; a changed knob lights Save,
            # which stores a user preset that heads the list and survives a reload.
            options = page.evaluate("[...document.querySelectorAll('#kit optgroup')].map(g => [g.label, g.children.length])")
            assert options == [["Classic", 3], ["Electro", 3], ["Hip-hop", 3], ["Trap", 2], ["Miami bass", 2], ["R&B", 2],
                               ["House", 2], ["Latin", 2], ["Pop and funk", 3], ["Fills", 1], ["Percussion", 3]], options
            # Every pattern style has sound presets under its own name (human request 2026-12-10).
            styles = page.evaluate("[...document.querySelectorAll('#pattern optgroup')].map(g => g.label)")
            assert len(styles) == 9 and set(styles) <= {group for group, _ in options}, styles
            dial = "id => +document.querySelector('#control-' + id).value"
            page.locator("#kit").select_option(label="Long boom")
            assert page.evaluate(dial, "bdDecay") == 0.95 and page.evaluate(dial, "sdSnappy") == 0.5
            assert page.locator("#kit-save").is_disabled()
            page.locator("#kit-next").click()
            assert page.locator("#kit option:checked").text_content() == "Dusty"
            assert page.evaluate(dial, "bdTone") == 0.2
            type_in(".knob:has(#control-bdTone)", "64")
            assert page.locator("#kit-save").is_enabled()
            page.locator("#kit-save").click()
            page.locator("#save-name").fill("My dusty")
            page.locator("#save-dialog button[value=save]").click()
            assert page.evaluate("[...document.querySelectorAll('#kit optgroup')][0].label") == "User presets"
            assert page.locator("#kit option:checked").text_content() == "My dusty"
            assert page.locator("#kit-save").is_disabled()
            page.reload()
            page.locator("#power").wait_for()
            assert page.locator("#kit option:checked").text_content() == "My dusty"
            assert page.evaluate(dial, "bdTone") == 0.64

            # Full Pattern: every instrument of the selected rhythm, read from the battery RAM; a click writes a step.
            page.wait_for_function("document.querySelectorAll('#full-grid .full-name').length === 12")
            cell = page.locator('#full-grid .full-cell[data-row="9"][data-part="0"][data-step="5"]')  # cymbal, step 6
            before = cell.get_attribute("aria-pressed")
            cell.click()
            page.wait_for_timeout(900)  # three memory reads later the step is still set: it is in the RAM
            assert cell.get_attribute("aria-pressed") != before
            cell.click()
            page.wait_for_timeout(900)
            assert cell.get_attribute("aria-pressed") == before
            page.locator("#full-b").click()
            page.wait_for_function("document.querySelector('#full-what').textContent.includes('variation B')")

            # A WAV dropped on a voice's name plate plays in place of its circuit: the running sequencer's trigger log
            # starts it (one AudioBufferSourceNode start per bass drum), the plate is marked across a reload, and Samples
            # resets it.
            seconds = page.evaluate(DROP, ['[data-instrument="1"]', "../lib/samples/dm808/cb8/CB.WAV", "my-cowbell.wav"])
            page.wait_for_function("document.querySelector('[data-instrument=\"1\"]').hasAttribute('data-user')")
            assert "my-cowbell.wav" in page.locator("#sample-list").text_content(), page.locator("#sample-list").text_content()
            page.reload()  # the file stays in this browser
            page.wait_for_function("document.querySelector('[data-instrument=\"1\"]').hasAttribute('data-user')")
            page.locator("#switch-mode").select_option("3")  # Manual play
            page.locator("#dm808-step-2").click()  # factory rhythm 3, bass drum on four steps; a key also powers on
            page.wait_for_function("document.querySelector('#power').getAttribute('aria-pressed') === 'true'")
            page.wait_for_timeout(1100)  # the controller boots and scans the panel
            page.evaluate("window.sampleStarts = []")
            page.locator("#run").click()
            page.wait_for_function("d => window.sampleStarts.filter(s => Math.abs(s - d) < 0.01).length >= 2", arg=seconds)
            page.locator("#run").click()
            page.get_by_text("Samples", exact=True).click()
            page.locator('#sample-list [data-reset="1"]').click()
            page.wait_for_function("!document.querySelector('[data-instrument=\"1\"]').hasAttribute('data-user')")

            # Pattern presets left of the model name, as on the 909: the chooser sits under the Accent strip, its bottom
            # on the name's baseline and inset from the panel's left by the name's gap to the orange line (the human's
            # layout). Choosing a preset writes it into the rhythm Full Pattern shows (both variations, read back from
            # the memory), sets its tempo and the switch of each channel it plays; Save keeps the shown rhythm as a user
            # preset that survives a reload; with the power off a preset goes into the saved memory the board boots with.
            groups = page.evaluate("[...document.querySelectorAll('#pattern optgroup')].map(g => [g.label, g.children.length])")
            assert groups == [["Electro", 6], ["Hip-hop", 6], ["Trap", 5], ["Miami bass", 4], ["R&B", 5], ["House", 5],
                              ["Latin", 5], ["Pop and funk", 4], ["Fills", 12]], groups
            corner = page.evaluate("""() => {
              const name = document.querySelector('.model-name span'), model = document.querySelector('.model');
              const mark = name.appendChild(Object.assign(document.createElement('i'), {style: 'display:inline-block;height:0'}));
              const baseline = mark.getBoundingClientRect().bottom; mark.remove();
              const box = document.querySelector('.pattern-corner').getBoundingClientRect(), panel = model.getBoundingClientRect();
              const accent = document.querySelector('[data-instrument="0"]').getBoundingClientRect();
              const line = panel.bottom - parseFloat(getComputedStyle(model).borderBottomWidth);
              return {bottom: box.bottom - baseline, inset: box.left - panel.left, gap: line - baseline,
                      underAccent: box.top > accent.bottom && box.left >= accent.left && box.left < accent.right}; }""")
            assert abs(corner["bottom"]) <= 1 and abs(corner["inset"] - corner["gap"]) <= 1 and corner["underAccent"], corner
            row = """r => [...document.querySelectorAll(`#full-grid .full-cell[data-row="${r}"]`)]
              .map(c => c.getAttribute('aria-pressed') === 'true' ? 'x' : '.').join('')"""
            pressed = "id => document.querySelector(id).getAttribute('aria-pressed') === 'true'"
            page.locator("#pattern").select_option(label="07 · Boom bap")
            page.wait_for_function("document.querySelector('#tempo-read').textContent === '90.0 BPM'")
            page.wait_for_timeout(700)  # two memory reads after the write
            assert page.evaluate(row, 1) == "x.........x....." and page.evaluate(row, 2) == "....x.......x...", page.evaluate(row, 1)
            assert page.locator("#pattern-save").is_disabled()
            page.locator("#full-b").click()
            page.wait_for_function("document.querySelector('#full-what').textContent.includes('variation B')")
            page.wait_for_function(f"({row})(1) === 'x.........x.....'")
            page.locator("#full-a").click()
            page.wait_for_function("document.querySelector('#full-what').textContent.includes('variation A')")
            page.locator("#pattern-next").click()
            assert page.locator("#pattern option:checked").text_content() == "08 · Old school"
            page.wait_for_function(f"({row})(1) === 'x......xx.....x.'")
            for label, bass in [("22 · Slow jam triplets", "x.....x.x..."),  # 8th-note triplets: 12 steps
                                ("13 · Trap", "x.............x." + "....x..........."),  # 32nd notes: two parts
                                ("05 · Electro toms", "x.....x...x.....")]:
                page.locator("#pattern").select_option(label=label)
                page.wait_for_timeout(700)
                assert page.evaluate(row, 1) == bass, (label, page.evaluate(row, 1))
            page.locator("#pattern").select_option(label="32 · Son clave 3-2")
            page.wait_for_function(f"['#alt-lc', '#alt-hc', '#alt-cl', '#alt-ma'].every({pressed})")
            page.locator("#pattern").select_option(label="05 · Electro toms")  # tom rows: the tom switches go back
            page.wait_for_function(f"!['#alt-lc', '#alt-mc'].some({pressed})")
            page.locator("#pattern").select_option(label="07 · Boom bap")
            page.wait_for_timeout(700)
            page.locator('#full-grid .full-cell[data-row="1"][data-part="0"][data-step="4"]').click()
            page.wait_for_function("!document.querySelector('#pattern-save').disabled")
            page.locator("#pattern-save").click()
            assert page.locator("#save-title").text_content() == "Save pattern preset"
            page.locator("#save-name").fill("My groove")
            page.locator("#save-dialog button[value=save]").click()
            assert page.evaluate("[...document.querySelectorAll('#pattern optgroup')][0].label") == "User presets"
            assert page.locator("#pattern option:checked").text_content() == "U01 · My groove"
            assert page.locator("#pattern-save").is_disabled()
            page.reload()
            page.locator("#power").wait_for()
            assert page.locator("#pattern option:checked").text_content() == "U01 · My groove"
            assert page.locator("#power").get_attribute("aria-pressed") == "false"
            page.locator("#pattern").select_option(label="07 · Boom bap")
            page.wait_for_function(f"({row})(1) === 'x.........x.....'")
            page.locator("#pattern").select_option(label="U01 · My groove")
            page.wait_for_function(f"({row})(1) === 'x...x.....x.....'")
            page.locator("#power").click()
            page.wait_for_function("document.querySelector('#power').getAttribute('aria-pressed') === 'true'")
            page.wait_for_timeout(1100)  # the board boots with the memory and the grid reads it from the board
            assert page.evaluate(row, 1) == "x...x.....x.....", page.evaluate(row, 1)

            # A factory pattern brings its style's sound preset (human request 2026-12-10): the chosen one stays when it
            # has the pattern's style, else the style's first preset replaces it. After a knob change defuss-shadcn's
            # alert dialog asks first and Escape does not close it; "Keep my sound" keeps the sound for the next
            # patterns until a sound preset is chosen, "Use …" replaces it.
            kit = "document.querySelector('#kit option:checked').textContent"
            confirm = page.locator("#sound-confirm")
            asking = "document.querySelector('#sound-confirm').open"  # it fades out for 0.2 s after closing
            def choose(label):
                page.locator("#pattern").select_option(label=label)
                page.wait_for_function("n => document.querySelector('#status').textContent.endsWith(`plays ${n}.`)", arg=label.split(" · ")[1])
            assert page.evaluate(kit) == "Long boom"  # Boom bap, a hip-hop pattern, chose the first hip-hop preset
            choose("13 · Trap")
            assert page.evaluate(kit) == "Trap long kick" and not page.evaluate(asking)
            turn = """() => { const i = document.querySelector('#control-bdTone'); i.value = 0.64;
              i.dispatchEvent(new Event('input', {bubbles: true})); }"""
            page.evaluate(turn)
            choose("07 · Boom bap")
            confirm.wait_for(state="visible")
            assert "“Long boom”" in confirm.text_content() and "“Trap long kick”" in confirm.text_content(), confirm.text_content()
            page.keyboard.press("Escape")
            assert page.evaluate(asking)
            page.get_by_role("button", name="Keep my sound", exact=True).click()
            assert not page.evaluate(asking) and page.evaluate(kit) == "Trap long kick" and page.evaluate(dial, "bdTone") == 0.64
            choose("05 · Electro toms")  # kept: no question, no new sound
            assert not page.evaluate(asking) and page.evaluate(kit) == "Trap long kick"
            page.locator("#kit").select_option(label="Long boom")
            page.evaluate(turn)
            choose("13 · Trap")
            confirm.wait_for(state="visible")
            page.get_by_role("button", name="Use Trap long kick", exact=True).click()
            assert not page.evaluate(asking) and page.evaluate(kit) == "Trap long kick" and page.locator("#kit-save").is_disabled()
            choose("32 · Son clave 3-2")  # unchanged knobs: the Latin preset without a question
            assert not page.evaluate(asking) and page.evaluate(kit) == "Conga set"

            # MIDI in, the default MIDI mode: General MIDI drum notes on any channel play the voices. A conga note sets
            # its channel's selector switch on the panel, and the tom note sets it back.
            page.locator("#midi-in").click()
            page.wait_for_function("document.querySelector('#midi-in .midi-state').textContent === 'Test pads'")
            page.wait_for_function("document.querySelector('#power').getAttribute('aria-pressed') === 'true'")
            page.evaluate("""() => { window.sounded = [];
              new MutationObserver(m => m.forEach(r => r.target.classList.contains('sounding') && sounded.push(+r.target.dataset.instrument)))
                .observe(document.querySelector('.voice-bank'), {attributes: true, attributeFilter: ['class'], subtree: true}); }""")
            page.evaluate("fakeMidi([0x99, 64, 110])")  # low conga
            page.wait_for_function("document.querySelector('#alt-lc').getAttribute('aria-pressed') === 'true'")
            page.evaluate("fakeMidi([0x95, 41, 90]); fakeMidi([0x99, 60, 100]); fakeMidi([0x99, 56, 100])")  # low tom, nothing, cowbell
            page.wait_for_function("document.querySelector('#alt-lc').getAttribute('aria-pressed') === 'false'")
            page.wait_for_function("window.sounded.length === 3")
            assert page.evaluate("window.sounded") == [3, 3, 8], page.evaluate("window.sounded")
            page.set_viewport_size({"width":390, "height":844})
            assert page.locator("#power").is_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.get_by_role("link", name="DM-909", exact=True).first.click()
            page.locator("#dm-start").wait_for()
            assert not errors, errors
            # GitHub Pages sends no COOP/COEP headers: entered directly, the 808 page must still become isolated
            # through the root service worker (../coi.js) and run its live engine.
            plain = subprocess.Popen(["node", str(root / "scripts/serve.mjs"), "docs"], cwd=root,
                                     env={**os.environ, "PORT":"0", "COI":"0"}, stdout=subprocess.PIPE, text=True)
            try:
                bare = browser.new_page()
                bare_errors = []
                bare.on("pageerror", lambda e: bare_errors.append(str(e)))
                bare.goto(plain.stdout.readline().strip() + "dm808/")
                bare.wait_for_function("crossOriginIsolated")
                bare.locator("#run").click()
                bare.wait_for_function("document.querySelector('button[data-step][aria-pressed=true]')")
                assert not bare_errors, bare_errors
                bare.close()
            finally:
                plain.terminate()
                plain.wait(timeout=5)
            result = {"browser":browser.version, "worklet":worklet, "exportFrames":frames, "exportHz":rate,
                      "peak":max(abs(x) for x in pcm)/32768, "ramNibbles":len(saved), "stepEdit":matrix}
            (out / "dm808-browser.json").write_text(json.dumps(result, indent=2) + "\n")
            print(json.dumps(result))
            browser.close()
    finally:
        server.terminate()
        server.wait()

if __name__ == "__main__":
    main()
