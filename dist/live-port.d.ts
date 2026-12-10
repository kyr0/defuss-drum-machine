export interface TransportOptions {
    context: AudioContext;
    latencyFrames?: number;
    signal?: AbortSignal;
}
export declare class LivePort<T extends {
    variant: string;
    firmware: unknown;
}> {
    private worker;
    private ring;
    private counter;
    private pending;
    private error?;
    private node?;
    private selected;
    private abortCleanup?;
    private constructor();
    static open<T extends {
        variant: string;
        firmware: unknown;
    }>(options: TransportOptions, url: URL, name: string, engine: {
        assetBase?: URL | string;
    }): Promise<LivePort<T>>;
    get output(): AudioWorkletNode;
    get variant(): T["variant"];
    get firmware(): T["firmware"];
    get failure(): Error | undefined;
    request(message: object): Promise<unknown>;
    stats(): {
        renderedFrames: number;
        playedFrames: number;
        bufferedFrames: number;
        underruns: number;
        missingFrames: number;
        lateEvents: number;
    };
    private shutdown;
    close(): void;
}
