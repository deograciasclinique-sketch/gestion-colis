/* Garde l'application sur le téléphone : elle s'ouvre sans Internet. Une nouvelle version sert à l'ouverture suivante. */
const NOM="colis-demotransport-",VERSION="e3958d484d89",CACHE=NOM+VERSION,FICHIERS=["./","app.css","app.js","client.js","core.js","demo.js","depart.js","docs.js","guide.js","guides.js","icone-180.png","icone-192.png","icone-512.png","icone-masque-512.png","lib/jsQR.js","lib/qrcode.js","maj.js","manifest.webmanifest","marque.js","messages.js","moteur.js","ouverture.js","payer.js","plaintes.js","polices/barlow-semi-condensed-latin-600-normal.woff2","polices/barlow-semi-condensed-latin-700-normal.woff2","sync.js","voyages.js","web.js"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FICHIERS.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith(NOM)&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='maintenant')self.skipWaiting()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('.apk')||!u.href.startsWith(self.registration.scope))return;
  /* la vidéo n'est prise qu'à la première lecture, puis gardée */
  if(u.pathname.endsWith('.mp4'))return e.respondWith(caches.open(CACHE).then(c=>c.match(u.pathname).then(r=>r||fetch(u.pathname).then(x=>{if(x.status===200)c.put(u.pathname,x.clone()).catch(()=>{});return x}))));
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
