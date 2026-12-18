self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Handler pass-through para manter requisitos de instalabilidade PWA sem cache agressivo
self.addEventListener('fetch', () => {});
