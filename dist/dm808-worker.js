import { Offline808 } from "./dm808-offline.js";
import { startPump } from "./audio-pump.js";
import { StereoRing, RENDERED, LATE } from "./ring.js";
const scope = self;
let device;
scope.onmessage = async ({ data }) => {
    try {
        let value;
        switch (data.op) {
            case "init": {
                device = await Offline808.open(data.options);
                const ring = new StereoRing(data.shared);
                const buffer = new Float32Array(2 * 512);
                const produce = (n) => {
                    device.renderInto(buffer, n);
                    ring.writeInterleaved(buffer, n);
                    Atomics.store(ring.totals, RENDERED, BigInt(device.frame));
                    Atomics.store(ring.control, LATE, device.lateEvents);
                };
                while (ring.available < ring.capacity)
                    produce(Math.min(512, ring.capacity - ring.available));
                scope.postMessage({ id: data.id, value: { variant: device.variant, firmware: device.firmware } });
                startPump(ring, produce, (fatal) => scope.postMessage({ fatal }));
                return;
            }
            case "send":
                device.send(data.command);
                break;
            case "schedule":
                device.schedule(data.events);
                break;
            case "restore":
                device.loadRam(data.bytes);
                break;
            case "clear":
                device.clear();
                break;
            case "panel":
                value = device.panel();
                break;
            case "rear":
                value = device.readRearOutputs();
                break;
            case "triggers":
                value = device.readTriggers();
                break;
            case "ram":
                value = device.saveRam();
                break;
        }
        scope.postMessage({ id: data.id, value });
    }
    catch (error) {
        scope.postMessage({ id: data.id, error: String(error) });
    }
};
