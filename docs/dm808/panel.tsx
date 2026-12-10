import { MachineNav, StepButton } from '../shared/controls.js';
import { SoundConfirm } from '../shared/presets.js';
import { bpm, defaults, INITIAL_KNOBS, OPTIONS, STRIP_BITS, STRIPS, type Knob, type PanelSwitch, type Settings, type Strip } from './state.js';

/**
 * A panel dial: defuss-shadcn's knob, as on the 909 page, so it turns by dragging and with the keys, a double click on
 * the dial resets it and a double click on its readout types a value in. Why not the panel's own drawn dials: they
 * rotated the whole cap with its light and shadow, so a turned knob seemed to shift, and they had no readout to type
 * into. Voice knobs and master volume run from 0 to 1 in percent; the tempo knob runs in BPM over the range the fine
 * knob allows, through the page's `dm808-tempo` scale (main.tsx). VERIFIED: tests/docs/dm808.py drags, types and resets
 * dials and checks that the face keeps its place while the tempo turns.
 */
export function Dial({ id, label, title, value, style = '', fine = 0.5 }: {
  id: Knob | 'tempo' | 'fine'; label: string; title: string; value: number; style?: string; fine?: number;
}) {
  const tempo = id === 'tempo', start = defaults();
  const fallback = tempo ? 120 : id === 'fine' ? start.fine : INITIAL_KNOBS[id];
  return <div class={'knob dial ' + style} title={title} data-ticks="11" data-default={String(fallback)}
    {...(tempo ? {'data-scale':'dm808-tempo', 'data-format':'number', 'data-unit':'BPM', 'data-decimals':'1'} : {'data-format':'percent'})}>
    <input class="knob-input" type="range" id={'control-' + id} data-dial={id} aria-label={title}
      min={tempo ? String(bpm(0, fine)) : '0'} max={tempo ? String(bpm(1, fine)) : '1'} step={tempo ? 'any' : '0.01'}
      value={String(tempo ? bpm(value, fine) : value)} />
    <label class="knob-label dial-label" for={'control-' + id}>{label}</label>
    <output class="knob-value" {...(tempo ? {id:'tempo-read'} : {})} for={'control-' + id}>
      {tempo ? bpm(value, fine).toFixed(1) + ' BPM' : Math.round(value * 100) + '%'}</output>
  </div>;
}

export function optionLabel(id: PanelSwitch, index: number, mode: number) {
  return id === 'instrument' && mode >= 4 ? `Track ${index+1}` : OPTIONS[id][index];
}
/** A rotary switch is a stepped knob (one mark per position) over a select that names the position: the knob turns
 * like the dials, the select picks a position by name. Its knob writes the position's name for assistive technology
 * through a `dm808-<switch>` format (main.tsx). */
function ControlSelect({ id, label, settings, rotary = false }: {
  id: PanelSwitch; label: string; settings: Settings; rotary?: boolean;
}) {
  const options = OPTIONS[id], value = settings.panel[id];
  const caption = id === 'instrument' && settings.panel.mode >= 4 ? 'Rhythm track' : label;
  const select = <select id={'switch-' + id} data-selector={id} aria-label={caption} value={String(value)}>
    {options.map((_, i) => <option value={i} selected={i === value}>{optionLabel(id,i,settings.panel.mode)}</option>)}
  </select>;
  if (!rotary) return <label class="selector"><span id={'label-' + id} class="selector-label">{caption}</span>{select}</label>;
  return <div class="selector rotary-selector">
    <div class="knob selector-knob" data-ticks="" data-format={'dm808-' + id} data-default={String(defaults().panel[id])}>
      <input class="knob-input" type="range" id={'turn-' + id} data-turn={id} aria-label={caption}
        min="0" max={String(options.length - 1)} step="1" value={String(value)} />
      <label class="knob-label selector-label" id={'label-' + id} for={'turn-' + id}>{caption}</label>
    </div>
    {select}
  </div>;
}
function Program({ settings: s }: { settings: Settings }) {
  return <section class="program" aria-label="Programming and tempo">
    <div class="selector-pair">
      <ControlSelect id="mode" label="Mode" settings={s} rotary />
      <ControlSelect id="instrument" label="Instrument select" settings={s} rotary />
    </div>
    <div class="utility-pair">
      <div class="clear-column"><button type="button" class="clear-key" id="clear" aria-label="Clear" title="Clear · hold with a step to set the part length"></button><span>Clear</span></div>
      <ControlSelect id="autoFill" label="Auto fill in" settings={s} rotary />
    </div>
    <div class="tempo-row">
      <Dial id="tempo" label="Tempo" title="Tempo" value={s.tempo} fine={s.fine} style="tempo-pot" />
      <Dial id="fine" label="Fine" title="Tempo fine" value={s.fine} style="fine-pot" />
    </div>
  </section>;
}
function VoiceStrip({ strip: v, idx, settings: s }: {strip: Strip; idx: number; settings: Settings}) {
  const alt = v.alternative;
  const title = (suffix:string) => v.name + ' ' + suffix.toLowerCase();
  return <div class="voice-strip" role="group" aria-label={v.name}>
    <Dial id={v.level} label="Level" title={title('level')} value={s.knobs[v.level]} style="voice-level" />
    <div class="voice-mod middle">{v.second && <Dial id={v.second[1]} label={v.second[0]} title={title(v.second[0])} value={s.knobs[v.second[1]]} />}</div>
    <div class="voice-mod low">{v.third && <Dial id={v.third[1]} label={v.third[0]} title={title(v.third[0])} value={s.knobs[v.third[1]]} />}</div>
    {alt && <button class="voice-toggle" id={'alt-' + alt[1]} type="button" data-alt={alt[1]}
      aria-label={v.name + ' / ' + alt[0]} aria-pressed={String(s.switches[alt[1]])}>
      <span class="alt-caption">{alt[0]}</span><span class="slide-track" aria-hidden="true"><i></i></span>
    </button>}
    <button class="voice-plate" data-instrument={idx} type="button" title={v.voice ? 'Select and audition ' + v.name : 'Select the accent lane'}
      aria-label={v.voice ? 'Audition ' + v.name : 'Select accent'} aria-pressed={String(s.panel.instrument===idx)}>
      {v.name}
    </button>
  </div>;
}
function Sequencer({ settings }: { settings: Settings }) {
  return <section class="sequencer" aria-label="Rhythm sequencer">
    <div class="key-block basic">
      <ControlSelect id="variation" label="Basic variation" settings={settings} />
      <div class="small-leds"><i id="led-16" class="lamp"></i><span>A</span><i id="led-17" class="lamp"></i><span>B</span></div>
      <button id="run" type="button" aria-label="Start / Stop" aria-pressed="false" class="ivory-key play-key"><span>Start</span><span>Stop</span></button>
    </div>
    <div class="step-bank">
      <div class="scale-chart">
        <ControlSelect id="prescale" label="Pre-scale" settings={settings} />
        <div class="timing-guide" aria-hidden="true">{[3,6,4,8].map((span,row) =>
          <div class={'timing-row division-' + row}>
            {Array.from({length:Math.ceil(16/span)},(_,i) => {
              const count = Math.min(span,16-i*span);
              return <span class={'note-group' + (count===1 ? ' single' : '')} style={'--notes:' + count + ';flex:' + count}>
                {Array.from({length:count}, () => <i class="timing-note" />)}
              </span>;
            })}
          </div>)}</div>
      </div>
      <div class="key-row">{Array.from({length:16}, (_,index) => <div class="step-cell">
        <span class="step-number">{index+1}</span>
        <StepButton id={'dm808-step-' + index} index={index} active={false} className="step-key" label={'Step ' + (index + 1)}>
          {[<span class="key-led" aria-hidden="true"></span>]}
        </StepButton>
        <span class="rhythm-number">{index < 12 ? index + 1 : index - 11}</span>
      </div>)}</div>
      <div class="bank-legend"><span>Basic rhythm</span><span>Intro / fill in</span></div>
    </div>
    <div class="key-block fill">
      <ControlSelect id="ifB" label="I/F variation" settings={settings} />
      <div class="part-leds"><span><i id="led-18" class="lamp"></i> 1st part</span><span><i id="led-19" class="lamp"></i> 2nd part</span></div>
      <button id="fill" type="button" class="ivory-key tap-key" aria-label="Tap / Fill in" title="Tap / fill in">Tap</button>
    </div>
  </section>;
}
export interface FullView { slot: number; variation: number; parts: number[][]; names: string[]; editable: boolean; prescale?: number }
/** The Full Pattern grid: one row per strip, the 1st part's steps, then the 2nd part's when it is switched on. */
export function FullGrid({ view }: { view?: FullView }) {
  if (!view) return <p class="full-note">Switch the power on once to read the rhythm memory.</p>;
  return <div class="full-rows" style={'--steps:' + (view.parts[0].length + view.parts[1].length)}>
    <span class="full-corner"></span>
    {view.parts.flatMap((steps, part) => steps.map((_, step) =>
      <span class={'full-head' + (step === 0 && part ? ' part-start' : '')}>{step === 0 ? (part ? '2nd ' : '1st ') : ''}{step + 1}</span>))}
    {STRIP_BITS.map((bit, row) => [<span class="full-name">{view.names[row]}</span>,
      ...view.parts.flatMap((steps, part) => steps.map((mask, step) =>
        <button type="button" class={'full-cell' + (step === 0 && part ? ' part-start' : '')} data-row={row} data-part={part}
          data-step={step} data-quarter={step >> 2} aria-pressed={String(!!(mask & (1 << bit)))} disabled={!view.editable}
          aria-label={`${view.names[row]}, ${part ? '2nd' : '1st'} part step ${step + 1}`}></button>))])}
  </div>;
}
function FullPattern() {
  return <section class="full-pattern" aria-labelledby="full-title">
    <header><h2 id="full-title">Full Pattern</h2>
      <p id="full-what">Every instrument of the selected rhythm at once. A click sets or clears a step in the rhythm memory.</p>
      <div class="full-variation" role="group" aria-label="Variation shown">
        <button type="button" id="full-a" aria-pressed="true">A</button><button type="button" id="full-b" aria-pressed="false">B</button>
      </div></header>
    <div class="full-grid" id="full-grid"><FullGrid /></div>
  </section>;
}
function Tools() {
  return <div class="tools">
    <output id="status" role="status" aria-live="polite">Ready. Start plays the selected rhythm.</output>
    <button id="midi-in" class="midi-in" type="button" aria-pressed="false"
      title="Play the voices from MIDI: General MIDI drum notes on any channel, from pads or a DAW">MIDI in · <span class="midi-state">off</span></button>
    <details><summary>Memory &amp; firmware</summary><div class="drawer memory-tools">
      <div><h2>Rhythm memory</h2><p>Download or restore all patterns and tracks.</p><div class="actions">
        <button id="save-ram" type="button">Save memory</button>
        <label class="file-button">Load memory<input type="file" id="ram-file" accept=".bin,.ram,application/octet-stream" /></label>
      </div></div>
      <div><h2>Controller ROM</h2><p id="firmware-name">Built-in open firmware</p><div class="actions">
        <label class="file-button">Load ROM<input type="file" id="rom-file" accept=".bin,.rom,.ic4,application/octet-stream" /></label>
        <button id="use-free" type="button" disabled>Use open firmware</button>
      </div></div>
    </div></details>
    <details><summary>Render WAV</summary><div class="drawer export-tools">
      <label>Duration <select id="render-beats">{[4,8,16,32].map(n=><option value={n}>{n} beats</option>)}</select></label>
      <button id="render" type="button">Render from start</button>
      <a id="download" download="dm808.wav" hidden>Download WAV</a>
      <output id="export-status" aria-live="polite"></output>
    </div></details>
    <details><summary>Samples</summary><div class="drawer samples-tools">
      <p>Drop a WAV file on a voice's name plate to play it in place of the circuit, from the sequencer, clicks and MIDI, and in rendered WAVs. It stays on this device.</p>
      <p id="sample-none">No voice plays a sample.</p><div id="sample-list" class="actions"></div>
    </div></details>
    <details><summary>Playing guide</summary><div class="drawer guide">
      <p><b>Patterns.</b> The pattern presets left of the model name write a groove or fill into the rhythm Full Pattern shows, in both variations, and set its tempo. Save keeps the rhythm shown, with the tempo, as your own preset.</p>
      <p><b>Play.</b> Use Manual play, choose a rhythm with keys 1–12, then Start. Keys 13–16 choose a fill. Tap queues it. A/B alternates the two variations.</p>
      <p><b>Write.</b> Select a rhythm while stopped. Set Mode to Write · 1st part and press Start. Choose an instrument, then press a step to toggle it. Hold Clear and a step to set the length. Use 2nd part to extend the pattern. Press Clear while running to latch the selected pre-scale.</p>
      <p><b>Track.</b> Use Track compose and choose a track with the instrument selector. Clear it while stopped, then Start and choose a rhythm for each measure. Stop sets the end. Use Track play to hear the sequence.</p>
      <p><b>Controls.</b> Click a voice name to hear it. Drag a dial up or right, or focus it and use the arrow keys. Double-click restores its default. Space starts or stops. 1–8 and Q–I press the 16 step keys. Return taps. Backspace holds Clear.</p>
    </div></details><a id="memory-download" hidden download="dm808-memory.bin"></a>
  </div>;
}
/** The pattern preset chooser, in the corner left of the model name and under the Accent strip: its bottom sits on the
 * name's baseline, inset from the left by the name's gap to the orange line (panel.css). VERIFIED: tests/docs/dm808.py
 * measures both within 1 px. */
function PatternPresets() {
  return <div class="pattern-corner"><div class="presets" role="group" aria-label="Pattern preset">
    <button type="button" class="plate-key" id="pattern-prev" aria-label="Previous pattern preset">‹</button>
    <select id="pattern" aria-label="Pattern preset"></select>
    <button type="button" class="plate-key" id="pattern-next" aria-label="Next pattern preset">›</button>
    <button type="button" class="plate-key" id="pattern-save" aria-label="Save pattern preset"
      title="Save the rhythm Full Pattern shows, with the tempo, as a pattern preset" disabled>Save</button>
  </div></div>;
}
export function Panel({settings:s}:{settings:Settings}) {
  return <main class="page">
    <header class="sitebar"><a href="../" class="wordmark">defuss<span> / drum machines</span></a>
      <MachineNav active="808" href808="./" href909="../" />
    </header>
    <section class="chassis" aria-labelledby="model">
      <div class="case-screw s1" aria-hidden="true"></div><div class="case-screw s2" aria-hidden="true"></div>
      <div class="case-screw s3" aria-hidden="true"></div><div class="case-screw s4" aria-hidden="true"></div>
      <div class="surface">
        <div class="crown">
          <button type="button" id="power" class="power" aria-label="Power" aria-pressed="false" title="Power on / off">
            <span>Power</span><i class="rocker"></i><i class="onlamp"></i>
          </button>
          <div class="presets" role="group" aria-label="Sound preset">
            <button type="button" class="plate-key" id="kit-prev" aria-label="Previous sound preset">‹</button>
            <select id="kit" aria-label="Sound preset"></select>
            <button type="button" class="plate-key" id="kit-next" aria-label="Next sound preset">›</button>
            <button type="button" class="plate-key" id="kit-save" aria-label="Save sound preset"
              title="Save the knob settings as a sound preset" disabled>Save</button>
          </div>
          <div class="badge" aria-label="defuss">defuss</div>
        </div>
        <div class="upper"><Program settings={s} /><div class="voicing">
          <div class="voice-bank">{STRIPS.map((strip,idx)=><VoiceStrip strip={strip} idx={idx} settings={s} />)}</div>
          <div class="signature"><div class="model"><PatternPresets /><div class="model-name"><span>Rhythm Composer</span><h1 id="model">DM-808</h1></div></div>
            <Dial id="volume" label="Master volume" title="Master volume" value={s.knobs.volume} style="master-pot" /></div>
        </div></div>
        <Sequencer settings={s}/>
      </div>
    </section>
    <FullPattern />
    <Tools />
    <dialog id="save-dialog" class="save-dialog" aria-labelledby="save-title"><form method="dialog">
      <h2 id="save-title">Save sound preset</h2>
      <p>It goes to User presets at the top of the list and stays on this device. A name already among your presets is replaced.</p>
      <label>Name <input id="save-name" required maxlength="40" autocomplete="off" /></label>
      <div class="actions"><button value="cancel" formnovalidate>Cancel</button><button value="save">Save</button></div>
    </form></dialog>
    <SoundConfirm />
  </main>;
}
