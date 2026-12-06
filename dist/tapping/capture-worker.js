import { learnTaps } from "./gestures.js";
import { checkProfile, learnDistractors, measureRoom, } from "./calibration.js";
import { TapDetector } from "./detector.js";
const scope = self;
const reply = (id, value) => scope.postMessage({ id, value });
const fail = (id, e) => scope.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
let rate = 0, profile, job, busy = false, epoch = 0;
function tapsInto(record, hits) {
    for (const tap of hits) {
        record.taps.push(tap);
        scope.postMessage({ tap, startFrame: record.start });
    }
}
async function complete(cal) {
    const version = epoch;
    busy = true;
    try {
        const clips = [];
        if (cal.op !== "room")
            for (let i = 0; i < cal.used; i += cal.slot)
                clips.push(cal.data.subarray(i, i + cal.slot));
        const result = cal.op === "room"
            ? await measureRoom(cal.data, rate)
            : cal.op === "train"
                ? await learnTaps(profile, clips)
                : await learnDistractors(profile, clips);
        if (version !== epoch)
            throw new Error("Calibration cancelled");
        profile = result;
        reply(cal.id, result);
    }
    catch (e) {
        fail(cal.id, e);
    }
    finally {
        busy = false;
    }
}
function accept(first, pcm) {
    const j = job;
    if (!j)
        return;
    const left = Math.max(first, j.skipBefore), end = first + pcm.length;
    if (end <= left)
        return;
    if (j.nextFrame !== undefined && first !== j.nextFrame)
        throw new Error("Microphone sample clock discontinuity; start a new take");
    j.nextFrame = end;
    if (j.start < 0)
        j.start = left;
    if (j.op === "record") {
        const stop = Math.min(end, j.finish?.at ?? end);
        if (stop > left)
            tapsInto(j, j.detector.push(pcm.subarray(left - first, stop - first)));
        if (j.finish && end >= j.finish.at) {
            tapsInto(j, j.detector.finish());
            reply(j.finish.id, {
                taps: j.taps,
                startFrame: j.start,
                frames: j.detector.frame,
                sampleRate: rate,
            });
            job = undefined;
        }
        return;
    }
    const take = Math.min(end - left, j.data.length - j.used);
    j.data.set(pcm.subarray(left - first, left - first + take), j.used);
    j.used += take;
    const tick = Math.floor(j.used / j.slot);
    if (tick !== j.tick) {
        j.tick = tick;
        scope.postMessage({ progress: tick, op: j.op });
    }
    if (j.used === j.data.length) {
        job = undefined;
        void complete(j);
    }
}
scope.onmessage = async ({ data: c }) => {
    try {
        if (c.op === "init") {
            rate = c.rate;
            c.port.onmessage = ({ data, }) => {
                try {
                    accept(data.first, data.pcm);
                }
                catch (e) {
                    scope.postMessage({ fatal: String(e) });
                }
                finally {
                    c.port.postMessage(data.pcm, [data.pcm.buffer]);
                }
            };
            reply(c.id);
            return;
        }
        if (c.op === "cancel") {
            epoch++;
            if (job) {
                if (job.op !== "record")
                    fail(job.id, "Cancelled");
                else if (job.finish)
                    fail(job.finish.id, "Cancelled");
                job = undefined;
            }
            reply(c.id);
            return;
        }
        if (c.op === "finish") {
            if (job?.op !== "record" || job.finish)
                throw new Error("Start recording first");
            job.finish = { id: c.id, at: c.at };
            return;
        }
        if (busy || job)
            throw new Error("Finish the current capture first");
        if (c.op === "profile") {
            checkProfile(c.profile);
            if (c.profile.sampleRate !== rate)
                throw new Error("Calibration rate differs from microphone");
            profile = c.profile;
            reply(c.id);
            return;
        }
        if (c.op === "record") {
            if (!profile)
                throw new Error("Measure room tone first");
            busy = true;
            const version = epoch;
            let detector;
            try {
                detector = await TapDetector.open(profile);
            }
            finally {
                busy = false;
            }
            if (version !== epoch)
                throw new Error("Recording cancelled");
            job = {
                op: "record",
                detector,
                taps: [],
                id: c.id,
                start: -1,
                skipBefore: c.at,
            };
            reply(c.id);
            return;
        }
        if (c.op !== "room" && c.op !== "train" && c.op !== "distractors")
            throw new Error("Unknown capture operation");
        if (!(c.seconds >= (c.op === "room" ? 1 : 0.35) && c.seconds <= 10))
            throw new RangeError("Invalid capture duration");
        if (c.op === "distractors" && (!profile || !("templates" in profile)))
            throw new Error("Learn your taps before teaching distractors");
        if (c.op !== "room" &&
            (!profile || !Number.isInteger(c.count) || c.count < 3 || c.count > 32))
            throw new Error("Measure room tone before learning 3–32 taps");
        const slot = Math.round(c.seconds * rate);
        job = {
            op: c.op,
            start: -1,
            id: c.id,
            skipBefore: c.at,
            slot,
            used: 0,
            tick: 0,
            data: new Float32Array(slot * (c.op !== "room" ? c.count : 1)),
        };
        scope.postMessage({ progress: 0, op: c.op });
    }
    catch (e) {
        fail(c.id, e);
    }
};
