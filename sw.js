// Guarda la app y las 79 películas para usarla sin conexión.
importScripts('films.js');
const V = 'carrete-1';
const BASE = ['./', 'index.html', 'estilo.css', 'films.js', 'motor.js', 'app.js', 'manifest.json', 'muestra.jpg', 'icono-180.png', 'icono-512.png', 'fonts/archivo.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll([...BASE, ...FILMS.map(f => 'luts/' + f.k + '.png')]))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('carrete-') && k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
