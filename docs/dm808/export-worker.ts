// Render WAV: an independent offline board renders the panel's settings and memory in this worker, so a long render
// never competes with the live board's worker or the page. Dropped samples cannot be mixed here: VERIFIED: the Web
// Audio API's contexts are exposed to Window only (BaseAudioContext is [Exposed=Window]), so a worker has no
// OfflineAudioContext. The worker therefore returns the controller's triggers with the WAV and the page mixes the
// samples (main.tsx mixSamples).
import { Offline808 } from '../../src/dm808.js';
import { encodeWav } from '../../demo/wav.js';
import { bpm, controlCommands, selectOnBoot, type Knob, type Settings } from './state.js';

export interface ExportRequest {
  settings: Settings;
  ram?: Uint8Array;
  firmware?: Uint8Array;
  assetBase: string;
  beats: number;
  /** Level knobs of voices a dropped sample replaces: rendered silent, their triggers returned for mixing. */
  silenced: Knob[];
}
/** `triggers`: the controller's trigger masks at their frames in the WAV, for the dropped samples. */
export type ExportMessage = {progress: number} | {wav: ArrayBuffer; triggers: {frame: number; mask: number}[]} | {error: string};

self.onmessage = async ({data}: MessageEvent<ExportRequest>) => {
  let engine: Offline808 | undefined;
  try {
    const {settings, ram, firmware, assetBase, beats, silenced} = data;
    if (![4,8,16,32].includes(beats)) throw new Error('Unsupported render duration');
    const sampleRate = 48000;
    engine = await Offline808.open({sampleRate, assetBase, firmware, ram, captureTriggers:silenced.length > 0});
    engine.send({type:'panel', name:'reset', value:1});
    for (const command of controlCommands(settings))
      engine.send(command.type === 'knob' && silenced.includes(command.knob) ? {...command, value:0} : command);
    const boot = selectOnBoot(settings, sampleRate, 0);
    const music = Math.round(beats * 60 / bpm(settings.tempo,settings.fine) * sampleRate);
    const frames = music + sampleRate; // Let the cymbals and the output circuit decay after Stop.
    engine.schedule([...boot.events,
      {frame:boot.end, command:{type:'panel',name:'run',value:1}},
      {frame:boot.end + music, command:{type:'panel',name:'run',value:0}},
    ]);
    const blockSize = 4096;
    const interleaved = new Float32Array(blockSize * 2);
    for (let at=0; at<boot.end; at+=blockSize) engine.renderInto(interleaved, Math.min(blockSize,boot.end-at));
    engine.readTriggers(); // the WAV starts here
    const left = new Float32Array(frames), right = new Float32Array(frames);
    let progress = 0;
    for (let at=0; at<frames; at+=blockSize) {
      const count = Math.min(blockSize, frames-at);
      engine.renderInto(interleaved, count);
      for (let i=0; i<count; i++) {
        left[at+i] = interleaved[i*2];
        right[at+i] = interleaved[i*2+1];
      }
      const percent = Math.floor((at+count)*100/frames);
      if (percent >= progress+5) { self.postMessage({progress:percent}); progress=percent; }
    }
    const triggers = engine.readTriggers().triggers.map(({frame, mask}) => ({frame:frame - boot.end, mask}));
    const wav: ArrayBuffer = encodeWav(left,right,sampleRate);
    self.postMessage({wav, triggers}, {transfer:[wav]});
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : String(error)});
  } finally { engine?.close(); }
};
