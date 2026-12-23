'use strict';
/* Synchronisation entre agences : fusion sans perte, données chiffrées sur le téléphone. */
const RANK={enreg:0,route:1,annule:2,arrive:3,retour:4,livre:5};
const stable=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(x=>[x,v[x]])):v);
const newer=(a,b)=>(a.rev||0)!==(b.rev||0)?((a.rev||0)>(b.rev||0)?a:b):(stable(a)>=stable(b)?a:b);
const FLOW=['hist','payments','status','delivery','vehicle'];
const baseOf=p=>{const o={...p};FLOW.forEach(k=>delete o[k]);return o};
const union=(a,b,key)=>{const m=new Map();for(const x of [...a,...b]){const k=key(x),o=m.get(k);if(!o||stable(x)>stable(o))m.set(k,x)}return [...m.entries()].sort((x,y)=>x[1].t-y[1].t||(x[0]<y[0]?-1:1)).map(x=>x[1])};
/* Même résultat quel que soit l'ordre d'arrivée des modifications. */
function mergeParcel(a,b){if(!a)return b;if(!b)return a;
  const A=baseOf(a),B=baseOf(b),base=!!a.imported!==!!b.imported?(a.imported?B:A):newer(A,B);
  const o={...base,hist:union(a.hist,b.hist,x=>[x.t,x.s,x.by,x.note].join('|')),payments:union(a.payments,b.payments,x=>x.id||[x.t,x.amount,x.by,x.method].join('|')),status:RANK[a.status]>=RANK[b.status]?a.status:b.status};
  const v=[a.vehicle,b.vehicle].filter(Boolean).sort().pop();if(v)o.vehicle=v;
  const d=[a.delivery,b.delivery].filter(Boolean).sort((x,y)=>x.t-y.t||(stable(x)<stable(y)?-1:1))[0];if(d)o.delivery=d;
  return o}
const SHARED=['company','tel','currency','cc','agencies','terms','rev','msg','voy'];
const shared=c=>Object.fromEntries(SHARED.map(k=>[k,c[k]??(k==='rev'?0:'')]));

const Sync={map:new Map(),cursor:0,epoch:'',running:null,again:false,state:'',last:0,timer:0,gen:0,
  on:()=>!!(DB.cfg&&DB.cfg.sync),
  pending(){let n=0;for(const [k,x] of Sync.map)if(x.n&&k[0]!=='m')n++;return n},
  mark(k){const o=Sync.map.get(k)||{s:0,n:0},x={s:o.s,n:o.n+1};Sync.map.set(k,x);return['sync',k,x]},
  marks(...ks){return Sync.on()?ks.map(Sync.mark):[]},
  markMedia(id,m){return Sync.on()?['photo','sign'].filter(t=>m[t]&&!Sync.map.has('m:'+id+':'+t)).map(t=>Sync.mark('m:'+id+':'+t)):[]},
  async markAll(){const w=[],p=[];for(const [id,m] of await DB.all('media')){const q=DB.parcels.get(id);if(q&&m.photo&&!q.ph){const n={...q,ph:1};DB.parcels.set(id,n);p.push(['parcels',id,n])}w.push(...['photo','sign'].filter(t=>m[t]).map(t=>'m:'+id+':'+t))}
    Sync.gen++;Sync.map.clear();Sync.cursor=0;const ks=['c',...DB.users.map(u=>'u:'+u.id),...DB.trips.map(t=>'t:'+t.id),...[...DB.parcels.keys()].map(i=>'p:'+i),...w];
    await DB.put([...p,['kv','cursor',0],...ks.map(Sync.mark)])},
  async local(k){const i=k.slice(2);if(k==='c')return shared(DB.cfg);if(k[0]==='u')return DB.users.find(x=>x.id===i);if(k[0]==='t')return DB.trips.find(x=>x.id===i);if(k[0]==='p')return DB.parcels.get(i);
    const j=i.lastIndexOf(':');return(await DB.get('media',i.slice(0,j))||{})[i.slice(j+1)]},
  /* --- chiffrement --- */
  async aes(){if(Sync.keyFor!==DB.cfg.key){const h=await mac('sync:chiffrement');Sync.key=await crypto.subtle.importKey('raw',new Uint8Array(h.match(/../g).map(x=>parseInt(x,16))),'AES-GCM',false,['encrypt','decrypt']);Sync.keyFor=DB.cfg.key}return Sync.key},
  sid:async k=>(await mac('sync:fiche:'+k)).slice(0,32),
  token:()=>mac('sync:jeton'),
  async seal(k,sid,v){const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(sid)},await Sync.aes(),new TextEncoder().encode(JSON.stringify([k,v]))));
    let s='';for(const p of [iv,c])for(let i=0;i<p.length;i+=8192)s+=String.fromCharCode.apply(null,p.subarray(i,i+8192));return btoa(s)},
  async unseal(sid,d){const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:new TextEncoder().encode(sid)},await Sync.aes(),b.subarray(12))))},
  async call(p,body,url=DB.cfg.sync.url,open){const h={'content-type':'application/json'};if(!open)h.authorization='Bearer '+DB.cfg.sync.tenant+'.'+await Sync.token();
    const c=new AbortController(),t=setTimeout(()=>c.abort(),45000);let r,j;try{r=await fetch(url+p,{method:'POST',headers:h,body:JSON.stringify(body),signal:c.signal,cache:'no-store'});j=await r.json()}catch(e){const x=new Error('Pas de connexion au serveur.');x.offline=true;throw x}finally{clearTimeout(t)}
    if(!r.ok)throw new Error(j.e||'Erreur du serveur.');return j},
  /* --- échanges --- */
  async apply(list,gen){const w=[];let users=false,trips=false;
    const got=[];for(const r of list){try{got.push([r.seq,...await Sync.unseal(r.k,r.d)])}catch(e){console.warn('Fiche illisible ignorée')}}
    if(gen!==Sync.gen)return false;
    /* à partir d'ici, aucune attente avant l'écriture : une saisie locale ne peut pas s'intercaler */
    for(const [seq,k,v] of got){const o=Sync.map.get(k)||{s:0,n:0};if(o.s>=seq)continue;const i=k.slice(2);let m;
      if(k==='c'){m=newer(shared(DB.cfg),v);DB.cfg={...DB.cfg,...m};if(!DB.cfg.agencies.includes(DB.cfg.myAgency))DB.cfg.myAgency=DB.cfg.agencies[0];w.push(['kv','cfg',DB.cfg])}
      else if(k[0]==='u'){const c=DB.users.find(x=>x.id===i);m=c?newer(c,v):v;DB.users=c?DB.users.map(x=>x===c?m:x):[...DB.users,m];users=true}
      else if(k[0]==='t'){m=DB.trips.find(x=>x.id===i)||v;if(m===v){DB.trips=[...DB.trips,v].sort((a,b)=>a.t-b.t);trips=true}}
      else if(k[0]==='p'){m=mergeParcel(DB.parcels.get(i),v);DB.parcels.set(i,m);w.push(['parcels',i,m])}else continue;
      const x={s:seq,n:stable(m)===stable(v)?0:o.n+1};Sync.map.set(k,x);w.push(['sync',k,x])}
    if(users)w.push(['kv','users',DB.users]);if(trips)w.push(['kv','trips',DB.trips]);if(w.length)await DB.put(w);return w.length>0},
  async round(){let changed=false,start=true,gen=Sync.gen,stuck=0;for(let turn=0;turn<2000;turn++){
      const push=[],sent=new Map();let size=0;
      /* on lit d'abord, on envoie ensuite : moins de conflits */
      if(!start){const ks=[...Sync.map].filter(([,x])=>x.n).sort((a,b)=>(a[0][0]==='m')-(b[0][0]==='m'));
        for(const [k,x] of ks){if(push.length>=60||size>1e6)break;const n=x.n,base=x.s,v=await Sync.local(k);if(v===undefined){Sync.map.set(k,{s:x.s,n:0});continue}
          const sid=await Sync.sid(k),d=await Sync.seal(k,sid,v);push.push({k:sid,base,d,m:k[0]==='m'?1:0,...(k[0]==='p'?{s:await Suivi.public(v)}:{})});sent.set(sid,[k,n]);size+=d.length}}
      const r=await Sync.call('/v1/sync',{depuis:Sync.cursor,push,app:{dev:DB.cfg.device,v:MARQUE.version||'',code:MARQUE.code||0,p:window.Android?'android':MARQUE.pc?'pc':'web',id:MARQUE.id||''}});await Msg.regler(r.sms);Sync.fin=r.fin||0;
      if(gen!==Sync.gen){Sync.again=true;return changed} /* données restaurées entre-temps : on recommence */
      if(Sync.epoch&&Sync.epoch!==r.epoque){await DB.put([['kv','epoch',r.epoque]]);Sync.epoch=r.epoque;await Sync.markAll();gen=Sync.gen;start=true;continue}
      stuck=r.conflits.length&&!Object.keys(r.ok).length?stuck+1:0;if(stuck>20)throw new Error('Une fiche du serveur est illisible.');
      const w=[];if(!Sync.epoch){Sync.epoch=r.epoque;w.push(['kv','epoch',r.epoque])}
      const done=(sid,seq)=>{const[k,n]=sent.get(sid),c=Sync.map.get(k),x={s:seq,n:c.n===n?0:c.n};Sync.map.set(k,x);w.push(['sync',k,x])};
      for(const sid in r.ok)done(sid,r.ok[sid]);
      for(const c of r.conflits)if(c.d===undefined)done(c.k,c.seq);else if(c.d===null){const k=sent.get(c.k)[0],x={s:0,n:Sync.map.get(k).n};Sync.map.set(k,x);w.push(['sync',k,x])}
      if(w.length)await DB.put(w);
      changed=await Sync.apply([...r.conflits.filter(c=>c.d),...r.fiches],gen)||changed;if(gen!==Sync.gen){Sync.again=true;return changed}
      if(r.curseur!==Sync.cursor){await DB.put([['kv','cursor',r.curseur]]);Sync.cursor=r.curseur}
      if(!r.suite){if(!start&&![...Sync.map.values()].some(x=>x.n))return changed;start=false}}
    return changed},
  run(){if(!Sync.on())return Promise.resolve();if(Sync.running){Sync.again=true;return Sync.running}
    Sync.running=(async()=>{let ch=false;try{ch=await Sync.round();Sync.state='';Sync.last=Date.now()}catch(e){Sync.state=e.message;if(!e.offline)console.warn(e.message)}
      finally{Sync.running=null}
      if(window.onSynced)window.onSynced(ch);if(Sync.again){Sync.again=false;Sync.soon()}})();return Sync.running},
  soon(ms=1200){clearTimeout(Sync.timer);Sync.timer=setTimeout(Sync.run,ms)},
  async media(id,types){const m={...(await DB.get('media',id)||{})},w=[];for(const t of types){const k='m:'+id+':'+t,sid=await Sync.sid(k),r=await Sync.call('/v1/media',{k:sid});if(r.d){const v=(await Sync.unseal(sid,r.d))[1];if(/^data:image\//.test(v)){m[t]=v;const x={s:1,n:0};Sync.map.set(k,x);w.push(['sync',k,x])}}}
    if(w.length)await DB.put([['media',id,m],...w]);return w.length>0},
  url(u){u=u.trim().replace(/\/+$/,'');if(!/^https?:/i.test(u))u='https://'+u;if(!/^https:\/\/[^\s/]+(\/[^\s?#]*)?$/i.test(u))throw new Error('Adresse du serveur invalide (https://…).');return u},
  async activate(url,code){url=Sync.url(url);const r=await Sync.call('/v1/activer',{code:code.toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/(.{4})(?=.)/g,'$1-'),jeton:await Sync.token()},url,true);
    Sync.epoch='';await DB.put([['kv','epoch','']]);await DB.saveCfg({...DB.cfg,sync:{url,tenant:r.id}});await Sync.markAll();await Sync.run()},
  async load(){Sync.map=new Map(await DB.all('sync'));Sync.cursor=await DB.get('kv','cursor')||0;Sync.epoch=await DB.get('kv','epoch')||''}
};
setInterval(()=>{if(!document.hidden)Sync.run()},30000);
addEventListener('online',()=>Sync.soon(300));document.addEventListener('visibilitychange',()=>{if(!document.hidden)Sync.soon(300)});
