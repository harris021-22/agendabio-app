self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Service Worker dedicado para o app instalável de Administração
self.addEventListener('fetch', () => {});
