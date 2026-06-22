// Service Worker для кэширования плиток карты и API ответов
const CACHE_NAME = 'travelweather-v3';
const TILE_CACHE = 'travelweather-tiles-v2';
const API_CACHE = 'travelweather-api-v1';

const URLS_TO_CACHE = [
  './',
  './index.html',
  './vendor/leaflet/leaflet.css',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/images/marker-icon.png',
  './vendor/leaflet/images/marker-icon-2x.png',
  './vendor/leaflet/images/marker-shadow.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(URLS_TO_CACHE).catch(() => {
        console.log('Some assets failed to cache, continuing...');
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME && cacheName !== TILE_CACHE && cacheName !== API_CACHE) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
if (url.hostname.includes('api.open-meteo.com')) {
  return;
}
  // Кэширование плиток карты (Carto, OpenStreetMap, и других провайдеров)
  if (url.hostname.includes('basemaps.cartocdn.com') ||
      url.hostname.includes('tile.openstreetmap.org') || 
      url.hostname.includes('tile') ||
      url.pathname.includes('.png') ||
      url.pathname.includes('.jpg')) {
    event.respondWith(
      caches.match(event.request).then(response => {
        if (response) return response;
        return fetch(event.request).then(response => {
          if (!response || response.status !== 200 || response.type === 'error') {
            return response;
          }
          const responseClone = response.clone();
          caches.open(TILE_CACHE).then(cache => {
            cache.put(event.request, responseClone);
          });
          return response;
        }).catch(error => {
          // Если сеть недоступна, проверяем кэш
          return caches.match(event.request).then(cached => {
            if (cached) return cached;
            return new Response('', { status: 504, statusText: 'Tile unavailable' });
            // Возвращаем пиксель-плейсхолдер вместо ошибки
            return new Response(
              new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 144, 119, 83, 222, 0, 0, 0, 12, 73, 68, 65, 84, 8, 99, 96, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]),
              {
                headers: {
                  'Content-Type': 'image/png',
                  'Content-Length': '69'
                }
              }
            );
          });
        });
      })
    );
    return;
  }

  // Кэширование API запросов (weather, geocoding)
  if (url.hostname.includes('api.open-meteo.com') || 
      url.hostname.includes('geocoding-api.open-meteo.com')) {
    event.respondWith(
      caches.match(event.request).then(response => {
        if (response) return response;
        return fetch(event.request).then(response => {
          if (!response || response.status !== 200) return response;
          const responseClone = response.clone();
          caches.open(API_CACHE).then(cache => {
            cache.put(event.request, responseClone);
          });
          return response;
        }).catch(() => {
          // Если нет кэша и сеть недоступна
          return caches.match(event.request);
        });
      })
    );
    return;
  }

  // Для остального — стандартная стратегия
  event.respondWith(
    caches.match(event.request).then(response => {
      return response || fetch(event.request);
    })
  );
});
