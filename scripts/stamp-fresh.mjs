import { writeFileSync } from "node:fs";

const manifest = {
  name: "Macro Tracker",
  short_name: "Macros",
  description: "Macros, weigh-ins, health, and workouts. Your data stays on this phone.",
  start_url: "/cut-tracker/start/",
  scope: "/cut-tracker/start/",
  display: "standalone",
  background_color: "#070c18",
  theme_color: "#070c18",
  icons: [
    { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "icons/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

const worker = `const CACHE = "macro-tracker-v4";

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([
    self.registration.scope,
    scopeUrl("manifest.webmanifest"),
  ])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("macro-tracker-") && key !== CACHE).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    } catch {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        const home = await cache.match(self.registration.scope);
        if (home) return home;
      }
      throw new Error("offline");
    }
  })());
});
`;

writeFileSync("dist-fresh/manifest.webmanifest", `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync("dist-fresh/sw.js", worker);
