/* إدارة غزالة — service worker خاص بلوحة الإدارة.
   سكوبه محدود على admin.html، فمش بيتعارض مع service worker الموقع. */
const CACHE = 'ghazala-admin-v1';
const SHELL = ['./admin.html', './site-logo.webp', './icon-admin-192.png'];

self.addEventListener('install', e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}));
});

self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE && k.indexOf('ghazala-admin')===0).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch', e=>{
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;   /* supabase: network only */
  if (req.mode === 'navigate'){
    e.respondWith(fetch(req).catch(()=>caches.match('./admin.html')));
    return;
  }
  e.respondWith(fetch(req).catch(()=>caches.match(req)));
});
