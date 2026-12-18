/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.4.0/firebase-messaging-compat.js');

// Garante ativação imediata ao atualizar o Service Worker de notificações
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

const params = new URL(self.location.href).searchParams;
const apiKey = params.get('apiKey');
const projectId = params.get('projectId');
const appId = params.get('appId');
const messagingSenderId = params.get('messagingSenderId');

if (apiKey && projectId && appId && messagingSenderId) {
  firebase.initializeApp({
    apiKey,
    authDomain: params.get('authDomain') || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: params.get('storageBucket') || `${projectId}.appspot.com`,
    messagingSenderId,
    appId,
  });

  const messaging = firebase.messaging();

  // Exibe notificação única (payload data-only do servidor) usando sempre o logo do estúdio
  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = data.title || payload.notification?.title || 'Agenda na Bio';
    const body = data.body || payload.notification?.body || 'Você tem uma atualização na sua agenda.';
    const targetUrl = data.url || '/';
    const icon = data.icon || '/icons/icon-192.png';
    const tag = data.tag || 'agendabio-update';

    return self.registration.showNotification(title, {
      body,
      icon,
      tag,
      renotify: true,
      data: { url: targetUrl },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
