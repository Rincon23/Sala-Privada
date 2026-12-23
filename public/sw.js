// Service worker: guarda a casca do app para abrir rápido e permitir instalar.
// Sempre tenta a rede primeiro, então atualizações aparecem na hora.
const CACHE = 'sala-privada-v4';
const SHELL = [
  '/',
  '/app.css',
  '/js/app.js',
  '/js/ambiente.js',
  '/js/azulejo.js',
  '/js/cena.js',
  '/js/climas.js',
  '/js/drag.js',
  '/js/explain.js',
  '/js/fachada.js',
  '/js/icons.js',
  '/js/music.js',
  '/js/navegador.js',
  '/js/rtc.js',
  '/js/sala.js',
  '/js/wav.js',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/ws') return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('/'))),
  );
});
