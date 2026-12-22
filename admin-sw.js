/* إدارة غزالة — service worker خاص بلوحة الإدارة.
   سكوبه محدود على admin.html، فمش بيتعارض مع service worker الموقع. */
const CACHE = 'ghazala-admin-v2';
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

/* ---------- إشعارات الطلبات ---------- */
self.addEventListener('message', e=>{
  const d = e.data || {};
  if (d.type !== 'notify') return;
  e.waitUntil(self.registration.showNotification(d.title || 'أوردر جديد', {
    body: d.body || '',
    icon: './icon-admin-192.png',
    badge: './icon-admin-192.png',
    tag: d.tag || 'gz-order',
    vibrate: [180, 90, 180],
    data: { url: d.url || './admin.html', orderId: d.orderId || null }
  }));
});

self.addEventListener('notificationclick', e=>{
  const d = e.notification.data || {};
  e.notification.close();
  const target = d.url || './admin.html';
  e.waitUntil((async ()=>{
    const all = await self.clients.matchAll({ type:'window', includeUncontrolled:true });
    for (const c of all){
      if (c.url.indexOf('admin.html') !== -1){
        try{ c.postMessage({ type:'openOrder', id: d.orderId }); }catch(err){}
        try{ await c.focus(); }catch(err){}
        return;
      }
    }
    const w = await self.clients.openWindow(target);
    return w;
  })());
});
