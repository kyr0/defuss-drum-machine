import { MachineNav } from "../shared/controls";
import { SoundConfirm } from "../shared/presets";
import { Voices, Instruments, Steps, PatternGrid } from "./sequencer";

// Lucide paths (ISC, vendor/licenses/lucide.txt) shared by the panel and dialogs.
function Icons() {
  return (
    <svg class="dm-sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <symbol id="i-play" viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21 6 3" /></symbol>
      <symbol id="i-restart" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></symbol>
      <symbol id="i-pause" viewBox="0 0 24 24"><rect x="14" y="4" width="4" height="16" rx="1" /><rect x="6" y="4" width="4" height="16" rx="1" /></symbol>
      <symbol id="i-clear" viewBox="0 0 24 24"><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></symbol>
      <symbol id="i-mic" viewBox="0 0 24 24"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" x2="12" y1="19" y2="22" /></symbol>
      <symbol id="i-piano" viewBox="0 0 24 24"><path d="M18.5 8c-1.4 0-2.6-.8-3.2-2A6.87 6.87 0 0 0 2 9v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8.5C22 9.6 20.4 8 18.5 8" /><path d="M2 14h20" /><path d="M6 14v4" /><path d="M10 14v4" /><path d="M14 14v4" /><path d="M18 14v4" /></symbol>
      <symbol id="i-save" viewBox="0 0 24 24"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" /><path d="M7 3v4a1 1 0 0 0 1 1h7" /></symbol>
      <symbol id="i-x" viewBox="0 0 24 24"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></symbol>
      <symbol id="i-keyboard" viewBox="0 0 24 24"><path d="M10 8h.01" /><path d="M12 12h.01" /><path d="M14 8h.01" /><path d="M16 12h.01" /><path d="M18 8h.01" /><path d="M6 8h.01" /><path d="M7 16h10" /><path d="M8 12h.01" /><rect width="20" height="16" x="2" y="4" rx="2" /></symbol>
      <symbol id="i-rec" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /></symbol>
      <symbol id="i-check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></symbol>
      <symbol id="i-wave" viewBox="0 0 24 24"><path d="M2 10v3" /><path d="M6 6v11" /><path d="M10 3v18" /><path d="M14 8v7" /><path d="M18 5v13" /><path d="M22 10v3" /></symbol>
      <symbol id="i-download" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" /></symbol>
      <symbol id="i-left" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></symbol>
      <symbol id="i-right" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6" /></symbol>
      <symbol id="i-upload" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" x2="12" y1="3" y2="15" /></symbol>
    </svg>
  );
}

function Introduction() {
  return (
    <header class="dm-intro">
      <p class="dm-eyebrow">defuss · DM-909</p>
      <h1>The 909 circuit and re-recorded samples, <em>right in your browser</em>.</h1>
      <p class="dm-lede">The seven analog voices are their circuits, solved sample by sample in WebAssembly. The hi-hats and cymbals play a 1995 recording of a real 909, or their original sample ROMs through the emulated DAC once you load them. Pick a sound preset and one of 176 patterns, program the 16 step keys, or press Record and play it in from a MIDI keyboard or by tapping on your desk.</p>
    </header>
  );
}

function Instrument() {
  return (
    <section class="dm-machine" aria-label="Drum machine">
        <div class="dm-plate">
          <div class="dm-badge-row">
            <span class="dm-wordmark">defuss<b>DM-909</b></span>
            <div class="dm-kitsel" role="group" aria-label="Sound preset">
              <button class="dm-plate-key" type="button" id="dm-kit-prev" aria-label="Previous sound preset"><svg class="i" aria-hidden="true"><use href="#i-left" /></svg></button>
              <select class="select dm-kit" data-size="sm" id="dm-kit" aria-label="Sound preset"></select>
              <button class="dm-plate-key" type="button" id="dm-kit-next" aria-label="Next sound preset"><svg class="i" aria-hidden="true"><use href="#i-right" /></svg></button>
              <button class="dm-plate-key" type="button" id="dm-kit-save" aria-label="Save sound preset" title="Save the knob settings as a sound preset" disabled><svg class="i" aria-hidden="true"><use href="#i-save" /></svg></button>
            </div>
            <span class="dm-model">Drum Machine 909</span>
          </div>
          <div class="dm-voices" id="dm-voices"><Voices /></div>
        </div>

        <div class="dm-deck">
          <div class="dm-master">
            <div class="knob" data-size="lg" data-format="percent" data-default="0.7"><input class="knob-input" type="range" id="dm-volume" data-knob="volume" min="0" max="1" step="0.01" value="0.7" /><label class="knob-label" for="dm-volume">Volume</label><output class="knob-value" for="dm-volume">70%</output></div>
            <div class="knob dm-tempo" data-format="number" data-unit="BPM" data-decimals="1" data-default="128"><input class="knob-input" type="range" id="dm-tempo" min="40" max="240" step="0.01" value="128" /><label class="knob-label" for="dm-tempo">Tempo</label><output class="knob-value" for="dm-tempo">128.0 BPM</output></div>
            <div class="tacho dm-vu" data-size="sm" id="dm-out" data-format="number" data-unit="dBFS" data-decimals="0" data-ticks="7" data-rest="-60" data-sweep="100" data-needle="smooth"><span class="tacho-label">Out</span><meter class="tacho-meter" min="-60" max="0" low="-18" high="-3" optimum="-30" value="-60" aria-label="Output level">-60</meter><output class="tacho-value"></output></div>
          </div>

          <div class="dm-display" role="status" aria-live="off">
            <div class="dm-lcd">
              <span class="dm-lcd-cell"><small>pattern</small><b id="dm-lcd-pat">001</b></span>
              <span class="dm-lcd-cell"><small>tempo</small><b id="dm-lcd-tempo">128.0</b></span>
              <span class="dm-lcd-cell"><small>step</small><b id="dm-lcd-step">--</b></span>
              <span class="dm-lcd-cell dm-lcd-wide"><small>instrument</small><b id="dm-lcd-inst">Bass drum</b></span>
            </div>
            <p class="dm-lcd-line" id="dm-engine">audio off · press start or space</p>
          </div>

          <div class="dm-transport">
            <div class="dm-startcell">
              <button class="btn dm-start" type="button" id="dm-start" title="Start or pause (Space)" aria-keyshortcuts="Space"><span class="dm-led" aria-hidden="true"></span><svg class="i" aria-hidden="true"><use href="#i-play" /></svg> <span class="dm-start-label">Start</span></button>
              <button class="btn dm-start" type="button" id="dm-restart" aria-label="Restart from step 1" title="Restart from step 1" hidden><svg class="i" aria-hidden="true"><use href="#i-restart" /></svg></button>
            </div>
            <button class="btn" data-variant="secondary" type="button" id="dm-clear" title="Clear the selected instrument's 16 steps"><svg class="i" aria-hidden="true"><use href="#i-clear" /></svg> Clear</button>
            <button class="btn dm-rec" data-variant="secondary" type="button" id="dm-rec" aria-pressed="false" title="Record from MIDI or by tapping: every hit is added to its step while the pattern plays"><span class="dm-led" aria-hidden="true"></span><svg class="i" aria-hidden="true"><use href="#i-mic" /></svg> Record</button>
            <button class="btn" data-variant="secondary" type="button" id="dm-pat-save" title="Save the pattern and its tempo under a name" disabled><svg class="i" aria-hidden="true"><use href="#i-save" /></svg> Save</button>
            <div class="dm-patsel" role="group" aria-label="Pattern select">
              <button class="btn" data-variant="outline" data-size="icon" type="button" id="dm-pat-prev" aria-label="Previous pattern"><svg class="i" aria-hidden="true"><use href="#i-left" /></svg></button>
              <select class="select" data-size="sm" id="dm-pat" aria-label="Pattern"></select>
              <button class="btn" data-variant="outline" data-size="icon" type="button" id="dm-pat-next" aria-label="Next pattern"><svg class="i" aria-hidden="true"><use href="#i-right" /></svg></button>
            </div>
          </div>

          <div class="dm-select-wrap">
            <span class="dm-section-label" id="dm-inst-label">Instrument select</span>
            <div class="toggle-group dm-inst" id="dm-inst" data-type="single" role="group" aria-labelledby="dm-inst-label"><Instruments /></div>
          </div>
          <div class="dm-keys-wrap">
            <span class="dm-section-label" id="dm-keys-label">Steps · <span id="dm-keys-for">Bass drum</span></span>
            <div class="toggle-group dm-keys" id="dm-keys" data-type="multiple" role="group" aria-labelledby="dm-keys-label"><Steps /></div>
          </div>
        </div>
      </section>
  );
}

function PatternAndSound() {
  return (
    <section class="dm-cards">
        <article class="card dm-card dm-pattern" aria-labelledby="dm-pattern-title">
          <header class="card-header">
            <div>
              <h2 class="card-title" id="dm-pattern-title">Full Pattern</h2>
              <p class="card-description">All instrument patterns in one view.</p>
            </div>
          </header>
          <div class="card-content"><div class="dm-grid" id="dm-grid"><PatternGrid /></div></div>
        </article>

        <article class="card dm-card dm-sound" aria-labelledby="dm-sound-title">
          <header class="card-header">
            <h2 class="card-title" id="dm-sound-title">Sound and export</h2>
            <p class="card-description" id="dm-rom-status">The seven analog voices are emulated circuits. The hi-hats, crash and ride play a 1995 recording of a real 909 until you load the original ROMs; loaded ROMs stay on this device and run through the emulated circuits. Drop a WAV file on an instrument key or pad to play it instead; it stays on this device too.</p>
          </header>
          <div class="card-content dm-sound-body">
            <div class="dm-field"><label class="label" for="dm-quality">Circuit rate</label><select class="select" data-size="sm" id="dm-quality"><option value="reference">Reference (2× below 80 kHz)</option><option value="1x">1× (lighter on the CPU)</option></select></div>
            <div class="dm-field"><label class="label" for="dm-latency">Latency</label><select class="select" data-size="sm" id="dm-latency"><option value="512">Lowest · 512 frames</option><option value="1024" selected>Low · 1,024 frames</option><option value="2048">Medium · 2,048 frames</option><option value="4096">Safe · 4,096 frames</option></select></div>
            <label class="btn" data-variant="outline" data-size="sm" for="dm-roms"><svg class="i" aria-hidden="true"><use href="#i-upload" /></svg> Load ROMs or ZIP</label>
            <input class="dm-file" type="file" id="dm-roms" multiple />
            <button class="btn" data-variant="outline" data-size="sm" type="button" id="dm-export"><svg class="i" aria-hidden="true"><use href="#i-download" /></svg> Export bar as WAV</button>
            <button class="btn" data-variant="outline" data-size="sm" type="button" id="dm-midi-in" aria-pressed="false" title="Play the instruments from MIDI: General MIDI drum notes on any channel, from pads or a DAW"><svg class="i" aria-hidden="true"><use href="#i-piano" /></svg> MIDI in · <span class="dm-midi-state">off</span></button>
          </div>
          <div class="dm-samples" id="dm-samples" aria-label="Dropped samples"></div>
          <footer class="card-footer"><output class="dm-status" id="dm-message" aria-live="polite"></output></footer>
        </article>
      </section>
  );
}

function SaveDialog() {
  return (
    <dialog class="dm-dialog" id="dm-save-dialog" aria-labelledby="dm-save-title">
      <form method="dialog" class="card dm-card">
        <button class="btn dm-dialog-close" data-variant="ghost" data-size="icon" value="cancel" formnovalidate aria-label="Close"><svg class="i" aria-hidden="true"><use href="#i-x" /></svg></button>
        <header class="card-header">
          <h2 class="card-title" id="dm-save-title"><svg class="i" aria-hidden="true"><use href="#i-save" /></svg> <span id="dm-save-what">Save</span></h2>
          <p class="card-description">It goes to User presets at the top of the list and stays on this device. A name already among your presets is replaced.</p>
        </header>
        <div class="card-content">
          <div class="dm-field"><label class="label" for="dm-save-name">Name</label><input class="dm-input" id="dm-save-name" required maxlength="40" autocomplete="off" /></div>
          <div class="dm-buttons dm-end"><button class="btn dm-start" value="save">Save</button></div>
        </div>
      </form>
    </dialog>
  );
}

function RecordDialog() {
  return (
    <dialog class="dm-dialog" id="dm-rec-dialog" aria-labelledby="dm-rec-title">
      <form method="dialog" class="card dm-card">
        <button class="btn dm-dialog-close" data-variant="ghost" data-size="icon" value="cancel" aria-label="Close"><svg class="i" aria-hidden="true"><use href="#i-x" /></svg></button>
        <header class="card-header">
          <h2 class="card-title" id="dm-rec-title"><svg class="i" aria-hidden="true"><use href="#i-mic" /></svg> <span>Record into <span id="dm-rec-inst">Bass drum</span></span></h2>
          <p class="card-description">Set up any inputs, then record: while the pattern plays, every hit is added to the step it was played on. Steps already set stay set.</p>
        </header>
        <div class="card-content">
          <section class="dm-rec-view" id="dm-rec-choose">
            <ul class="dm-sources">
              <li><button class="btn" data-variant="outline" type="button" id="dm-rec-keys"><svg class="i" aria-hidden="true"><use href="#i-keyboard" /></svg> Keyboard</button><output id="dm-src-keys">off</output></li>
              <li><button class="btn" data-variant="outline" type="button" id="dm-rec-midi" disabled><svg class="i" aria-hidden="true"><use href="#i-piano" /></svg> MIDI input</button><output id="dm-perm-midi">asking…</output></li>
              <li><button class="btn" data-variant="outline" type="button" id="dm-rec-tap" disabled><svg class="i" aria-hidden="true"><use href="#i-mic" /></svg> Tap-to-program</button><output id="dm-perm-mic">asking…</output></li>
            </ul>
            <p class="dm-status">Every input you set up stays on: keys and MIDI notes play their instrument, and while recording, all of them write steps.</p>
            <div class="dm-buttons dm-end"><button class="btn dm-start" type="button" data-start disabled>Start recording</button></div>
          </section>
          <section class="dm-rec-view" id="dm-rec-keys-view" hidden>
            <p class="dm-status" id="keys-status" role="status">Each key of the middle row plays one instrument. Try them.</p>
            <div class="dm-keyboard" id="keys-board" role="img" aria-label="Keyboard mapping"></div>
            <div class="dm-buttons">
              <button class="btn" data-variant="ghost" data-size="sm" type="button" data-back>Back</button>
              <button class="btn" data-variant="ghost" data-size="sm" type="button" id="keys-off">Turn off keyboard</button>
              <button class="btn dm-start" type="button" data-start disabled>Start recording</button>
            </div>
          </section>
          <section class="dm-rec-view" id="dm-rec-midi-view" hidden>
            <p class="dm-status" id="midi-status" role="status">Press the lowest key on your keyboard.</p>
            <div class="dm-piano" id="midi-piano" role="img" aria-label="Keyboard mapping"></div>
            <div class="dm-buttons">
              <button class="btn" data-variant="ghost" data-size="sm" type="button" data-back>Back</button>
              <button class="btn" data-variant="outline" data-size="sm" type="button" id="midi-learn" title="Press a new lowest key">Recalibrate</button>
              <button class="btn dm-start" type="button" data-start disabled>Start recording</button>
            </div>
          </section>
          <section class="dm-rec-view" id="dm-rec-tap-view" hidden>
            <div class="dm-field"><label class="label" for="tap-device">Microphone</label><div class="dm-buttons"><select class="select" data-size="sm" id="tap-device"><option value="">System default</option></select><span class="dm-led dm-tapled" id="tap-led" aria-hidden="true"></span><span class="badge" data-variant="outline" id="tap-cal">not calibrated</span></div></div>
            <ol class="dm-flow">
              <li class="dm-stage"><span class="dm-stage-n">1</span><div class="dm-stage-body"><span>Stay quiet while the room is measured.</span><button class="btn" data-variant="outline" data-size="sm" type="button" id="tap-room" disabled>Measure room</button><span class="dm-countdown" id="tap-countdown" role="timer" aria-live="off" hidden><span><b>2.4</b> s</span><i></i></span></div></li>
              <li class="dm-stage"><span class="dm-stage-n">2</span><div class="dm-stage-body"><span>Tap eight single taps on your desk; it waits for each one.</span><button class="btn" data-variant="outline" data-size="sm" type="button" id="tap-learn" disabled>Learn 8 taps</button></div></li>
            </ol>
            <p class="dm-status" id="tap-status" role="status">Opening the microphone…</p>
            <div class="dm-buttons">
              <button class="btn" data-variant="ghost" data-size="sm" type="button" data-back>Back</button>
              <button class="btn" data-variant="ghost" data-size="sm" type="button" id="tap-forget" title="Forget this calibration and measure the room again" disabled>Recalibrate</button>
              <button class="btn dm-start" type="button" data-start disabled>Start recording</button>
            </div>
          </section>
        </div>
      </form>
    </dialog>
  );
}

function Credits() {
  return (
    <footer class="dm-footer">
      <p><b>defuss DM-909</b>, AGPL-3.0-only. The engine ports Lemus <code>ro-drums-909</code> and MAME's uPD7810 core. This page contains no original ROM data. Hi-hat and cymbal recordings: the 909 sample set by Jason Baker, Rob Roy Recordings (1995), free to copy and distribute unchanged and not for profit; the complete set and its notice are served from <a href="./lib/samples/TR909SET.TXT"><code>lib/samples/</code></a>. Built with defuss-shadcn, lucide icons and self-hosted fonts, whose licenses ship in <code>vendor/licenses/</code>.</p>
    </footer>
  );
}

export function Page() {
  return <><Icons /><div class="dm-page">
    <MachineNav active="909" href808="./dm808/" href909="./" />
    <Introduction />
    <main><Instrument /><PatternAndSound /></main>
    <SaveDialog /><RecordDialog /><SoundConfirm /><Credits />
  </div></>;
}
