const CACHE_NAME = 'mazapin-static-v1';
const DATA_CACHE_NAME = 'mazapin-data-v1';

const FILES_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/logo192.png',
  '/logo512.png'
];

self.addEventListener('install', evt => {
  evt.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', evt => {
  evt.waitUntil(
    caches.keys().then(keyList => Promise.all(
      keyList.map(key => {
        if (key !== CACHE_NAME && key !== DATA_CACHE_NAME) {
          return caches.delete(key);
        }
        return null;
      })
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', evt => {
  if (evt.request.url.includes('/data.json') || evt.request.url.includes('api/')) {
    evt.respondWith(
      caches.open(DATA_CACHE_NAME).then(cache =>
        fetch(evt.request)
          .then(response => {
            if (response.status === 200) {
              cache.put(evt.request.url, response.clone());
            }
            return response;
          })
          .catch(() => cache.match(evt.request).then(response => response || caches.match('/index.html')))
      )
    );
    return;
  }

  evt.respondWith(
    caches.match(evt.request).then(response => response || fetch(evt.request))
  );
});
