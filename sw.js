// sw.js — service worker Adaptacja 90.
// Strategia: precache app shell (wersjonowany), cache-first dla shella,
// stale-while-revalidate dla pozostałych zasobów, fallback offline dla nawigacji.
'use strict';

const CACHE_NAME = 'adaptacja90-pwa-v2.0.0';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './offline.html',
  './js/main.js',
  './js/core/utils.js',
  './js/core/store.js',
  './js/data/exercises.js',
  './js/data/content.js',
  './js/domain/schedule.js',
  './js/domain/engine.js',
  './js/domain/metrics.js',
  './js/domain/session.js',
  './js/domain/backup.js',
  './js/ui/icons.js',
  './js/ui/components.js',
  './js/ui/modals.js',
  './js/ui/render.js',
  './js/ui/views/dashboard.js',
  './js/ui/views/today.js',
  './js/ui/views/plan.js',
  './js/ui/views/more.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  // Nawigacje: sieć → cache → offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy));
          return response;
        })
        .catch(() =>
          caches.match('./index.html').then(cached => cached || caches.match('./offline.html'))
        )
    );
    return;
  }

  // Zasoby: stale-while-revalidate.
  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
        .then(response => {
          if (response && response.ok && new URL(request.url).origin === location.origin) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
