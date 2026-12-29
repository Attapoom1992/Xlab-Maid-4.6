// X-Lab maid: แคชออฟไลน์ (วางไว้โฟลเดอร์เดียวกับ index.html)
const CACHE = 'xlab-maid-v3';
const TAILWIND = 'https://cdn.tailwindcss.com/';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800;900&family=Prompt:wght@400;500;600;700&display=swap';

// โหลดเฉพาะไฟล์ที่ยังขาด แล้วบอกว่าครบหรือไม่
async function ensureAssets(repair) {
  const cache = await caches.open(CACHE);
  const opt = { ignoreVary: true };
  let ok = true;

  // Tailwind อ่านสถานะไม่ได้ (opaque) หน้าเว็บจะสั่ง repair ถ้าโหลดแล้วใช้งานไม่ได้
  try {
    if (repair || !(await cache.match(TAILWIND, opt))) {
      await cache.put(TAILWIND, await fetch(TAILWIND, { mode: 'no-cors', cache: 'reload' }));
    }
  } catch (err) { ok = false; }

  // ฟอนต์: เก็บทั้ง CSS และไฟล์ฟอนต์จริง เฉพาะที่โหลดสำเร็จ
  try {
    let css = await cache.match(FONT_CSS, opt);
    if (!css || css.type === 'opaque') {
      css = await fetch(FONT_CSS, { mode: 'cors', cache: 'reload' });
      if (!css.ok) throw new Error('font css');
      await cache.put(FONT_CSS, css.clone());
    }
    const files = [...(await css.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
    const results = await Promise.allSettled(files.map(async (url) => {
      if (await cache.match(url, opt)) return;
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) throw new Error('font file');
      await cache.put(url, res);
    }));
    if (!files.length || results.some((r) => r.status === 'rejected')) ok = false;
  } catch (err) { ok = false; }

  return ok;
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.add(new Request('./', { cache: 'reload' })).catch(() => {});
    await ensureAssets(false);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // ลบแคชแอปรุ่นเก่า (เว้น v2 ให้หน้าเว็บย้ายรูปออกก่อน)
  for (const name of await caches.keys()) {
    if (/^xlab-maid-v\d+$/.test(name) && name !== CACHE && name !== 'xlab-maid-v2') await caches.delete(name);
  }
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'ensure') return;
  e.waitUntil(ensureAssets(e.data.repair).then((ready) => e.ports[0].postMessage({ ready })));
});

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
    const cached = await cache.match(req, { ignoreVary: url.origin !== location.origin }) ||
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
