interface Pool {
    memory: WebAssembly.Memory;
    spawn(arg: number): number;
    close(): void;
}
export declare class ThreadInitError extends Error {
}
export declare function makeThreads(module: WebAssembly.Module): Promise<Pool>;
export {};
