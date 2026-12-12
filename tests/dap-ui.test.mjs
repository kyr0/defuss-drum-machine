// The machines' faces for a defuss-audio-processors view (src/dap-ui.ts): every parameter of each spec has exactly one
// control on its face, a knob or switch for a setting (data-param) and a pad for a trigger (data-event).
import test from "node:test";
import assert from "node:assert/strict";
import { dm808Spec, dm909Spec } from "defuss-drum-machine/dap";
import { FACE_PARAMS, figures808, figures909 } from "defuss-drum-machine/dap/ui";

for (const [spec, face] of [[dm909Spec, figures909], [dm808Spec, figures808]]) {
  test(`${spec.name}: every parameter has exactly one control on the face`, () => {
    const html = face("v");
    const controls = [...html.matchAll(/data-(param|event)="([^"]+)"/g)].map((m) => m[2]).sort();
    assert.deepEqual(controls, spec.params.map((p) => p.name).sort());
    assert.deepEqual([...FACE_PARAMS[spec.name]].sort(), controls);
    // a trigger is a pad with a velocity, a setting is an input
    for (const p of spec.params) assert.equal(html.includes(`data-event="${p.name}" data-value="`), p.max === 127, p.name);
  });
}
