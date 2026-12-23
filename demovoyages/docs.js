'use strict';
/* Étiquettes, reçus, bordereaux et messages. */
const page=(size,css,body)=>`<!doctype html><html lang="fr"><meta charset="utf-8"><style>@page{size:${size};margin:5mm}*{box-sizing:border-box}body{margin:0;font-family:Roboto,Arial,sans-serif;color:#000;font-size:12pt}p{margin:1.5mm 0}h1{font-size:15pt;margin:0}hr{border:0;border-top:1px dashed #000}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:1.5mm;vertical-align:top}${css}</style><body>${body}</body></html>`;
async function labelHTML(p){const q=qrData(await parcelQR(p)),n=Math.max(1,p.qty);let o='';
  for(let i=1;i<=n;i++)o+=`<section><h1>${esc(DB.cfg.company)}</h1><div class="to">${esc(p.to)}</div><p>de ${esc(p.from)}</p><img src="${q}"><div class="id">${esc(p.id)}</div>
  <p><b>${esc(p.rname)}</b><br>${esc(p.rtel)}</p><p>${esc(p.nature)}${p.weight?' · '+esc(p.weight)+' kg':''}</p><p>Pièce ${i} / ${n} · ${due(p)?'À PAYER : '+esc(money(due(p))):'PAYÉ'}</p></section>`;
  return page('100mm 150mm','section{text-align:center;page-break-after:always}section:last-child{page-break-after:auto}.to{font-size:26pt;font-weight:bold;border:1mm solid #000;margin:2mm 0;overflow-wrap:anywhere}.id{font-size:18pt;font-weight:bold}img{width:52mm}',o)}
async function receiptHTML(p){const lien=await Suivi.lien(p.id);const l=(a,b)=>b?`<tr><td>${a}</td><td><b>${esc(b)}</b></td></tr>`:'';
  return page('80mm 200mm','body{font-size:10pt}.c{text-align:center}.code{font-size:20pt;font-weight:bold;letter-spacing:1mm}td{padding:.8mm 0}',
  `<div class="c"><h1>${esc(DB.cfg.company)}</h1>${esc(DB.cfg.tel)}</div><hr><p class="c"><b>REÇU D'EXPÉDITION<br>${esc(p.id)}</b><br>${fdate(p.created)}</p><hr><table>
  ${l('Trajet',p.from+' → '+p.to)}${l('Expéditeur',p.sname+' '+p.stel)}${l('Destinataire',p.rname+' '+p.rtel)}${l('Contenu',p.nature)}${l('Pièces',p.qty)}${l('Poids',p.weight&&p.weight+' kg')}${l('Valeur déclarée',p.value&&money(p.value))}${l('Prix',money(p.price))}${l('Payé',money(paidSum(p)))}${l('Reste à payer',due(p)&&money(due(p)))}</table><hr>
  <p class="c">Code de retrait<br><span class="code">${await pickupCode(p.id)}</span><br>À donner uniquement au destinataire.</p><hr>${lien?`<p class="c"><b>Suivez votre colis</b><br><img src="${qrData(lien)}" style="width:30mm"><br><small>${esc(lien)}</small></p><hr>`:''}<p>${esc(DB.cfg.terms)}</p>`)}
function manifestHTML(t){const ps=t.ids.map(i=>DB.parcels.get(i)).filter(Boolean);
  return page('A4','body{font-size:10pt}td,th{border:1px solid #000}.s td{border:0;padding-top:12mm}',`<h1>${esc(DB.cfg.company)} : bordereau de chargement</h1><p>${fdate(t.t)} · Destination : <b>${esc(t.to)}</b><br>Véhicule : <b>${esc(t.vehicle)}</b> · Chauffeur : <b>${esc(t.driver)}</b></p>
  <table><tr><th>N°</th><th>Colis</th><th>Destinataire</th><th>Contenu</th><th>Pièces</th><th>À encaisser</th></tr>${ps.map((p,i)=>`<tr><td>${i+1}</td><td>${esc(p.id)}</td><td>${esc(p.rname)}<br>${esc(p.rtel)}</td><td>${esc(p.nature)}</td><td>${p.qty}</td><td>${esc(money(due(p)))}</td></tr>`).join('')}
  <tr><th colspan="4">Total : ${ps.length} colis</th><th>${ps.reduce((s,p)=>s+p.qty,0)}</th><th>${esc(money(ps.reduce((s,p)=>s+due(p),0)))}</th></tr></table><table class="s"><tr><td>Signature agent</td><td>Signature chauffeur</td><td>Signature réception</td></tr></table>`)}
async function msgFor(p,who){const l=await Suivi.lien(p.id);return await msgTexte(p,who)+(l&&p.status!=='livre'?' Suivi : '+l:'')}
async function msgTexte(p,who){const c=DB.cfg.company;
  if(who==='s')return p.status==='livre'?`${c} : votre colis ${p.id} a été remis à ${p.delivery.name} le ${fdate(p.delivery.t)}. Merci.`
    :`${c} : colis ${p.id} pour ${p.rname}, ${p.from} vers ${p.to}. Statut : ${STATUS[p.status]}. Code de retrait à transmettre au destinataire : ${await pickupCode(p.id)}`;
  const d=due(p)?` Reste à payer : ${money(due(p))}.`:'';
  if(p.status==='livre')return `${c} : votre colis ${p.id} a été livré le ${fdate(p.delivery.t)}. Merci.`;
  return p.status==='arrive'?`${c} : votre colis ${p.id} est arrivé à ${p.to}.${d} Code de retrait : ${await pickupCode(p.id)}. Présentez-vous avec une pièce d'identité.`
    :`${c} : un colis ${p.id} de ${p.sname} vous est destiné à ${p.to}. Statut : ${STATUS[p.status]}.${d} Code de retrait : ${await pickupCode(p.id)}`}
