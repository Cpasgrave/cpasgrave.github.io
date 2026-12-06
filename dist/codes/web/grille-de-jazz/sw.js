const prefix = 'grille-de-jazz:' + self.registration.scope + ':';
const cacheName = prefix + '1.0.0';
const files = ['index.html','style.css','app.mjs','dialogs.mjs','harmony.mjs','instruments.mjs','model.mjs','icons.mjs','icon.svg','icon-192.png','icon-512.png','icon-maskable.png','manifest.webmanifest'];
const absolute = path => new URL(path, self.registration.scope).href;
const urls = new Set(files.map(absolute));
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await cache.addAll([...urls].map(url => new Request(url, {cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await Promise.all((await caches.keys()).filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  url.search = '';
  const key = url.href === self.registration.scope ? absolute('index.html') : url.href;
  if (event.request.method === 'GET' && urls.has(key)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(key)).then(hit => hit || fetch(event.request)));
  }
});
