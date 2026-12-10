import { StepButton } from "../shared/controls";
import { ROWS, VOICES, STEPS, type Knob } from "./voices";

const steps = Array.from({ length: STEPS }, (_, i) => i);

function Led() {
  return <span class="dm-led" aria-hidden="true" />;
}

function Dial({ knob: [id, label, value] }: { knob: Knob }) {
  const input = `k-${id}`;
  return <div class="knob" data-size="sm" data-format="percent" data-default={value}>
    <input class="knob-input" type="range" id={input} data-knob={id} min="0" max="1" step="0.01" value={value} />
    <label class="knob-label" for={input}>{label}</label>
    <output class="knob-value" for={input} />
  </div>;
}

export function Voices() {
  return <>{VOICES.map(({ name, rows, knobs }) => <div class="dm-voice">
    <div class="dm-voice-knobs">{knobs.map(knob => <Dial knob={knob} />)}</div>
    <div class="dm-voice-foot"><span class="dm-voice-name">{name}</span>
      <span class="dm-pads">{rows.map(row => <button class="dm-pad" type="button" data-row={row}
        aria-label={`Play ${ROWS[row].name}`}><Led />{ROWS[row].short}</button>)}</span>
    </div>
  </div>)}</>;
}

export function Instruments() {
  return <>{ROWS.map(({ name, short }, i) => <button class="toggle dm-inst-key" type="button"
    data-row={i} aria-pressed={String(i === 0)}><Led /><b>{short}</b><small>{name}</small></button>)}</>;
}

export function Steps() {
  return <>{steps.map(index => <StepButton className="toggle dm-key" index={index} active={false}>
    <Led /><span class="dm-key-cap" /><span class="dm-key-n">{index + 1}</span>
  </StepButton>)}</>;
}

export function PatternGrid() {
  return <><span /><span class="dm-grid-head">
    {steps.map(i => <span class={i % 4 === 0 ? "dm-beat" : undefined}>{i + 1}</span>)}
  </span>{ROWS.map(({ name }, row) => <><span class="dm-grid-name">{name}</span>
    <div class="toggle-group dm-grid-row" data-type="multiple" data-size="xs" role="group" aria-label={`${name} steps`}>
      {steps.map(i => <button class="toggle dm-cell" type="button" data-row={row} data-step={i}
        aria-pressed="false" aria-label={`${name} step ${i + 1}`} />)}
    </div></>)}</>;
}
