import { OfflineDrumMachine } from "./offline.js";
import { StereoRing, STOP, WAKE, LATE, RENDERED } from "./ring.js";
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
const channel = new MessageChannel();
let resumePump;
channel.port1.onmessage = () => {
    const resume = resumePump;
    resumePump = undefined;
    resume?.();
};
function yieldToMessages() {
    return new Promise((resolve) => {
        resumePump = resolve;
        channel.port2.postMessage(0);
    });
}
async function pump() {
    try {
        let blocks = 0;
        while (!Atomics.load(ring.control, STOP)) {
            const stamp = Atomics.load(ring.control, WAKE);
            const space = ring.capacity - ring.available;
            if (space >= Math.min(256, ring.capacity / 2)) {
                produce(Math.min(left.length, space));
                // Bound time before servicing commands even if the producer is behind.
                if (++blocks >= 2) {
                    blocks = 0;
                    await yieldToMessages();
                }
                continue;
            }
            const atomic = Atomics;
            if (atomic.waitAsync)
                await atomic.waitAsync(ring.control, WAKE, stamp, 50).value;
            else
                await new Promise((resolve) => setTimeout(resolve, 2));
        }
    }
    catch (e) {
        Atomics.store(ring.control, STOP, 1);
        workerScope.postMessage({ fatal: String(e) });
    }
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
                void pump();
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
