// Cross-origin isolation where the host cannot set response headers, such as GitHub Pages. The live engine shares
// memory between its worker and the audio worklet, which browsers allow only on a cross-origin-isolated page
// (src/live.ts refuses to open otherwise). Loaded by the page, this file registers itself as the site's service worker
// and reloads once that worker controls the page; running as the service worker, it adds COOP and COEP to every
// same-origin response. Where the server sends the headers itself (`make start`), the page is already isolated and
// nothing is registered. A host that can set headers is the simpler setup; this file is for the one that cannot.
// VERIFIED: (tests/docs/browser.py, 2026-12-06) served without the headers, the page is isolated after one reload, loads
// every preset and plays; with this file blocked it never becomes isolated.
if (typeof window === "undefined") {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
  self.addEventListener("fetch", (e) => {
    const request = e.request;
    if (new URL(request.url).origin !== self.location.origin) return;
    if (request.cache === "only-if-cached" && request.mode !== "same-origin") return; // fetch() rejects these
    e.respondWith(
      fetch(request).then((response) => {
        if (response.status === 0) return response;
        const headers = new Headers(response.headers);
        headers.set("Cross-Origin-Opener-Policy", "same-origin");
        headers.set("Cross-Origin-Embedder-Policy", "require-corp");
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      }),
    );
  });
} else if (window.crossOriginIsolated) {
  sessionStorage.removeItem("dm909.coiReload");
} else if (window.isSecureContext && navigator.serviceWorker) {
  // One reload per browser tab session: if the page is still not isolated after it, the browser does not honor the
  // worker's headers, and reloading again would loop.
  const reload = () => {
    if (sessionStorage.getItem("dm909.coiReload")) return;
    sessionStorage.setItem("dm909.coiReload", "1");
    location.reload();
  };
  navigator.serviceWorker.register(document.currentScript.src).then(
    () => (navigator.serviceWorker.controller ? reload() : navigator.serviceWorker.addEventListener("controllerchange", reload)),
    () => {},
  );
}
