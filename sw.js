// X-Lab maid: แคชออฟไลน์ (วางไว้โฟลเดอร์เดียวกับ index.html)
const CACHE = 'xlab-maid-v2';
const ASSETS = [
  'https://cdn.tailwindcss.com/',
  'https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800;900&family=Prompt:wght@400;500;600;700&display=swap'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.add(new Request('./', { cache: 'reload' })).catch(() => {});
    await Promise.allSettled(ASSETS.map(async (url) => cache.put(url, await fetch(url, { mode: 'no-cors' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  const isAsset = url.origin === location.origin ||
    ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname);
  if (req.method !== 'GET' || !isAsset) return; // ตัวนับผู้ใช้ออนไลน์ไม่ถูกแคช

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const save = async (res) => {
      if (res.ok || res.type === 'opaque') await cache.put(req, res.clone()).catch(() => {});
      return res;
    };
    const cached = await cache.match(req) ||
      (req.mode === 'navigate' ? await cache.match(req, { ignoreSearch: true }) || await cache.match('./') : undefined);

    // หน้าเว็บขอเช็กเวอร์ชันใหม่: ลองเน็ตก่อน ไม่มีเน็ตใช้แคช
    if (req.cache === 'no-cache' && url.origin === location.origin) {
      try { return await save(await fetch(req)); }
      catch (err) { if (cached) return cached; throw err; }
    }
    // นอกนั้นใช้แคชก่อน เปิดได้ทันทีแม้ไม่มีเน็ต
    return cached || save(await fetch(req));
  })());
});
