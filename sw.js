/* غزالة — service worker بسيط: بيخلي الموقع قابل للتثبيت،
   وبيجيب كل حاجة من النت عشان مفيش نسخة قديمة تعلق. */
const CACHE = 'ghazala-shell-v5';
const SHELL = ['./', './index.html', './site-logo.webp', './site-mark.webp', './icon-192.png'];

self.addEventListener('install', e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}));
});

self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch', e=>{
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;         /* supabase, fonts, maps: network only */
  if (req.mode === 'navigate'){
    /* الصفحة من النت دايماً، والكاش بس لو النت قطع */
    e.respondWith(fetch(req).catch(()=>caches.match('./index.html')));
    return;
  }
  e.respondWith(fetch(req).catch(()=>caches.match(req)));
});
