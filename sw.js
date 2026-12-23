// X-Lab maid service worker: ออนไลน์ใช้ไฟล์ล่าสุดเสมอ ออฟไลน์ใช้แคช
const CACHE = 'xlab-maid-v2'; // ต้องตรงกับชื่อแคชใน index.html

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || !/^https?:/.test(req.url)) return;
    const sameOrigin = new URL(req.url).origin === self.location.origin;

    e.respondWith((async () => {
        const cache = await caches.open(CACHE);
        try {
            let res = await (sameOrigin ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req));
            if (res.redirected) res = new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
            if (res.ok || res.type === 'opaque') {
                try { await cache.put(req.url, res.clone()); } catch (err) {}
            }
            // เซิร์ฟเวอร์ล่ม: ใช้ของเดิมในแคชถ้ามี
            if (res.status >= 500) return (await cache.match(req.url)) || res;
            return res;
        } catch (err) {
            const hit = (await cache.match(req.url)) ||
                (req.mode === 'navigate' ? await cache.match(req.url, { ignoreSearch: true }) : undefined);
            return hit || Response.error();
        }
    })());
});
