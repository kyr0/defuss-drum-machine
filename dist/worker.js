import { startPump } from "./audio-pump.js";
import { OfflineDrumMachine } from "./offline.js";
import { StereoRing, LATE, RENDERED } from "./ring.js";
const workerScope = self;
let session;
let ring;
const left = new Float32Array(512), right = new Float32Array(512);
function produce(frames) {
    session.renderInto(left, right, frames);
    ring.write(left, right, frames);
    Atomics.store(ring.totals, RENDERED, BigInt(session.frame));
    Atomics.store(ring.control, LATE, session.lateEvents);
}
workerScope.onmessage = async ({ data }) => {
    try {
        let value;
        switch (data.op) {
            case "init": {
                ring = new StereoRing(data.shared);
                session = await OfflineDrumMachine.open(data.options);
                while (ring.available < ring.capacity)
                    produce(Math.min(left.length, ring.capacity - ring.available));
                value = { variant: session.variant, firmware: session.firmware };
                workerScope.postMessage({ id: data.id, value });
                startPump(ring, produce, (fatal) => workerScope.postMessage({ fatal }));
                return;
            }
            case "schedule":
                session.schedule(data.events);
                break;
            case "send":
                session.send(data.bytes);
                break;
            case "clear":
                session.clear();
                break;
            case "panel":
                value = session.panel();
                break;
            case "ram":
                value = session.saveRam();
                break;
        }
        workerScope.postMessage({ id: data.id, value });
    }
    catch (error) {
        workerScope.postMessage({ id: data.id, error: String(error) });
    }
};
