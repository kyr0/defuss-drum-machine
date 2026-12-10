// The controller trigger log: the open firmware plays a programmed rhythm; the log lists each pulse's instrument mask
// at the frame the rear trigger jacks rise, and logging (rendering in short spans) leaves the PCM unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { Offline808 } from "defuss-drum-machine/offline";
import { ACCENT808, REAR808 } from "defuss-drum-machine/dm808";

const rate = 48000, CB = 1 << 7, BD = 1;
const rhythm = [CB | BD | ACCENT808, 0, CB, 0, CB | BD, 0, CB, 0, CB | BD, 0, CB, 0, CB | BD, 0, CB, 0];
const play = async (captureTriggers) => {
  const d = await Offline808.open({sampleRate: rate, oversampling: "1x", captureOutputs: true, captureTriggers, initialEvents: [
    {frame: 0, command: {type: "pattern", slot: 0, variation: 0, prescale: 2, first: rhythm}},
    {frame: 0, command: {type: "panel", name: "tempo", value: 150}},
    {frame: 4800, command: {type: "panel", name: "run", value: 1}},
  ]});
  try {
    const pcm = new Float32Array(2 * rate * 2);
    for (let at = 0; at < 2 * rate; at += 1000) d.renderInto(pcm.subarray(2 * at), Math.min(1000, 2 * rate - at));
    return {pcm, triggers: d.readTriggers(), rear: d.readRearOutputs(), again: d.readTriggers()};
  } finally { d.close(); }
};

test("808 trigger log matches the rear trigger jacks and leaves the audio unchanged", async () => {
  const logged = await play(true), plain = await play(false);
  assert.deepEqual(logged.pcm, plain.pcm);
  assert.deepEqual(plain.triggers, {triggers: [], lost: 0});
  const {triggers, lost} = logged.triggers;
  assert.equal(lost, 0);
  assert.ok(triggers.length >= 8, String(triggers.length));
  let previous = 0;
  const rises = logged.rear.transitions.filter(({mask}) => {
    const up = mask & REAR808.cowbell && !(previous & REAR808.cowbell);
    previous = mask;
    return up;
  }).map(({frame}) => frame);
  const cowbells = triggers.filter(({mask}) => mask & CB);
  assert.equal(cowbells.length, rises.length);
  cowbells.forEach(({frame}, i) => assert.ok(frame <= rises[i] && rises[i] - frame < 32, `${frame} vs ${rises[i]}`));
  assert.ok(triggers.every(({mask}) => mask & CB));
  assert.equal(triggers.filter(({mask}) => mask & BD).length * 2, triggers.length);
  assert.ok(triggers[0].mask & ACCENT808);
  assert.deepEqual(logged.again, {triggers: [], lost: 0});
});

test("captureTriggers must be boolean", async () => {
  await assert.rejects(Offline808.open({sampleRate: rate, captureTriggers: 1}), TypeError);
});
