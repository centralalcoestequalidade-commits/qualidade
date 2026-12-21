const CACHE='coleta-qualidade-v49';
const SHELL=['./','./index.html','./styles.css','./src/app.js','./src/admin-records.js','./src/record-calculations.js','./src/harvest-dashboard.js','./src/harvest-dashboard-data.js','./src/borer-dashboard.js','./src/borer-dashboard-data.js','./src/db.js','./src/formulas.js','./src/expression.js','./src/dynamic.js','./src/supabase.js','./manifest.webmanifest','./assets/icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))});
