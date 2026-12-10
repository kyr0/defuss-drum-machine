import type { Command808 } from '../../src/dm808.js';

export type Knob = Extract<Command808, {type: 'knob'}>['knob'];
export type Switch = Extract<Command808, {type: 'switch'}>['name'];
export type Voice = Extract<Command808, {type: 'hit'}>['voice'];
export type PanelSwitch = 'mode' | 'instrument' | 'autoFill' | 'variation' | 'prescale' | 'ifB';
export const OPTIONS = {
  mode: ['Pattern clear', 'Write · 1st part', 'Write · 2nd part', 'Manual play', 'Track play', 'Track compose'],
  instrument: ['Accent', 'Bass drum', 'Snare drum', 'Low tom', 'Mid tom', 'High tom', 'Rim shot', 'Hand clap', 'Cowbell', 'Cymbal', 'Open hi-hat', 'Closed hi-hat'],
  autoFill: ['Manual', '16 measures', '12 measures', '8 measures', '4 measures', '2 measures'],
  variation: ['A', 'A/B', 'B'],
  prescale: ['1 · 8th triplets', '2 · 16th triplets', '3 · 16th notes', '4 · 32nd notes'],
  ifB: ['A', 'B'],
} as const;

export const INITIAL_KNOBS: Record<Knob, number> = {
  accent: .5, bdLevel: .8, bdTone: .5, bdDecay: .5, sdLevel: .8, sdTone: .5, sdSnappy: .5,
  ltLevel: .8, ltTuning: .5, mtLevel: .8, mtTuning: .5, htLevel: .8, htTuning: .5, rsLevel: .8,
  cpLevel: .8, cbLevel: .8, cyLevel: .8, cyTone: .5, cyDecay: .5, ohLevel: .8, ohDecay: .5,
  chLevel: .8, volume: .7,
};
const INITIAL_SWITCHES: Record<Switch, boolean> = {lc:false, mc:false, hc:false, cl:false, ma:false};
const INITIAL_PANEL: Record<PanelSwitch, number> = {mode:3, instrument:1, autoFill:0, variation:0, prescale:2, ifB:0};

export interface Strip {
  short: string;
  voice?: Voice;
  name: string;
  level: Knob;
  second?: readonly [string, Knob];
  third?: readonly [string, Knob];
  alternative?: readonly [string, Switch];
}
export const STRIPS: readonly Strip[] = [
  {short:'AC', name:'Accent', level:'accent'},
  {short:'BD', voice:'bd', name:'Bass drum', level:'bdLevel', second:['Tone','bdTone'], third:['Decay','bdDecay']},
  {short:'SD', voice:'sd', name:'Snare drum', level:'sdLevel', second:['Tone','sdTone'], third:['Snappy','sdSnappy']},
  {short:'LT', voice:'lt', name:'Low tom', level:'ltLevel', second:['Tuning','ltTuning'], alternative:['Low conga','lc']},
  {short:'MT', voice:'mt', name:'Mid tom', level:'mtLevel', second:['Tuning','mtTuning'], alternative:['Mid conga','mc']},
  {short:'HT', voice:'ht', name:'High tom', level:'htLevel', second:['Tuning','htTuning'], alternative:['High conga','hc']},
  {short:'RS', voice:'rs', name:'Rim shot', level:'rsLevel', alternative:['Claves','cl']},
  {short:'CP', voice:'cp', name:'Hand clap', level:'cpLevel', alternative:['Maracas','ma']},
  {short:'CB', voice:'cb', name:'Cowbell', level:'cbLevel'},
  {short:'CY', voice:'cy', name:'Cymbal', level:'cyLevel', second:['Tone','cyTone'], third:['Decay','cyDecay']},
  {short:'OH', voice:'oh', name:'Open hi-hat', level:'ohLevel', third:['Decay','ohDecay']},
  {short:'CH', voice:'ch', name:'Closed hi-hat', level:'chLevel'},
];
/** Mask bit of each panel strip (Accent first, then BD … CH), as in VOICES808 and ACCENT808. */
export const STRIP_BITS = [11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Q13/Q14 tempo network at the nominal TM2 setting, as in the board's TempoClock. */
export function bpm(tempo: number, fine: number): number {
  const base = (x: number, f: number) => {
    const rt = (100000 + 10000 * x * (1 - x)) / 2;
    const rf = 560000 + 50000 * f * (1 - f);
    return (5*x/rt + 5*f/rf - 15/47000) / (1/560 + 1/rt + 1/rf + 1/222500 + 1/47000);
  };
  return 300 * Math.exp((base(tempo, fine) - base(1,1)) / .0257);
}

/** The tempo dial position that gives `target` BPM with the fine dial at `fine`, by bisection over bpm(), which rises
 * with the dial. VERIFIED: tests/docs/dm808.py reads 90.0 BPM after choosing a 90 BPM pattern preset. */
export function tempoFor(target: number, fine: number): number {
  let lo=0, hi=1;
  for (let i=0; i<24; i++) {
    const mid=(lo+hi)/2;
    if (bpm(mid,fine) < target) lo=mid;
    else hi=mid;
  }
  return (lo+hi)/2;
}
export interface Settings {
  knobs: Record<Knob,number>;
  switches: Record<Switch,boolean>;
  panel: Record<PanelSwitch,number>;
  tempo: number;
  fine: number;
  basic: number;
  fillSlot: number;
  editSlot: number;
  /** The chosen sound preset: its name, prefixed with "user:" for one of the player's own. */
  kit: string;
  /** The chosen pattern preset, named the same way. */
  pattern: string;
}
export function defaults(): Settings {
  return {knobs:{...INITIAL_KNOBS}, switches:{...INITIAL_SWITCHES}, panel:{...INITIAL_PANEL},
    tempo:tempoFor(120,.5), fine:.5, basic:2, fillSlot:12, editSlot:2, kit:'Power-on', pattern:''};
}
export function readSettings(value: unknown): Settings {
  const result=defaults();
  if (!value || typeof value !== 'object') return result;
  const raw=value as Partial<Settings>;
  const within = (value: unknown, min: number, max: number, integer = false): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value>=min && value<=max && (!integer || Number.isInteger(value));
  for (const id of Object.keys(result.knobs) as Knob[]) {
    const v=raw.knobs?.[id]; if (within(v,0,1)) result.knobs[id]=v;
  }
  for (const id of Object.keys(result.switches) as Switch[]) {
    const v=raw.switches?.[id]; if (typeof v==='boolean') result.switches[id]=v;
  }
  for (const id of Object.keys(OPTIONS) as PanelSwitch[]) {
    const v=raw.panel?.[id]; if (within(v,0,OPTIONS[id].length-1,true)) result.panel[id]=v;
  }
  for (const key of ['tempo','fine'] as const) if (within(raw[key],0,1)) result[key]=raw[key]!;
  if (within(raw.basic,0,11,true)) result.basic=raw.basic;
  if (within(raw.fillSlot,12,15,true)) result.fillSlot=raw.fillSlot;
  result.editSlot = within(raw.editSlot,0,15,true) ? raw.editSlot : result.basic;
  if (typeof raw.kit === 'string') result.kit = raw.kit;
  if (typeof raw.pattern === 'string') result.pattern = raw.pattern;
  return result;
}

export function controlCommands(s: Settings): Command808[] {
  return [
    ...(Object.entries(s.knobs) as [Knob,number][]).map(([knob,value]):Command808 => ({type:'knob',knob,value})),
    ...(Object.entries(s.switches) as [Switch,boolean][]).map(([name,on]):Command808 => ({type:'switch',name,on})),
    ...(Object.entries(s.panel) as [PanelSwitch,number][]).map(([name,value]):Command808 => ({type:'panel',name,value})),
    {type:'panel',name:'tempo',value:bpm(s.tempo,s.fine)},
  ];
}

export type TimedCommand = {frame: number; command: Command808};
/** Restore panel selection via its switches. Battery RAM stores patterns, not the current rotary/keyboard positions. */
export function selectOnBoot(s: Settings, rate: number, start: number) {
  const events: TimedCommand[]=[];
  let at=start;
  const advance = (ms: number) => { at+=Math.ceil(ms*rate/1000); };
  const emit = (command: Command808) => events.push({frame:at,command});
  const press = (step:number) => {
    emit({type:'key',step,down:true}); advance(180);
    emit({type:'key',step,down:false}); advance(50);
  };
  emit({type:'panel',name:'mode',value:3});
  advance(100);
  press(s.fillSlot);
  press(s.basic);
  emit({type:'panel',name:'mode',value:s.panel.mode});
  if (s.panel.mode<=2 && s.editSlot !== s.basic) { advance(50); press(s.editSlot); }
  advance(40);
  return {events,end:at};
}

export function validRam(data: Uint8Array): boolean {
  return data.length===4096 && data.every(n=>n<16);
}
export function loadRam(key: string): Uint8Array | undefined {
  try {
    const code=localStorage.getItem(key); if (!code) return;
    const bytes=Uint8Array.from(atob(code),c=>c.charCodeAt(0));
    return validRam(bytes)?bytes:undefined;
  } catch { return; }
}
export function persistRam(key:string, bytes:Uint8Array): void {
  if (!validRam(bytes)) throw new Error('Memory must contain 4,096 four-bit cells.');
  localStorage.setItem(key,btoa(String.fromCharCode(...bytes)));
}
