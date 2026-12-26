// Service worker: guarda a casca do app para abrir rápido e permitir instalar.
// Sempre tenta a rede primeiro, então atualizações aparecem na hora.
// O servidor troca __VERSAO__ pela versão do site: cada atualização tem o seu cache e apaga o anterior.
const CACHE = 'sala-privada-__VERSAO__';
const SHELL = [
  '/',
  '/v/__VERSAO__/app.css',
  '/v/__VERSAO__/js/app.js',
  '/v/__VERSAO__/js/ambiente.js',
  '/v/__VERSAO__/js/azulejo.js',
  '/v/__VERSAO__/js/cena.js',
  '/v/__VERSAO__/js/climas.js',
  '/v/__VERSAO__/js/comodos.js',
  '/v/__VERSAO__/js/drag.js',
  '/v/__VERSAO__/js/enquadro.js',
  '/v/__VERSAO__/js/explain.js',
  '/v/__VERSAO__/js/fachada.js',
  '/v/__VERSAO__/js/figurino.js',
  '/v/__VERSAO__/js/guarda-roupa.js',
  '/v/__VERSAO__/js/icons.js',
  '/v/__VERSAO__/js/jogos/ajuda.js',
  '/v/__VERSAO__/js/jogos/batucada.js',
  '/v/__VERSAO__/js/jogos/cameras.js',
  '/v/__VERSAO__/js/jogos/casa.js',
  '/v/__VERSAO__/js/jogos/arma.js',
  '/v/__VERSAO__/js/jogos/cartas.js',
  '/v/__VERSAO__/js/jogos/comum.js',
  '/v/__VERSAO__/js/jogos/golzinho.js',
  '/v/__VERSAO__/js/jogos/invasores.js',
  '/v/__VERSAO__/js/jogos/letras.js',
  '/v/__VERSAO__/js/jogos/quatro.js',
  '/v/__VERSAO__/js/jogos/prancheta.js',
  '/v/__VERSAO__/js/jogos/quemsou.js',
  '/v/__VERSAO__/js/jogos/rabisco.js',
  '/v/__VERSAO__/js/jogos/regras.js',
  '/v/__VERSAO__/js/jogos/sintonia.js',
  '/v/__VERSAO__/js/jogos/stop.js',
  '/v/__VERSAO__/js/jogos/telefone.js',
  '/v/__VERSAO__/js/jogos/xtudo.js',
  '/v/__VERSAO__/js/jogos/arcade.js',
  '/v/__VERSAO__/js/jogos/arenas.js',
  '/v/__VERSAO__/js/jogos/damas-regras.js',
  '/v/__VERSAO__/js/jogos/domino.js',
  '/v/__VERSAO__/js/jogos/golfe.js',
  '/v/__VERSAO__/js/jogos/golfe-campos.js',
  '/v/__VERSAO__/js/jogos/golfe-pintura.js',
  '/v/__VERSAO__/js/jogos/golfe-regras.js',
  '/v/__VERSAO__/js/jogos/impostor.js',
  '/v/__VERSAO__/js/jogos/ludo.js',
  '/v/__VERSAO__/js/jogos/mentiroso.js',
  '/v/__VERSAO__/js/jogos/sinuca.js',
  '/v/__VERSAO__/js/jogos/sinuca-regras.js',
  '/v/__VERSAO__/js/jogos/mesa.js',
  '/v/__VERSAO__/js/jogos/tabuleiro.js',
  '/v/__VERSAO__/js/jogos/truco.js',
  '/v/__VERSAO__/js/jogos/truco-regras.js',
  '/v/__VERSAO__/js/jogos/uno.js',
  '/v/__VERSAO__/js/jogos/uno-cartas.js',
  '/v/__VERSAO__/js/jogos/uno-regras.js',
  '/v/__VERSAO__/js/jogos/xadrez-regras.js',
  '/v/__VERSAO__/js/malha.js',
  '/v/__VERSAO__/js/microfone.js',
  '/v/__VERSAO__/js/music.js',
  '/v/__VERSAO__/js/navegador.js',
  '/v/__VERSAO__/js/provador.js',
  '/v/__VERSAO__/js/roupas.js',
  '/v/__VERSAO__/js/rtc.js',
  '/v/__VERSAO__/js/sala.js',
  '/v/__VERSAO__/js/wav.js',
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
