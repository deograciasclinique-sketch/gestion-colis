'use strict';
/* Données, sécurité, QR et accès aux fonctions du téléphone. */
const STATUS={enreg:'Enregistré',route:'En route',arrive:'Arrivé',livre:'Livré',retour:'Retourné',annule:'Annulé'};
const METHODS=['Espèces','Mobile Money','Carte','Virement'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const digits=s=>String(s||'').replace(/\D/g,'');
const fdate=t=>new Date(t).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
const dayKey=t=>{const d=new Date(t),z=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())};
const money=n=>String(Math.round(n||0)).replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0')+'\u00a0'+(DB.cfg?DB.cfg.currency:MARQUE.monnaie);
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const randHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const newDevice=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return [...crypto.getRandomValues(new Uint8Array(4))].map(x=>a[x%32]).join('')};

const DB={cfg:null,users:[],parcels:new Map(),trips:[],h:null,
  open(){return new Promise((ok,ko)=>{const r=indexedDB.open(Web.base,2);
    r.onupgradeneeded=()=>['kv','parcels','media','sync'].forEach(s=>r.result.objectStoreNames.contains(s)||r.result.createObjectStore(s));
    r.onsuccess=()=>{DB.h=r.result;ok()};r.onerror=()=>ko(r.error)})},
  /* writes: [[store,key,value|undefined]] dans une seule transaction */
  put(writes,clear){return new Promise((ok,ko)=>{const t=DB.h.transaction(['kv','parcels','media','sync'],'readwrite');
    if(clear)['kv','parcels','media','sync'].forEach(s=>t.objectStore(s).clear());
    for(const [s,k,v] of writes)v===undefined?t.objectStore(s).delete(k):t.objectStore(s).put(v,k);
    t.oncomplete=()=>ok();t.onerror=t.onabort=()=>ko(t.error||new Error('Enregistrement impossible'))})},
  get(s,k){return new Promise((ok,ko)=>{const r=DB.h.transaction(s).objectStore(s).get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)})},
  all(s){return new Promise((ok,ko)=>{const o=[],r=DB.h.transaction(s).objectStore(s).openCursor();
    r.onsuccess=()=>{const c=r.result;if(c){o.push([c.key,c.value]);c.continue()}else ok(o)};r.onerror=()=>ko(r.error)})},
  async load(){DB.cfg=await DB.get('kv','cfg')||null;DB.users=await DB.get('kv','users')||[];DB.trips=await DB.get('kv','trips')||[];
    DB.parcels=new Map(await DB.all('parcels'));await Sync.load()},
  /* La mémoire est mise à jour avant l'écriture : une synchronisation simultanée voit toujours le dernier état. */
  async saveCfg(c){const ch=DB.cfg&&c.rev!==DB.cfg.rev;DB.cfg=c;await DB.put([['kv','cfg',c],...(ch?Sync.marks('c'):[])]);if(ch)Sync.soon()},
  async saveUser(u){DB.users=DB.users.some(x=>x.id===u.id)?DB.users.map(x=>x.id===u.id?u:x):[...DB.users,u];await DB.put([['kv','users',DB.users],...Sync.marks('u:'+u.id)]);Sync.soon()},
  async saveParcels(ps,extra=[]){const w=[];for(let p of ps){p=mergeParcel(DB.parcels.get(p.id),p);DB.parcels.set(p.id,p);w.push(['parcels',p.id,p],...Sync.marks('p:'+p.id))}await DB.put([...w,...extra]);Sync.soon()},
  saveParcel(p,extra){return DB.saveParcels([p],extra)},
  list(){return [...DB.parcels.values()].sort((a,b)=>b.created-a.created)}
};

/* --- Sécurité --- */
async function hashPin(pin,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256))}
async function makeUser(name,pin,role){const salt=randHex(12);return{id:randHex(6),name,role,salt,hash:await hashPin(pin,salt),active:true,rev:Date.now()}}
async function mac(text){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(DB.cfg.key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(text)))}
/* Code calculé avec la clé de la société : toute agence peut le vérifier sans Internet. */
async function pickupCode(id){return String(parseInt((await mac('retrait:'+id)).slice(0,12),16)%1000000).padStart(6,'0')}

/* --- Colis --- */
const paidSum=p=>p.payments.reduce((s,x)=>s+x.amount,0)+(p.prepaid||0);
const due=p=>['annule','retour'].includes(p.status)?0:Math.max(0,p.price-paidSum(p));
const step=(p,s,by,note)=>{p.status=s;p.hist=[...p.hist,{s,t:Date.now(),by,note:note||'',ag:DB.cfg.myAgency}]};
const clone=o=>JSON.parse(JSON.stringify(o));

/* --- QR --- */
qrcode.stringToBytes=s=>[...new TextEncoder().encode(s)];
function qrData(text){const q=qrcode(0,'M');q.addData(text);q.make();return q.createDataURL(6,24)}
async function parcelQR(p){const c=s=>String(s||'').slice(0,40);
  const b=JSON.stringify([p.id,Math.floor(p.created/1000),c(p.sname),c(p.stel),c(p.rname),c(p.rtel),c(p.from),c(p.to),c(p.nature),p.qty,p.weight,p.price,paidSum(p)]);
  return 'GC1|'+(await mac(b)).slice(0,20)+'|'+b}
async function readParcelQR(txt){const m=/^GC1\|([0-9a-f]{20})\|([\s\S]+)$/.exec(txt);if(!m)return{err:"Ce QR code n'est pas une étiquette de colis."};
  if((await mac(m[2])).slice(0,20)!==m[1])return{err:"Étiquette d'une autre société ou modifiée."};
  const a=JSON.parse(m[2]);
  return{p:{id:a[0],created:a[1]*1000,sname:a[2],stel:a[3],rname:a[4],rtel:a[5],from:a[6],to:a[7],nature:a[8],qty:a[9],weight:a[10],price:a[11],prepaid:a[12],
    value:0,payments:[],hist:[],status:'route',imported:true}}}
function configQR(){const c=DB.cfg;return 'GCC1|'+JSON.stringify([c.company,c.tel,c.currency,c.cc,c.agencies,c.key,c.terms,...(c.sync?[c.sync.url,c.sync.tenant]:[])])}
function readConfigQR(t){if(!t.startsWith('GCC1|'))return null;try{const a=JSON.parse(t.slice(5));
  if(!Array.isArray(a[4])||!/^[0-9a-f]{64}$/.test(a[5]))return null;
  return{company:a[0],tel:a[1],currency:a[2],cc:a[3],agencies:a[4],key:a[5],terms:a[6],...(a[7]&&/^https:\/\//.test(a[7])&&/^[0-9a-f]{12}$/.test(a[8])?{sync:{url:a[7],tenant:a[8]}}:{})}}catch(e){return null}}

/* --- Téléphone --- */
/* Pays où le 0 initial disparaît au format international. */
const TRUNK0=['20','27','32','33','41','44','49','212','213','233','234','243','250','251','254','255','256','260','261','263'];
function intl(tel){let t=String(tel||'').trim();if(t.startsWith('+'))return digits(t);if(t.startsWith('00'))return digits(t).slice(2);
  t=digits(t);const cc=digits(DB.cfg?DB.cfg.cc:MARQUE.indicatif);if(!cc)return t;if(t[0]==='0'&&TRUNK0.includes(cc))t=t.slice(1);return cc+t}
const A=window.Android;
const Native={
  print(title,html){(A||Web).print(title,html)},
  sms(tel,m){(A||Web).sms(tel,m)},
  whatsapp(tel,m){if(!digits(tel))return Native.partager(m);(A||Web).whatsapp(intl(tel),m)},
  /* sans destinataire : la personne le choisit dans WhatsApp */
  partager(m){A?A.whatsapp('',m):Web.partager(m)},
  call(tel){(A||Web).call(tel)},
  ouvrir(u){if(!/^https:\/\//.test(u))throw new Error('Adresse de paiement invalide.');if(A&&!A.ouvrir)throw new Error('Mettez l’application à jour pour payer en ligne.');(A||Web).ouvrir(u)},
  save(name,mime,text){(A||Web).save(name,mime,text)},
  buzz(){try{navigator.vibrate(80)}catch(e){}}
};

/* --- Sauvegarde --- */
async function backupText(){return JSON.stringify({app:'gestion-colis',v:1,date:Date.now(),cfg:DB.cfg,users:DB.users,trips:DB.trips,parcels:DB.list(),media:await DB.all('media')})}
async function restoreText(t){let b;try{b=JSON.parse(t)}catch(e){throw new Error('Fichier illisible.')}
  if(b.app!=='gestion-colis'||b.v!==1||!b.cfg||!Array.isArray(b.users)||!b.users.length||!Array.isArray(b.parcels)||!Array.isArray(b.media)||!Array.isArray(b.trips))throw new Error("Ce fichier n'est pas une sauvegarde de l'application.");
  /* nouveau code d'appareil : aucun numéro déjà imprimé ne peut être réattribué */
  b.cfg.device=newDevice();b.cfg.seq=0;
  await DB.put([['kv','cfg',b.cfg],['kv','users',b.users],['kv','trips',b.trips],...b.parcels.map(p=>['parcels',p.id,p]),...b.media.map(m=>['media',m[0],m[1]])],true);
  await DB.load();if(Sync.on()){await Sync.markAll();Sync.soon(100)}}
const csvCell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s)&&!/^-?\d+$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
