'use strict';
/* Messages aux clients (dépôt, départ, arrivée, remise) et lien de suivi en ligne.
   Trois façons d'envoyer : la carte SIM de ce téléphone (Android), le serveur, ou à la main. */
const ETAPES_MSG={enreg:'Dépôt du colis',route:'Départ du véhicule',arrive:'Arrivée à destination',livre:'Remise au destinataire'};
const QUI={s:'Expéditeur',r:'Destinataire',v:'Voyageur'};
const ETAPES_MSG_AUTRES={},etapeMsg=s=>ETAPES_MSG[s]||ETAPES_MSG_AUTRES[s]||s;
const ETATS={attente:'En attente',envoi:'Envoi…',envoye:'Envoyé',ouvert:'Ouvert',amain:'À envoyer',doute:'Non confirmé',echec:'Échec'};
/* Alphabet des SMS : hors de lui, un SMS ne contient plus que 70 caractères au lieu de 160. */
const smsNet=s=>String(s).replace(/[\u00a0\u202f]/g,' ').replace(/[’‘]/g,"'").replace(/[«»“”]/g,'"').replace(/[–—]/g,'-').replace(/→/g,'>').replace(/°/g,'o').replace(/œ/g,'oe').replace(/[^\x20-\x7eéèàùìòÉÇÑñäöüÄÖÜ\n]/g,c=>c.normalize('NFD').replace(/[^\x20-\x7e]/g,'')).replace(/[`^{}\\[\]~|]/g,'');

/* Page publique : la clé est dans le lien, après le #, et n'est jamais envoyée au serveur, qui ne peut donc rien lire.
   La page ne contient ni noms, ni téléphones des clients, ni contenu, ni prix. */
const sha256=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
const Suivi={
  async jeton(id){const h=await mac('suivi:'+id),a='abcdefghijkmnpqrstuvwxyz23456789';let s='';for(let i=0;i<12;i++)s+=a[parseInt(h.substr(i*2,2),16)%32];return s},
  async lien(id){return Sync.on()?DB.cfg.sync.url+'/s#'+await Suivi.jeton(id):''},
  async public(p){const j=await Suivi.jeton(p.id),iv=crypto.getRandomValues(new Uint8Array(12)),k=await crypto.subtle.importKey('raw',await sha256('cle:'+j),'AES-GCM',false,['encrypt']);
    const o={n:p.id,de:p.from,a:p.to,e:p.status,h:p.hist.filter(h=>h.note!=='Fiche modifiée').slice(-40).map(h=>[h.s,h.t,h.lieu||h.ag||'',h.lieu?1:0]),v:{nom:DB.cfg.company,tel:DB.cfg.tel||'',couleur:MARQUE.couleur,accent:MARQUE.accent}};
    const c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(o))));return{t:hex(await sha256('id:'+j)).slice(0,32),d:btoa(String.fromCharCode(...iv,...c))}}
};

const Msg={liste:[],actif:false,credit:null,dernier:0,
  regles:()=>({enreg:1,route:0,arrive:1,livre:1,...(DB.cfg.msg||{})}),
  sim:()=>!!(window.Android&&Android.smsAuto),
  modes(){return[...(Msg.sim()?[['sim','Automatique, avec la carte SIM de ce téléphone']]:[]),...(Msg.credit!==null?[['serveur','Automatique, par Internet']]:[]),['main',Web.pc?'À la main (WhatsApp)':'À la main (WhatsApp ou SMS)'],['non','Ne rien envoyer']]},
  mode(){const m=Msg.modes().map(x=>x[0]);return m.includes(Msg.choix)?Msg.choix:m[0]},
  async charger(){Msg.liste=(await DB.get('kv','msgs')||[]).map(x=>x.e==='envoi'?{...x,e:'doute'}:x);Msg.choix=await DB.get('kv','msgmode')||'';const c=await DB.get('kv','msgcredit');Msg.credit=c===undefined?null:c;Msg.pomper()},
  garder(){Msg.liste=Msg.liste.slice(-500);return DB.put([['kv','msgs',Msg.liste]])},
  de:id=>Msg.liste.filter(x=>x.p===id),
  rates:()=>Msg.liste.filter(x=>['echec','doute','amain'].includes(x.e)),
  async texte(p,etape,qui){const c=DB.cfg.company,l=await Suivi.lien(p.id),s=l?' Suivi: '+l:'',d=due(p)?` Reste à payer: ${money(due(p))}.`:'';
    const code=qui==='r'?` Code retrait: ${await pickupCode(p.id)}.`:'';
    const t={enreg:{s:`${c}: colis ${p.id} enregistré pour ${p.rname}, ${p.from} vers ${p.to}.`,r:`${c}: ${p.sname} vous envoie le colis ${p.id} à ${p.to}.${d}${code}`},
      route:{s:`${c}: votre colis ${p.id} est en route vers ${p.to}.`,r:`${c}: votre colis ${p.id} est en route vers ${p.to}.`},
      arrive:{s:`${c}: votre colis ${p.id} est arrivé à ${p.to}. ${p.rname} est prévenu(e).`,r:`${c}: votre colis ${p.id} est arrivé à ${p.to}.${d}${code} Venez avec une pièce d'identité.`},
      livre:{s:`${c}: votre colis ${p.id} a été remis à ${p.delivery?p.delivery.name:p.rname}. Merci.`,r:`${c}: votre colis ${p.id} vous a été remis. Merci.`}}[etape][qui];
    return smsNet(t+(etape==='livre'?'':s))},
  /* Appelé après chaque étape, sur le téléphone qui l'a faite : un seul envoi par personne et par étape. */
  async prevenir(ps,etape){const m=Msg.mode();if(m==='non'||!Msg.regles()[etape])return[];const neufs=[];
    for(const p of ps){const vus=new Set();for(const q of['r','s']){const tel=p[q+'tel'],i=p.id+'|'+etape+'|'+q,n=intl(tel);if(digits(tel).length<6||vus.has(n)||Msg.liste.some(x=>x.i===i))continue;vus.add(n);
      neufs.push({i,p:p.id,s:etape,q,tel,x:await Msg.texte(p,etape,q),e:m==='main'?'amain':'attente',t:Date.now()})}}
    if(neufs.length){Msg.liste.push(...neufs);await Msg.garder();Msg.pomper()}return m==='main'?neufs:[]},
  num:t=>/^\s*(\+|00)/.test(t)||digits(DB.cfg.cc)?'+'+intl(t):digits(t),
  async pomper(){if(Msg.actif||!DB.cfg)return;Msg.actif=true;clearTimeout(Msg.minuterie);let plusTard=0;
    try{for(;;){const m=Msg.mode();let l=Msg.liste.filter(x=>x.e==='attente'&&!(x.apres>Date.now()));if(!l.length||m==='non'||m==='main')break;
        if(m==='sim'){const x=l[0],pause=Msg.dernier+2500-Date.now();if(pause>0)await new Promise(r=>setTimeout(r,pause)); /* Android bloque au-delà de 30 SMS par minute */
          x.e='envoi';await Msg.garder();const r=await new Promise(ok=>{Msg.retour={i:x.i,ok};Android.smsAuto(x.i,Msg.num(x.tel),x.x);setTimeout(()=>ok('doute'),90000)});Msg.retour=null;Msg.dernier=Date.now();
          if(r==='reseau'){x.e='attente';x.apres=Date.now()+120000;x.m='Pas de réseau, nouvel essai automatique.'}else{x.e=r==='ok'?'envoye':r==='doute'?'doute':'echec';x.m=r==='refus'?'Autorisez l’envoi de SMS dans les réglages du téléphone.':r==='echec'?'Vérifiez le crédit de la carte SIM.':'';x.t=Date.now()}}
        else{l=l.slice(0,20);let r;try{for(const x of l)x.k=x.k||await Sync.sid('sms:'+x.i);r=await Sync.call('/v1/sms',{msgs:l.map(x=>({i:x.k,tel:Msg.num(x.tel),x:x.x}))})}catch(e){l.forEach(x=>{if(e.offline)x.apres=Date.now()+60000;else{x.e='echec';x.m=e.message}});await Msg.garder();continue}
          l.forEach(x=>{const k=r.r[x.k];x.e=k==='ok'?'envoye':k==='doute'?'doute':'echec';x.m=k==='credit'?'Crédit SMS épuisé.':'';x.t=Date.now()});await Msg.regler(r.credit)}
        await Msg.garder();Msg.vue()}
      const a=Msg.liste.filter(x=>x.e==='attente');if(a.length)plusTard=Math.max(5000,Math.min(...a.map(x=>x.apres||0))-Date.now())}
    finally{Msg.actif=false}
    if(plusTard)Msg.minuterie=setTimeout(Msg.pomper,plusTard);Msg.vue()},
  async regler(c){c=typeof c==='number'?c:null;if(c===Msg.credit)return;Msg.credit=c;await DB.put([['kv','msgcredit',c===null?undefined:c]])},
  vue(){if(typeof me!=='undefined'&&me)['parcel','messages','home'].forEach(v=>refresh(v))},
  ligne(x){const f=['echec','doute'].includes(x.e);return`<li><div><b>${etapeMsg(x.s)}</b><span>${QUI[x.q]}${x.m?' · '+esc(x.m):''}</span></div>${x.e==='amain'||f?`<button class="mini-btn" data-a="msgOuvrir" data-v="${esc(x.i)}">Envoyer</button>`:`<i class="tag ${x.e==='envoye'||x.e==='ouvert'?'livre':''}" style="font-style:normal">${ETATS[x.e]}</i>`}</li>`},
  carte(id){const l=Msg.de(id);return l.length?`<div class="card"><h2>Messages aux clients</h2><ul class="msgs">${l.map(Msg.ligne).join('')}</ul></div>`:''},
  feuille(l){if(!l.length)return;const p=DB.parcels.get(l[0].p);sheet(`<h2>Prévenir les clients</h2>${l.map(x=>`<p class="msg-qui"><b>${QUI[x.q]}</b> ${esc(x.nom||p[x.q+'name'])}</p><div class="row">${B('WhatsApp','msgWa',x.i,'p')}${Web.pc?'':B('SMS','msgSms',x.i)}</div>`).join('')}${B('Terminé','close')}`)},
  async partir(i,par){const x=Msg.liste.find(m=>m.i===i);if(!x)return;if(par==='wa')need(/^\s*(\+|00)/.test(x.tel)||DB.cfg.cc,'Ajoutez l’indicatif pays dans les paramètres.');
    x.e='ouvert';x.m='';x.t=Date.now();await Msg.garder();par==='wa'?Native.whatsapp(x.tel,x.x):Native.sms(x.tel,x.x)}
};
/* Réponse d'Android : ok, reseau, refus ou echec. */
window.nativeSms=(i,r)=>{if(Msg.retour&&Msg.retour.i===i)Msg.retour.ok(r)};
addEventListener('online',()=>{Msg.liste.forEach(x=>{if(x.e==='attente')delete x.apres});Msg.pomper()});
