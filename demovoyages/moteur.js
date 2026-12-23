'use strict';
/* Règles des voyages : départs, places, réservations. Le même code sert au serveur et à la démonstration sans serveur.
   "s" est le rangement : voyage(), ecrire(v), resa(h), depart(ligne,jour), poser(r), expirer(t), num(n). */
(function(ex){
class Refus extends Error{constructor(c,m){super(m);this.s=c}}
const non=(c,m)=>{throw new Refus(c,m)},txt=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'',ent=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const JOUR=/^20\d\d-[01]\d-[0-3]\d$/,HEURE=/^([01]\d|2[0-3]):[0-5]\d$/,ID=/^[0-9a-f]{8}$/;
const vide=()=>({infos:null,lignes:[],modifs:{}});
/* Le jour et l'heure sont ceux de la société, quel que soit le réglage du téléphone. */
const instant=(v,jour,heure)=>Date.parse(jour+'T'+heure+':00Z')-v.infos.decal*6e4;
const aujourdhui=(v,t)=>new Date(t+v.infos.decal*6e4).toISOString().slice(0,10);
function nettoyer(x){const i=x&&x.infos;if(!i||!Array.isArray(x.lignes)||x.lignes.length>200)non(400,'Réglages invalides.');
  if(!ent(i.decal,-840,840)||!ent(i.presentation,0,600)||!ent(i.annulation,0,720)||!ent(i.limite,0,720)||!ent(i.horizon,1,90))non(400,'Règles invalides.');
  const c=v=>/^#[0-9a-f]{6}$/i.test(v)?v:'';
  return{infos:{nom:txt(i.nom,50),tel:txt(i.tel,30),couleur:c(i.couleur),accent:c(i.accent),monnaie:txt(i.monnaie,8),decal:i.decal,presentation:i.presentation,annulation:i.annulation,limite:i.limite,horizon:i.horizon,annonce:txt(i.annonce,300),pub:txt(i.pub,200),
      consignes:(Array.isArray(i.consignes)?i.consignes:[]).slice(0,12).map(a=>[txt(a[0],40),txt(a[1],600)]).filter(a=>a[1]),agences:(Array.isArray(i.agences)?i.agences:[]).slice(0,60).map(a=>({nom:txt(a.nom,30),adresse:txt(a.adresse,120),tel:txt(a.tel,30)}))},
    lignes:x.lignes.map(l=>{if(!ID.test(l.id)||!txt(l.de,30)||!txt(l.a,30)||l.de===l.a||!HEURE.test(l.heure)||!ent(l.jours,1,127)||!ent(l.prix,0,1e8)||!ent(l.places,1,120))non(400,'Ligne invalide.');return{id:l.id,de:txt(l.de,30),a:txt(l.a,30),heure:l.heure,jours:l.jours,prix:l.prix,places:l.places,actif:l.actif?1:0}})}}
const cle=(l,j)=>l+'|'+j;
/* Un départ = une ligne + un jour, avec ses changements éventuels. */
function depart(s,v,idl,jour){const l=v.lignes.find(x=>x.id===idl);if(!l||!JOUR.test(jour)||isNaN(Date.parse(jour)))return null;const m=v.modifs[cle(idl,jour)]||{};
  if(!(l.jours>>new Date(jour+'T00:00Z').getUTCDay()&1)&&!s.depart(idl,jour).length)return null;
  const heure=m.heure||l.heure,places=m.places||l.places,pris=s.depart(idl,jour).flatMap(r=>r.sieges);
  return{ligne:l.id,jour,de:l.de,a:l.a,heure,prix:l.prix,places,pris,libres:Math.max(0,places-pris.length),annule:m.annule?1:0,actif:l.actif,t:instant(v,jour,heure)}}
function sieges(d,n){const o=[];for(let i=1;i<=d.places&&o.length<n;i++)if(!d.pris.includes(i))o.push(i);return o.length===n?o:null}
const ferme=(v,d)=>d.t-v.infos.limite*36e5;
const M={
  regler(s,b){const v=s.voyage()||vide(),n=nettoyer(b);s.ecrire({...v,...n});return{}},
  /* recherche du voyageur */
  chercher(s,b,t){const v=s.voyage();if(!v||!v.infos)non(404,'Les réservations ne sont pas encore ouvertes.');if(!JOUR.test(b.jour||''))non(400,'Date invalide.');s.expirer(t);const j=aujourdhui(v,t),max=new Date(Date.parse(j)+v.infos.horizon*864e5).toISOString().slice(0,10);if(b.jour<j||b.jour>max)return{departs:[]};
    return{departs:v.lignes.filter(l=>l.actif&&(!b.de||l.de===b.de)&&(!b.a||l.a===b.a)).map(l=>depart(s,v,l.id,b.jour)).filter(d=>d&&d.t>t).sort((x,y)=>x.t-y.t).map(({pris,...d})=>({...d,ferme:ferme(v,d)<=t?1:0}))}},
  reserver(s,b,t,agent){const v=s.voyage();if(!v||!v.infos)non(404,'Les réservations ne sont pas encore ouvertes.');const deja=s.resa(b.h);if(deja)return M.vue(s,v,deja,t);
    if(!ent(b.n,1,agent?20:5))non(400,'Nombre de places invalide.');if(typeof b.d!=='string'||b.d.length>4000||typeof b.c!=='string'||b.c.length>4000)non(400,'Réservation invalide.');
    s.expirer(t);const d=depart(s,v,b.ligne,b.jour);if(!d||(!d.actif&&!agent))non(404,'Ce départ n’existe pas.');if(d.annule)non(409,'Ce départ est annulé.');if(d.t<=t&&!agent)non(409,'Ce véhicule est déjà parti.');if(d.t<t-12*36e5)non(409,'Ce véhicule est déjà parti.');
    const max=new Date(Date.parse(aujourdhui(v,t))+v.infos.horizon*864e5).toISOString().slice(0,10);if(b.jour>max)non(409,'Cette date n’est pas encore ouverte.');const f=ferme(v,d);if(!agent&&f<=t)non(409,'Les réservations en ligne sont fermées pour ce départ. Appelez l’agence.');
    const si=sieges(d,b.n);if(!si)non(409,d.libres?`Il ne reste que ${d.libres} place(s).`:'Ce départ est complet.');let num;do num=s.alea();while(s.num(num));
    const paye=agent&&b.paye?1:0,r={h:b.h,num,ligne:d.ligne,jour:d.jour,n:b.n,sieges:si,etat:'ok',paye,monte:0,rembourse:0,prix:d.prix,d:b.d,c:b.c,p:agent&&typeof b.p==='string'?b.p.slice(0,4000):'',exp:!paye&&f>t?f:0,cree:t,src:agent?'agence':'ligne'};s.poser(r);return M.vue(s,v,r,t)},
  /* ce que voit le voyageur */
  vue(s,v,r,t){const d=depart(s,v,r.ligne,r.jour)||{},an=d.t-v.infos.annulation*36e5;return{num:r.num,etat:d.annule&&r.etat==='ok'?'supprime':r.etat,paye:r.paye,monte:r.monte,rembourse:r.rembourse,n:r.n,sieges:r.sieges,prix:r.prix,ligne:r.ligne,jour:r.jour,de:d.de,a:d.a,heure:d.heure,t:d.t,exp:r.exp,annulable:r.etat==='ok'&&!r.monte&&t<an?an:0,c:r.c}},
  billet(s,b,t){s.expirer(t);const r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');return M.vue(s,s.voyage(),r,t)},
  annuler(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');if(r.etat==='annule')return M.vue(s,v,r,t);const x=M.vue(s,v,r,t);if(x.etat==='ok'&&!x.annulable)non(409,`L’annulation en ligne ferme ${v.infos.annulation} h avant le départ. Appelez l’agence.`);if(r.etat!=='ok')non(409,'Cette réservation est déjà fermée.');s.poser({...r,etat:'annule'});return M.vue(s,v,s.resa(b.h),t)},
  changer(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');if(r.ligne===b.ligne&&r.jour===b.jour)return M.vue(s,v,r,t);const x=M.vue(s,v,r,t);if(r.etat!=='ok'||r.monte)non(409,'Cette réservation est fermée.');if(x.etat==='ok'&&!x.annulable)non(409,`Le changement en ligne ferme ${v.infos.annulation} h avant le départ. Appelez l’agence.`);
    const d=depart(s,v,b.ligne,b.jour),max=new Date(Date.parse(aujourdhui(v,t))+v.infos.horizon*864e5).toISOString().slice(0,10);if(!d||!d.actif||d.annule||b.jour>max||ferme(v,d)<=t||d.t<=t)non(409,'Ce départ n’est pas disponible.');if(d.de!==x.de||d.a!==x.a)non(409,'Choisissez un départ sur le même trajet.');if(d.prix!==r.prix)non(409,'Le prix est différent : appelez l’agence.');
    const si=sieges(d,r.n);if(!si)non(409,'Il n’y a plus assez de places.');const f=ferme(v,d);s.poser({...r,ligne:d.ligne,jour:d.jour,sieges:si,exp:r.paye?0:f});return M.vue(s,v,s.resa(b.h),t)},
  /* agents : annuler un départ, changer l'heure ou le nombre de places d'un seul jour */
  modifier(s,b,t){const v=s.voyage();s.expirer(t);const d=v&&v.infos&&depart(s,v,b.ligne,b.jour);if(!d)non(404,'Ce départ n’existe pas.');const m={};if(b.annule)m.annule=1;if(b.heure){if(!HEURE.test(b.heure))non(400,'Heure invalide.');m.heure=b.heure}
    if(b.places){if(!ent(b.places,1,120))non(400,'Nombre de places invalide.');if(d.pris.some(x=>x>b.places))non(409,'Des sièges au-delà de ce nombre sont déjà réservés.');m.places=b.places}
    const mo={...v.modifs},j=new Date(t-10*864e5).toISOString().slice(0,10);for(const k in mo)if(k.split('|')[1]<j)delete mo[k];if(Object.keys(m).length)mo[cle(b.ligne,b.jour)]=m;else delete mo[cle(b.ligne,b.jour)];s.ecrire({...v,modifs:mo});return{}},
  agir(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Réservation introuvable.');const p=typeof b.p==='string'?b.p.slice(0,4000):r.p,x={...r};
    if(b.a==='payer'){if(r.paye)non(409,'Déjà payé.');if(r.etat==='expire'){const d=depart(s,v,r.ligne,r.jour),si=d&&!d.annule&&sieges(d,r.n);if(!si)non(409,'Les places ont été reprises : ce départ est complet.');x.etat='ok';x.sieges=si}else if(r.etat!=='ok')non(409,'Cette réservation est annulée.');x.paye=1;x.exp=0;x.p=p}
    else if(b.a==='monter'){if(r.monte)return{};if(r.etat!=='ok')non(409,'Cette réservation est fermée.');if(!r.paye)non(409,'Ce billet n’est pas payé.');x.monte=1}
    else if(b.a==='descendre')x.monte=0;
    else if(b.a==='annuler'){if(r.monte)non(409,'Ce passager est déjà à bord.');x.etat='annule'}
    else if(b.a==='rembourser'){if(!r.paye||r.rembourse)non(409,'Rien à rembourser.');const d=depart(s,v,r.ligne,r.jour);if(r.etat==='ok'&&!(d&&d.annule))non(409,'Annulez d’abord la réservation.');x.etat='annule';x.rembourse=1;x.p=p}
    else non(400,'Action inconnue.');s.poser(x);return{}}
};
ex.Voyage={M,Refus,vide,depart,aujourdhui};
})(typeof module==='object'?module.exports:window);
