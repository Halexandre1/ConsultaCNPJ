/* Service worker do Consulta CNPJ: guarda apenas os arquivos do próprio app
   para que ele abra rápido e funcione mesmo com a internet instável.
   As consultas às APIs NUNCA são guardadas aqui. */
const VERSION = 'consulta-cnpj-v2.0.3';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'assets/css/app.css?v=2.0.3', 'assets/js/app.js?v=2.0.3',
    'assets/img/logo-marca.png', 'assets/img/favicon-64.png', 'assets/img/icon-192.png', 'Base_CNAE.csv'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    e.respondWith((async () => {
        const cache = await caches.open(VERSION);
        try {
            const res = await fetch(req);
            if (res.ok) cache.put(req, res.clone());
            return res;
        } catch (err) {
            const hit = await cache.match(req, { ignoreSearch: true });
            if (hit) return hit;
            if (req.mode === 'navigate') return cache.match('index.html');
            throw err;
        }
    })());
});
