import { type EngineOptions, type Variant } from "./types.js";
export interface Core {
    memory: WebAssembly.Memory;
    _initialize(): void;
    dm_open(rate: number, flags: number, hostRateOnly: number): number;
    dm_close(): void;
    dm_block_size(): number;
    dm_slot(slot: number): number;
    dm_midi_buffer(): number;
    dm_midi(size: number): void;
    dm_knob(id: number, value: number): void;
    dm_key(id: number, down: number): void;
    dm_left(): number;
    dm_right(): number;
    dm_render(count: number): number;
    dm_ram(): number;
    dm_digit(i: number): number;
    dm_led(i: number): number;
    dm_writes(): number;
}
export declare function wasi(getMemory: () => ArrayBufferLike): WebAssembly.ModuleImports;
export declare function openCore(rate: number, options: EngineOptions): Promise<{
    core: Core;
    variant: Variant;
    firmware: boolean;
    releaseThreads: () => void | undefined;
}>;
