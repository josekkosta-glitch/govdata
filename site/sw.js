// GovData: funciona sin conexión con la última copia de los datos.
const C='govdata-v13';
const BASE=['./','index.html','municipios.json','villavicencio.json','govdata-logo.svg','icon-192.png','manifest.webmanifest','geo/25797.json','geo/50001.json','marca/govdata-dorado.svg','marca/avatar-gafas.svg','marca/avatar-celular.svg','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(BASE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  // Red primero (datos frescos cada día); si no hay señal, la copia guardada.
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))));
});
// Al tocar un aviso, abre GovData en el panel de la alcaldía.
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(w=>w.length?w[0].focus():self.clients.openWindow('./#premium')))});
