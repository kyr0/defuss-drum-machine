export declare function supportsSimd(): boolean;
export declare function compileAsset(url: URL): Promise<WebAssembly.Module>;
/** Load a binary asset both from an installed Node package and from a static web server. */
export declare function readAsset(url: URL): Promise<Uint8Array>;
