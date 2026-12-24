'use strict';
/* Règles des voyages : départs, places, réservations. Le même code sert au serveur et à la démonstration sans serveur.
   "s" est le rangement : voyage(), ecrire(v), resa(h), depart(ligne,jour), poser(r), expirer(t), num(n). */
(function(ex){
class Refus extends Error{constructor(c,m){super(m);this.s=c}}
const non=(c,m)=>{throw new Refus(c,m)},txt=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'',ent=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const JOUR=/^20\d\d-[01]\d-[0-3]\d$/,HEURE=/^([01]\d|2[0-3]):[0-5]\d$/,ID=/^[0-9a-f]{8}$/;
const MOTIFS=['retard','conduite','accueil','bagage','colis','place','argent','confort','autre'];
const vide=()=>({infos:null,lignes:[],modifs:{}});
/* Le jour et l'heure sont ceux de la société, quel que soit le réglage du téléphone. */
const instant=(v,jour,heure)=>Date.parse(jour+'T'+heure+':00Z')-v.infos.decal*6e4;
const aujourdhui=(v,t)=>new Date(t+v.infos.decal*6e4).toISOString().slice(0,10);
function nettoyer(x){const i=x&&x.infos;if(!i||!Array.isArray(x.lignes)||x.lignes.length>200)non(400,'Réglages invalides.');
  if(!ent(i.decal,-840,840)||!ent(i.presentation,0,600)||!ent(i.annulation,0,720)||!ent(i.limite,0,720)||!ent(i.horizon,1,90)||!ent(i.fidelite||0,0,50))non(400,'Règles invalides.');
  const c=v=>/^#[0-9a-f]{6}$/i.test(v)?v:'';
  return{infos:{nom:txt(i.nom,50),tel:txt(i.tel,30),couleur:c(i.couleur),accent:c(i.accent),monnaie:txt(i.monnaie,8),decal:i.decal,presentation:i.presentation,annulation:i.annulation,limite:i.limite,horizon:i.horizon,fidelite:i.fidelite||0,annonce:txt(i.annonce,300),pub:txt(i.pub,200),
      consignes:(Array.isArray(i.consignes)?i.consignes:[]).slice(0,12).map(a=>[txt(a[0],40),txt(a[1],600)]).filter(a=>a[1]),agences:(Array.isArray(i.agences)?i.agences:[]).slice(0,60).map(a=>({nom:txt(a.nom,30),adresse:txt(a.adresse,120),tel:txt(a.tel,30)}))},
    lignes:x.lignes.map(l=>{if(!ID.test(l.id)||!txt(l.de,30)||!txt(l.a,30)||l.de===l.a||!HEURE.test(l.heure)||!ent(l.jours,1,127)||!ent(l.prix,0,1e8)||!ent(l.places,1,120))non(400,'Ligne invalide.');return{id:l.id,de:txt(l.de,30),a:txt(l.a,30),heure:l.heure,jours:l.jours,prix:l.prix,places:l.places,actif:l.actif?1:0}})}}
const cle=(l,j)=>l+'|'+j;
/* Un départ = une ligne + un jour, avec ses changements éventuels. */
function depart(s,v,idl,jour){const l=v.lignes.find(x=>x.id===idl);if(!l||!JOUR.test(jour)||isNaN(Date.parse(jour)))return null;const m=v.modifs[cle(idl,jour)]||{};
  if(!(l.jours>>new Date(jour+'T00:00Z').getUTCDay()&1)&&!s.depart(idl,jour).length)return null;
  const heure=m.heure||l.heure,places=m.places||l.places,pris=s.depart(idl,jour).flatMap(r=>r.sieges);
  return{ligne:l.id,jour,de:l.de,a:l.a,heure,prix:l.prix,places,pris,libres:Math.max(0,places-pris.length),annule:m.annule?1:0,statut:m.statut||'',j:m.j||[],actif:l.actif,t:instant(v,jour,heure)}}
function sieges(d,n){const o=[];for(let i=1;i<=d.places&&o.length<n;i++)if(!d.pris.includes(i))o.push(i);return o.length===n?o:null}
/* Journal du billet : tout ce qui change est écrit, le voyageur le voit toujours. */
const note=(r,t,...e)=>({...r,j:[...(r.j||[]),[t,...e]].slice(-40)});
const perime=r=>({...note(r,r.exp,'expire',r.sieges),etat:'expire'});
const ferme=(v,d)=>d.t-v.infos.limite*36e5;
/* paiement en ligne obligatoire : une place non payée est rendue au bout de 20 minutes */
const garde=(s,v,d,t)=>s.obligatoire&&s.obligatoire()?Math.min(ferme(v,d),t+20*6e4):ferme(v,d);
const M={
  regler(s,b){const v=s.voyage()||vide(),n=nettoyer(b);s.ecrire({...v,...n});return{}},
  /* recherche du voyageur */
  chercher(s,b,t){const v=s.voyage();if(!v||!v.infos)non(404,'Les réservations ne sont pas encore ouvertes.');if(!JOUR.test(b.jour||''))non(400,'Date invalide.');s.expirer(t);const j=aujourdhui(v,t),max=new Date(Date.parse(j)+v.infos.horizon*864e5).toISOString().slice(0,10);if(b.jour<j||b.jour>max)return{departs:[]};
    return{departs:v.lignes.filter(l=>l.actif&&(!b.de||l.de===b.de)&&(!b.a||l.a===b.a)).map(l=>depart(s,v,l.id,b.jour)).filter(d=>d&&d.t>t).sort((x,y)=>x.t-y.t).map(({pris,j,...d})=>({...d,ferme:ferme(v,d)<=t?1:0}))}},
  reserver(s,b,t,agent){const v=s.voyage();if(!v||!v.infos)non(404,'Les réservations ne sont pas encore ouvertes.');const deja=s.resa(b.h);if(deja)return M.vue(s,v,deja,t);
    if(!ent(b.n,1,agent?20:5))non(400,'Nombre de places invalide.');if(typeof b.d!=='string'||b.d.length>4000||typeof b.c!=='string'||b.c.length>4000)non(400,'Réservation invalide.');
    s.expirer(t);const d=depart(s,v,b.ligne,b.jour);if(!d||(!d.actif&&!agent))non(404,'Ce départ n’existe pas.');if(d.annule)non(409,'Ce départ est annulé.');if(d.t<=t&&!agent)non(409,'Ce véhicule est déjà parti.');if(d.t<t-12*36e5)non(409,'Ce véhicule est déjà parti.');
    const max=new Date(Date.parse(aujourdhui(v,t))+v.infos.horizon*864e5).toISOString().slice(0,10);if(b.jour>max)non(409,'Cette date n’est pas encore ouverte.');const f=ferme(v,d);if(!agent&&f<=t)non(409,'Les réservations en ligne sont fermées pour ce départ. Appelez l’agence.');
    const si=sieges(d,b.n);if(!si)non(409,d.libres?`Il ne reste que ${d.libres} place(s).`:'Ce départ est complet.');let num;do num=s.alea();while(s.num(num));
    const paye=agent&&b.paye?1:0,r={h:b.h,num,ligne:d.ligne,jour:d.jour,n:b.n,sieges:si,etat:'ok',paye,monte:0,rembourse:0,prix:d.prix,d:b.d,c:b.c,p:agent&&typeof b.p==='string'?b.p.slice(0,4000):'',exp:!paye&&f>t?(agent?f:garde(s,v,d,t)):0,cree:t,src:agent?'agence':'ligne',j:[[t,'reserve',si],...(paye?[[t,'paye']]:[])],m:[]};s.poser(r);return M.vue(s,v,r,t)},
  /* ce que voit le voyageur */
  vue(s,v,r,t){const d=depart(s,v,r.ligne,r.jour)||{},an=d.t-v.infos.annulation*36e5;return{num:r.num,etat:d.annule&&r.etat==='ok'?'supprime':r.etat,paye:r.paye,monte:r.monte,rembourse:r.rembourse,n:r.n,sieges:r.sieges,prix:r.prix,ligne:r.ligne,jour:r.jour,de:d.de,a:d.a,heure:d.heure,t:d.t,exp:r.exp,annulable:r.etat==='ok'&&!r.monte&&t<an?an:0,c:r.c,offert:r.offert||0,fid:r.fid||0,m:r.m||[],statut:d.statut,web:r.web?1:0,essai:r.web&&r.web.test?1:0,trop:r.trop||0,
      j:[...(r.j||[]),...(d.j||[]).filter(e=>e[0]>=Math.max(r.cree,...(r.j||[]).filter(x=>x[1]==='date').map(x=>x[0])))].sort((a,b)=>a[0]-b[0]),
      /* place perdue : est-elle libre ou déjà donnée ? */donne:['expire','annule'].includes(r.etat)&&d.pris?r.sieges.filter(x=>d.pris.includes(x)):[],reprenable:r.etat==='expire'&&d.t&&!d.annule&&ferme(v,d)>t&&d.libres>=r.n?1:0}},
  billet(s,b,t){s.expirer(t);const r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');return M.vue(s,s.voyage(),r,t)},
  annuler(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');if(r.etat==='annule')return M.vue(s,v,r,t);const x=M.vue(s,v,r,t);if(x.etat==='ok'&&!x.annulable)non(409,`L’annulation en ligne ferme ${v.infos.annulation} h avant le départ. Appelez l’agence.`);if(r.etat!=='ok')non(409,'Cette réservation est déjà fermée.');s.poser({...note(r,t,'annule','vous'),etat:'annule'});return M.vue(s,v,s.resa(b.h),t)},
  changer(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');if(r.ligne===b.ligne&&r.jour===b.jour)return M.vue(s,v,r,t);const x=M.vue(s,v,r,t);if(r.etat!=='ok'||r.monte)non(409,'Cette réservation est fermée.');if(x.etat==='ok'&&!x.annulable)non(409,`Le changement en ligne ferme ${v.infos.annulation} h avant le départ. Appelez l’agence.`);
    const d=depart(s,v,b.ligne,b.jour),max=new Date(Date.parse(aujourdhui(v,t))+v.infos.horizon*864e5).toISOString().slice(0,10);if(!d||!d.actif||d.annule||b.jour>max||ferme(v,d)<=t||d.t<=t)non(409,'Ce départ n’est pas disponible.');if(d.de!==x.de||d.a!==x.a)non(409,'Choisissez un départ sur le même trajet.');if(d.prix!==r.prix)non(409,'Le prix est différent : appelez l’agence.');
    const si=sieges(d,r.n);if(!si)non(409,'Il n’y a plus assez de places.');const f=garde(s,v,d,t);s.poser({...note(r,t,'date',r.jour,d.jour,si),ligne:d.ligne,jour:d.jour,sieges:si,exp:r.paye?0:f});return M.vue(s,v,s.resa(b.h),t)},
  /* donner son billet : l'ancien ne vaut plus rien, le nouveau garde les mêmes sièges et le paiement */
  ceder(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');const deja=s.resa(b.h2);if(deja)return M.vue(s,v,deja,t);const x=M.vue(s,v,r,t);if(x.etat!=='ok'||r.monte)non(409,'Ce billet ne peut plus être donné.');if(!x.annulable)non(409,`Un billet se donne au plus tard ${v.infos.annulation} h avant le départ. Appelez l’agence.`);if(typeof b.d!=='string'||b.d.length>4000||typeof b.c!=='string'||b.c.length>4000)non(400,'Requête invalide.');
    let num;do num=s.alea();while(s.num(num));s.poser({...note(r,t,'donne'),etat:'cede',p:'',web:null,vers:b.h2,exp:0});s.poser({...r,h:b.h2,num,d:b.d,c:b.c,j:[[t,'recu',r.sieges],...(r.paye?[[t,'paye']]:[])],m:[],cree:t});return M.vue(s,v,s.resa(b.h2),t)},
  /* places libérées faute de paiement : les reprendre s'il en reste, les mêmes si possible */
  reprendre(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');if(r.etat==='ok')return M.vue(s,v,r,t);const x=M.vue(s,v,r,t);if(!x.reprenable)non(409,'Ces places ne peuvent plus être reprises en ligne.');const d=depart(s,v,r.ligne,r.jour),si=x.donne.length?sieges(d,r.n):r.sieges;s.poser({...note(r,t,'repris',si),etat:'ok',sieges:si,exp:garde(s,v,d,t)});return M.vue(s,v,s.resa(b.h),t)},
  ecrire(s,b,t){const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');if(!['message','objet','avis'].includes(b.genre)||typeof b.c!=='string'||!b.c||b.c.length>3000)non(400,'Message invalide.');let m=r.m||[];if(b.genre==='avis'){if(!ent(b.note,1,5))non(400,'Choisissez une note.');if(!r.monte&&!(r.paye&&M.vue(s,v,r,t).t<t))non(409,'Vous pourrez noter ce voyage après le départ.');m=m.filter(x=>x[2]!=='avis')}else if(m.filter(x=>!x[1]&&x[0]>t-864e5).length>=8)non(429,'Vous avez déjà envoyé plusieurs messages aujourd’hui. Appelez l’agence.');
    s.poser({...r,m:[...m,[t,0,b.genre,b.genre==='avis'?b.note:0,b.c]].slice(-30)});return M.vue(s,v,s.resa(b.h),t)},
  /* --- paiement en ligne : appelé seulement après vérification auprès du service de paiement --- */
  payable(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Billet introuvable.');const x=M.vue(s,v,r,t);if(r.paye)non(409,'Ce billet est déjà payé.');if(x.etat!=='ok')non(409,'Cette réservation est fermée : la place n’est plus gardée.');if(!(x.t>t))non(409,'Ce véhicule est déjà parti.');return{montant:r.prix*r.n,objet:`Billet ${r.num}, ${x.de} - ${x.a}, ${r.jour.slice(8)}/${r.jour.slice(5,7)} a ${x.heure}`,exp:r.exp}},
  payeEnLigne(s,b,t){s.expirer(t);const v=s.voyage();let r=s.resa(b.h);for(let i=0;r&&r.vers&&i<20;i++)r=s.resa(r.vers);if(!r)non(404,'Billet introuvable.');const web={ref:b.ref,montant:b.montant,t,...(b.test?{test:1}:{})};
    /* déjà payé, à l'agence par exemple : rien n'est perdu, la société voit ce qu'elle doit rendre */
    if(r.paye){if(b.test||(r.web&&r.web.ref===b.ref))return;return s.poser({...note(r,t,'double',b.montant),trop:(r.trop||0)+b.montant})}
    if(r.etat==='ok')return s.poser({...note(r,t,'paye'),paye:1,exp:0,web});
    const d=r.etat==='expire'&&depart(s,v,r.ligne,r.jour),libre=d&&!d.annule&&d.t>t,si=libre&&(r.sieges.every(n=>!d.pris.includes(n))?r.sieges:sieges(d,r.n));
    if(si){const x=String(si)===String(r.sieges)?note(r,t,'repris',si):note(r,t,'siege',r.sieges,si);return s.poser({...note(x,t,'paye'),etat:'ok',sieges:si,paye:1,exp:0,web})}
    s.poser({...note(r,t,'payetard'),paye:1,exp:0,web})},
  /* fidélité : N voyages faits, vérifiés ici, offrent une place */
  offrir(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h),N=v&&v.infos&&v.infos.fidelite;if(!r)non(404,'Billet introuvable.');if(r.offert)return M.vue(s,v,r,t);if(!N)non(409,'La carte de fidélité n’est pas ouverte.');if(r.etat!=='ok'||r.paye)non(409,'Ce billet ne peut pas être offert.');if(r.n!==1)non(409,'La place offerte vaut pour un billet d’une seule place.');
    const l=[...new Set(Array.isArray(b.faits)?b.faits:[])].map(h=>s.resa(h)).filter(x=>x&&x.monte&&x.paye&&!x.offert&&!x.fid);if(l.length<N)non(409,`Il faut ${N} voyages faits avec nous.`);for(const x of l.slice(0,N))s.poser({...x,fid:1});s.poser({...note(r,t,'offert'),paye:1,offert:1,exp:0});return M.vue(s,v,s.resa(b.h),t)},
  /* --- plaintes et avis sur la société. Rangement : plainte(h), poserPlainte(r), numPlainte(n), notes() --- */
  plaindre(s,b,t){const v=s.voyage();if(!v||!v.infos)non(404,'Le service n’est pas encore ouvert.');const deja=s.plainte(b.h);if(deja)return M.vuePlainte(deja);
    if(!['plainte','avis','idee'].includes(b.genre)||(b.genre==='plainte')!==MOTIFS.includes(b.motif)||!ent(b.note||0,0,5))non(400,'Plainte invalide.');for(const k of ['d','c','x'])if(typeof b[k]!=='string'||!b[k]||b[k].length>8000)non(400,'Plainte invalide.');if(b.ph&&(typeof b.ph!=='string'||b.ph.length>400000))non(400,'La photo est trop lourde.');
    let num;do num=(b.genre==='plainte'?'P':'A')+'-'+s.alea().slice(0,5);while(s.numPlainte(num));const r={h:b.h,num,genre:b.genre,motif:b.motif||'',agence:txt(b.agence,30),note:b.genre==='plainte'?0:b.note||0,etat:'recue',ok:0,d:b.d,c:b.c,ph:b.ph||'',m:[[t,0,'message',0,b.x]],j:[[t,'recue']],cree:t};s.poserPlainte(r);return M.vuePlainte(r)},
  vuePlainte:({h,d,ph,seq,...r})=>({...r,ph:ph?1:0}),
  plainte(s,b){const r=s.plainte(b.h);if(!r)non(404,'Plainte introuvable.');return M.vuePlainte(r)},
  /* le client écrit encore : une plainte réglée est rouverte */
  plainteDire(s,b,t){const r=s.plainte(b.h);if(!r)non(404,'Plainte introuvable.');if(typeof b.x!=='string'||!b.x||b.x.length>8000)non(400,'Message invalide.');if(r.m.filter(x=>!x[1]&&x[0]>t-864e5).length>=8)non(429,'Vous avez déjà envoyé plusieurs messages aujourd’hui. Appelez l’agence.');if(r.m.length>=60)non(409,'Cette conversation est pleine : déposez une nouvelle plainte.');
    const re=r.genre==='plainte'&&r.etat==='resolue',x={...r,m:[...r.m,[t,0,'message',0,b.x]],...(re?{etat:'encours',ok:0,j:[...r.j,[t,'rouverte']]}:{})};s.poserPlainte(x);return M.vuePlainte(x)},
  plainteFin(s,b,t){const r=s.plainte(b.h);if(!r)non(404,'Plainte introuvable.');if(r.genre!=='plainte'||r.etat!=='resolue')non(409,'Cette plainte n’est pas encore réglée.');if(r.ok)return M.vuePlainte(r);const x={...r,ok:1,j:[...r.j,[t,'confirmee']]};s.poserPlainte(x);return M.vuePlainte(x)},
  /* société : répondre, puis noter comme réglée. Rien ne s'efface. */
  traiter(s,b,t){const r=s.plainte(b.h);if(!r)non(404,'Plainte introuvable.');const x={...r},q=r.genre==='plainte';
    if(b.a==='repondre'){if(typeof b.x!=='string'||!b.x||b.x.length>8000)non(400,'Message invalide.');if(r.m.length>=80)non(409,'Cette conversation est pleine : appelez le client.');x.m=[...r.m,[t,1,'reponse',0,b.x]];if(q&&r.etat==='recue'){x.etat='encours';x.j=[...r.j,[t,'encours']]}}
    else if(b.a==='regler'){if(r.etat==='resolue')return{};if(q&&!r.m[r.m.length-1][1])non(409,'Répondez d’abord au client, puis marquez la plainte comme réglée.');x.etat='resolue';x.j=[...r.j,[t,'resolue']]}
    else non(400,'Action inconnue.');s.poserPlainte(x);return{}},
  plaintePhoto(s,b){const r=s.plainte(b.h);if(!r||!r.ph)non(404,'Photo introuvable.');return{ph:r.ph}},
  /* moyenne calculée ici, sur les seuls voyages faits : la société ne peut pas la changer */
  moyenne(s){const l=s.notes();return{n:l.length,moy:l.length?l.reduce((a,b)=>a+b,0)/l.length:0}},
  /* nouvelles pour la notification du téléphone, sans aucun nom */
  veille(s,h,depuis,t){s.expirer(t);const v=s.voyage(),r=s.resa(h);if(!r&&v&&s.plainte){const p=s.plainte(h);if(p)return[...p.m.filter(m=>m[1]).map(m=>[m[0],`La compagnie a répondu : ${p.num}.`]),...p.j.filter(e=>e[1]==='resolue'&&p.genre==='plainte').map(e=>[e[0],`Plainte ${p.num} : la compagnie indique que c’est réglé.`])].filter(e=>e[0]>depuis&&e[0]<=t).sort((a,b)=>a[0]-b[0])}if(!r||!v)return[];const x=M.vue(s,v,r,t);if(!x.t)return[];const q=x.jour.slice(8)+'/'+x.jour.slice(5,7),o=`${x.de} - ${x.a}, ${q} à ${x.heure}`,hh=z=>new Date(z+v.infos.decal*6e4).toISOString().slice(11,16);
    const T={supprime:()=>'Départ annulé : '+o+'.',retabli:()=>'Votre départ est rétabli : '+o+'.',heure:e=>`Changement d’heure : ${x.de} - ${x.a} du ${q} part à ${e[3]} au lieu de ${e[2]}.`,siege:e=>`Votre siège change : ${e[3].join(', ')} au lieu de ${e[2].join(', ')} (${o}).`,expire:()=>'Billet non payé à temps : vos places sont libérées ('+o+').',annule:e=>e[2]==='agence'?'L’agence a annulé votre réservation : '+o+'.':'',rembourse:()=>'Votre billet a été remboursé : '+o+'.',payetard:()=>'Votre paiement est arrivé après la fin de la réservation. L’agence doit vous rembourser : '+o+'.',parti:()=>x.monte?'':'Votre véhicule est parti : '+o+'.'};
    const l=x.j.map(e=>[e[0],T[e[1]]?T[e[1]](e):'']),re=[];if(x.etat==='ok'&&!x.monte){re.push([x.t-3*36e5,`Votre voyage : ${o}. Soyez là à ${hh(x.t-v.infos.presentation*6e4)}, ${x.n>1?'sièges':'siège'} ${x.sieges.join(', ')}.`]);if(x.exp)re.push([x.exp-3*36e5,`Payez votre billet avant ${hh(x.exp)}, sinon vos places seront libérées (${o}).`])}
    for(const m of x.m)if(m[1])l.push([m[0],'La compagnie a répondu à votre message.']);return[...l,...re.filter(e=>e[0]>r.cree)].filter(e=>e[1]&&e[0]>depuis&&e[0]<=t).sort((a,b)=>a[0]-b[0])},
  /* agents : annuler un départ, changer l'heure ou le nombre de places d'un seul jour */
  modifier(s,b,t){const v=s.voyage();s.expirer(t);const d=v&&v.infos&&depart(s,v,b.ligne,b.jour);if(!d)non(404,'Ce départ n’existe pas.');const av=v.modifs[cle(b.ligne,b.jour)]||{},j=[...(av.j||[])];
    if(b.statut){if(!['parti','arrive'].includes(b.statut))non(400,'Statut invalide.');if(av.statut!==b.statut)j.push([t,b.statut]);s.ecrire({...v,modifs:{...v.modifs,[cle(b.ligne,b.jour)]:{...av,statut:b.statut,j}}});return{}}
    const m={};if(b.annule)m.annule=1;if(b.heure){if(!HEURE.test(b.heure))non(400,'Heure invalide.');m.heure=b.heure}
    if(b.places){if(!ent(b.places,1,120))non(400,'Nombre de places invalide.');if(d.pris.some(x=>x>b.places))non(409,'Des sièges au-delà de ce nombre sont déjà réservés.');m.places=b.places}
    if(m.annule&&!av.annule)j.push([t,'supprime']);if(!m.annule&&av.annule)j.push([t,'retabli']);const h1=av.heure||v.lignes.find(l=>l.id===b.ligne).heure,h2=m.heure||v.lignes.find(l=>l.id===b.ligne).heure;if(h1!==h2)j.push([t,'heure',h1,h2]);if(j.length)m.j=j.slice(-20);if(av.statut)m.statut=av.statut;
    const mo={...v.modifs},vieux=new Date(t-10*864e5).toISOString().slice(0,10);for(const k in mo)if(k.split('|')[1]<vieux)delete mo[k];if(Object.keys(m).length)mo[cle(b.ligne,b.jour)]=m;else delete mo[cle(b.ligne,b.jour)];s.ecrire({...v,modifs:mo});return{}},
  agir(s,b,t){s.expirer(t);const v=s.voyage(),r=s.resa(b.h);if(!r)non(404,'Réservation introuvable.');const p=typeof b.p==='string'?b.p.slice(0,4000):r.p,x={...r};const dire=(...e)=>{x.j=note(r,t,...e).j};
    if(b.a==='payer'){if(r.paye)non(409,'Déjà payé.');if(r.etat==='expire'){const d=depart(s,v,r.ligne,r.jour),si=d&&!d.annule&&sieges(d,r.n);if(!si)non(409,'Les places ont été reprises : ce départ est complet.');x.etat='ok';x.sieges=si;x.j=note(r,t,'siege',r.sieges,si).j;x.j.push([t,'paye'])}else if(r.etat!=='ok')non(409,'Cette réservation est annulée.');if(r.etat==='ok')dire('paye');x.paye=1;x.exp=0;x.p=p}
    else if(b.a==='monter'){if(r.monte)return{};if(r.etat!=='ok')non(409,'Cette réservation est fermée.');if(!r.paye)non(409,'Ce billet n’est pas payé.');if(r.web&&r.web.test)non(409,'Paiement d’essai : ce billet n’est pas vraiment payé.');x.monte=1;dire('monte')}
    else if(b.a==='rendre'){if(!r.trop)non(409,'Rien à rendre.');x.trop=0;x.p=p;dire('rendu',r.trop)}
    else if(b.a==='descendre')x.monte=0;
    else if(b.a==='annuler'){if(r.monte)non(409,'Ce passager est déjà à bord.');if(r.etat==='annule')return{};x.etat='annule';dire('annule','agence')}
    /* l'agence change un siège : le voyageur en est toujours informé */
    else if(b.a==='siege'){if(r.etat!=='ok'||r.monte)non(409,'Cette réservation est fermée.');const d=depart(s,v,r.ligne,r.jour),l=b.sieges;if(!Array.isArray(l)||l.length!==r.n||new Set(l).size!==r.n||l.some(n=>!ent(n,1,d.places)))non(400,'Sièges invalides.');const pr=d.pris.filter(n=>!r.sieges.includes(n));if(l.some(n=>pr.includes(n)))non(409,'Ce siège est déjà pris.');if(String(l)===String(r.sieges))return{};x.sieges=l;dire('siege',r.sieges,l)}
    else if(b.a==='repondre'){if(typeof b.c!=='string'||!b.c||b.c.length>3000)non(400,'Message invalide.');x.m=[...(r.m||[]),[t,1,'reponse',0,b.c]].slice(-30)}
    else if(b.a==='rembourser'){if(!r.paye||r.rembourse||r.offert)non(409,'Rien à rembourser.');const d=depart(s,v,r.ligne,r.jour);if(r.etat==='ok'&&!(d&&d.annule))non(409,'Annulez d’abord la réservation.');x.etat='annule';x.rembourse=1;x.p=p;dire('rembourse')}
    else non(400,'Action inconnue.');s.poser(x);return{}}
};
ex.Voyage={perime,M,Refus,vide,depart,aujourdhui};
})(typeof module==='object'?module.exports:window);
