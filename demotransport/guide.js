'use strict';
/* Vidéo d'explication, pour ceux qui ne lisent pas : une image par sujet, une voix, une main qui montre.
   GUIDES est écrit à la fabrication dans guides.js : { fr:[{id,titre,t,fin}], mos:[…] }. */
const LANGUES={fr:'Français',mos:'Mooré',dyu:'Dioula',ff:'Fulfuldé'};
const SUJET={debut:'M8 5l11 7-11 7z',reserver:IC.bus,payer:'M7 3h10v18H7zM10 18h4M12 7v7M10 9h3a1.500 1.500 0 010 3h-2a1.500 1.500 0 000 3h3',billet:IC.billet,change:'M12 3a6 6 0 00-6 6v5l-2 3h16l-2-3V9a6 6 0 00-6-6zM10 20h4',colis:IC.colis,plainte:'M4 4h16v12h-9l-5 4v-4H4zM9 9h.01M15 9h.01M9 13c1.500-2 4.500-2 6 0',partir:'M4 8h16v12H4zM9 8V4h6v4M8 8v12M16 8v12',aide:'M5 4h4l1.500 5L8 10.500a12 12 0 005.500 5.500l1.500-2.500 5 1.500v4c0 1-1 2-2 2C10 20.500 3.500 14 3 6c0-1 1-2 2-2z'};
const Guide={blob:{},stop:0,
  langues:()=>typeof GUIDES==='undefined'?[]:Object.keys(GUIDES),
  dispo:()=>Guide.langues().length>0,
  langue(){let l='';try{l=localStorage.guide||''}catch(e){}return Guide.langues().includes(l)?l:Guide.langues()[0]},
  /* lu en entier puis gardé en mémoire : avance et retour rapides marchent aussi dans l'application Android */
  async adresse(l){if(!Guide.blob[l]){const r=await fetch('guide-'+l+'.mp4');if(!r.ok)throw new Error('La vidéo ne peut pas être ouverte. Vérifiez Internet, puis réessayez.');Guide.blob[l]=URL.createObjectURL(new Blob([await r.arrayBuffer()],{type:'video/mp4'}))}return Guide.blob[l]},
  /* sujet expliqué pour chaque écran */
  de:v=>({kBillets:'debut',kVoyage:'reserver',kReserver:'payer',kPayer:'payer',kBillet:'billet',kAjout:'billet',kChanger:'change',kDonner:'change',kColis:'colis',kSuivi:'colis',kPlaintes:'plainte',kPlaindre:'plainte',kPlainte:'plainte',kInfos:'partir'})[v],
  bouton:v=>Guide.dispo()&&Guide.de(v)?`<button class="haut-aide" data-a="gVoir" data-v="${Guide.de(v)}" aria-label="Écouter l’explication">${svg('voix')}</button>`:'',
  carte:()=>Guide.dispo()?`<button class="guide-carte" data-a="gVoir" data-v="tout"><i>${svg('jouer')}</i><span><b>Regarder et écouter</b>Comment voyager, en vidéo</span>${svg('voix')}</button>`:'',
  async jouer(s){const l=Guide.langue(),v=$('#gv');if(!v)return;const c=GUIDES[l].find(x=>x.id===s);const u=await Guide.adresse(l);if(!v.isConnected)return;if(v.src!==u){v.src=u;await new Promise((ok,ko)=>{v.onloadedmetadata=ok;v.onerror=()=>ko(new Error('Ce téléphone ne peut pas lire la vidéo.'))})}
    Guide.stop=c?c.fin-.1:0;v.currentTime=c?c.t+.02:0;$$('.g-sujet').forEach(b=>b.classList.toggle('on',b.dataset.v===s));$('.guide-film').classList.remove('attend');v.scrollIntoView({block:'nearest'});await v.play().catch(()=>{})}
};
Object.assign(IC,{voix:'M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 010 7M19 6a9 9 0 010 12',jouer:'M8 5l11 7-11 7z'});
Object.assign(V,{
 kGuide(s){const l=Guide.langue(),ls=Guide.langues();return{cl:1,t:'Regarder et écouter',h:`${ls.length>1?`<div class="g-langues">${ls.map(x=>`<button data-a="gLangue" data-v="${x}" class="${x===l?'on':''}">${LANGUES[x]||x}</button>`).join('')}</div>`:''}<div class="guide-film attend"><video id="gv" playsinline controls controlslist="nodownload noplaybackrate" disablepictureinpicture></video></div><div class="g-sujets">${GUIDES[l].map(c=>`<button class="g-sujet" data-a="gSujet" data-v="${c.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SUJET[c.id]||IC.info}"/></svg>${esc(c.titre)}</button>`).join('')}</div>`,
  after(){const v=$('#gv');v.ontimeupdate=()=>{if(Guide.stop&&v.currentTime>=Guide.stop){Guide.stop=0;v.pause()}};Guide.jouer(s||'tout').catch(e=>toast(e.message,1))}}}
});
Object.assign(ACT,{
 gVoir(s){return go('kGuide',s)},gSujet(s){return Guide.jouer(s)},
 gLangue(l){try{localStorage.guide=l}catch(e){}return draw()}
});
