// GovData: funciona sin conexión con la última copia de los datos.
const C='govdata-v24';
const BASE=['./','index.html','municipios.json','estado.json','ramas.js','congreso.json','congreso-proyectos.json','senador/index.html','senador/senador.css','senador/senador.js','katy-abogados/index.html','katy-abogados/katy.css','katy-abogados/katy.js','villavicencio.json','govdata-logo.svg','icon-192.png','manifest.webmanifest','geo/25797.json','geo/50001.json','marca/govdata-dorado.svg','marca/avatar-gafas.svg','marca/avatar-celular.svg','icon-512.png','privacidad/','confidencialidad/','legal.css','legal.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(BASE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  const guarda=r=>{if(r&&r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r};
  const red=()=>fetch(e.request).then(guarda);
  if(e.request.mode==='navigate'){
    // Página: red primero, pero si la señal tarda más de 3 s abre la copia guardada (y la red la refresca para la próxima vez).
    const n=red();
    e.respondWith(new Promise(ok=>{let listo=false;const t=setTimeout(()=>caches.match(e.request,{ignoreSearch:true}).then(c=>c||caches.match('index.html')).then(c=>{if(c&&!listo){listo=true;ok(c)}}),3000);
      n.then(r=>{if(!listo){listo=true;clearTimeout(t);ok(r)}}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(c=>c||caches.match('index.html')).then(c=>{if(!listo){listo=true;clearTimeout(t);ok(c||Response.error())}}))}));
    return}
  // Paneles cifrados: siempre la versión vigente; la copia guardada solo sirve sin señal (así una contraseña cambiada deja de abrir).
  if(u.pathname.includes('/premium-muestra/')){e.respondWith(red().catch(()=>caches.match(e.request).then(c=>c||Response.error())));return}
  // Archivos y datos: abre al instante con la copia guardada y la actualiza en segundo plano.
  e.respondWith(caches.match(e.request).then(c=>{const n=red().catch(()=>c);if(c){e.waitUntil(n);return c}return n.then(r=>r||caches.match(e.request,{ignoreSearch:true})).then(r=>r||Response.error())}));
});
// Al tocar un aviso, abre GovData en el panel de la alcaldía.
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(w=>w.length?w[0].focus():self.clients.openWindow('./#premium')))});
