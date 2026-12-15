/* TI-89 offline cache — v30 */
const CACHE_NAME = "ti89-offline-v30";
const CORE_FILES = [
  "index.html",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png"
];

function scopedURL(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Précharge chaque ressource séparément : un échec isolé ne doit pas
    // annuler tout le cache de l'application.
    for (const path of CORE_FILES) {
      const url = scopedURL(path);
      const response = await fetch(url, { cache: "reload" });
      if (!response.ok) throw new Error("Préchargement impossible : " + url + " (" + response.status + ")");
      await cache.put(url, response);
    }
    // La racine de l'application est également mémorisée pour les lancements PWA.
    const rootURL = scopedURL("");
    const rootResponse = await fetch(rootURL, { cache: "reload" });
    if (rootResponse.ok) await cache.put(rootURL, rootResponse);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("ti89-offline-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    // Une navigation vers la racine (ou avec un paramètre ?reset) doit
    // retrouver la page principale même sans réseau.
    if (request.mode === "navigate") {
      const index = await cache.match(scopedURL("index.html"));
      if (index) return index;
    }

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      // Toutes les ressources locales préchargées restent disponibles hors ligne.
      const fallback = await cache.match(request, { ignoreSearch: true });
      if (fallback) return fallback;
      throw error;
    }
  })());
});
