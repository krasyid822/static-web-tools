/*! coi-serviceworker - Injects COOP/COEP headers for SharedArrayBuffer on static hosts */
if (typeof window === 'undefined') {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

  self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') {
      return;
    }

    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 0) return response;

          const newHeaders = new Headers(response.headers);
          newHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
          newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');

          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: newHeaders,
          });
        })
        .catch((err) => {
          console.error('[coi-serviceworker] Fetch failed:', err);
          return fetch(request);
        })
    );
  });
} else {
  (() => {
    if (window.crossOriginIsolated) return;
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol === 'file:') return;

    const reloadedKey = 'coi_sw_reloaded';
    navigator.serviceWorker
      .register('./coi-serviceworker.js')
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated' && !window.crossOriginIsolated) {
              if (!sessionStorage.getItem(reloadedKey)) {
                sessionStorage.setItem(reloadedKey, '1');
                window.location.reload();
              }
            }
          });
        });

        if (registration.active && !navigator.serviceWorker.controller && !window.crossOriginIsolated) {
          if (!sessionStorage.getItem(reloadedKey)) {
            sessionStorage.setItem(reloadedKey, '1');
            window.location.reload();
          }
        }
      })
      .catch((err) => {
        console.warn('[coi-serviceworker] Registration failed, falling back to single-thread WASM:', err);
      });
  })();
}
