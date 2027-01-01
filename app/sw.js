const scope = self.registration.scope;
const prefix = `bya-mobile:${scope}:`;
const cacheName = prefix + "3.3.1";
const landing = new URL("index.html", scope).href;
const files = ["index.html", "manifest.webmanifest", "assets/accueil.webp", "assets/favicon.svg",
  "assets/icon-192.png", "assets/icon-512.png", "assets/fonts/archivo.woff2",
  "ui/styles.css", "ui/pages.css", "ui/theme.css", "ui/theme.js", "ui/app.js", "ui/core.js", "ui/art.js", "ui/charts.js",
  "ui/home.js", "ui/sell.js", "ui/search.js", "ui/lock.js",
  "src/start.js", "src/model.js", "src/reports.js", "src/insights.js", "src/messages.js", "src/storage.js", "src/backup.js",
  "src/drawer.js", "src/lock.js", "src/outreach.js", "src/local-api.js"];
const urls = new Set(files.map(file => new URL(file, scope).href));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...urls].map(url => new Request(url, {cache: "reload"})))));
});

// Activation immédiate demandée depuis le bouton « Mettre à jour »
self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== new URL(scope).origin) return;
  // Sans « ?… » ni « #… » : une adresse comme ./#sell doit aussi ouvrir la page gardée en mémoire,
  // sinon une page récente se mélange avec le code d’une version plus ancienne
  url.search = "";
  url.hash = "";
  const target = request.mode === "navigate" && (url.href === scope || url.href === landing) ? landing : url.href;
  if (!urls.has(target)) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(target)) ?? fetch(request)));
});
