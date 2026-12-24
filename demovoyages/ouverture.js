'use strict';
/* Couleurs du client, animation d'ouverture et présentation (premier lancement). */
const rgbOf=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,k)=>'#'+rgbOf(a).map((v,i)=>Math.round(v+(rgbOf(b)[i]-v)*k).toString(16).padStart(2,'0')).join('');
const lum=h=>rgbOf(h).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const encre=h=>lum(h)>.32?'#14201f':'#ffffff';
(()=>{const c=MARQUE.couleur,a=MARQUE.accent,s=document.documentElement.style;
  for(const [k,v] of Object.entries({brand:c,amber:a,'sur-accent':encre(a),'brand-fond':mix(c,'#ffffff',.92),'brand-nuit':mix(c,'#000000',.32),'brand-clair':mix(c,'#ffffff',.16)}))s.setProperty('--'+k,v);
  document.title=MARQUE.nom})();
const logoHTML=()=>MARQUE.logo?'<img src="logo.png" alt="">':'<svg viewBox="30 28 48 53" aria-hidden="true"><path d="M54 33 73 43v23L54 76 35 66V43z" fill="var(--amber)"/><path d="M35 43l19 10v23L35 66z" fill="#000" opacity=".16"/><path d="M35 43l19-10 19 10-19 10z" fill="#fff" opacity=".45"/><path d="M44 38.300l19 10v8l-5 2.600v-8L39 41z" fill="#fff"/></svg>';

const ETAPES=[
  ['Enregistrez','Le client, le prix, une photo : l’étiquette et le reçu s’impriment aussitôt.'],
  ['Expédiez','Cochez les colis, chargez le véhicule et imprimez le bordereau, même sans Internet.'],
  ['Livrez','Scannez à l’arrivée, prévenez le client sur WhatsApp et remettez le colis contre son code.']];

/* Un seul décor de 1080 de large : la caméra suit le véhicule, de l'agence de départ à celle d'arrivée. */
function decor(){const c=MARQUE.couleur,cl=k=>mix(c,'#ffffff',k),nu=k=>mix(c,'#000000',k);
  const arbre=(x,s)=>`<g transform="translate(${x} 232) scale(${s})" fill="${cl(.2)}"><path d="M-4 0 -2-46h4L4 0z"/><path d="M0-40-26-58M0-36 24-54" stroke="${cl(.2)}" stroke-width="3"/><ellipse cx="0" cy="-62" rx="46" ry="11"/><ellipse cx="-20" cy="-55" rx="24" ry="8"/><ellipse cx="26" cy="-54" rx="22" ry="7"/></g>`;
  const agence=(x,a)=>`<g transform="translate(${x} 232)"><rect x="-52" y="-84" width="104" height="84" fill="${cl(.88)}"/><rect x="-60" y="-94" width="120" height="16" fill="var(--amber)"/><rect x="-38" y="-62" width="32" height="28" fill="${cl(.3)}"/><rect x="8" y="-62" width="30" height="62" fill="${cl(.3)}"/>${a}</g>`;
  return `<svg class="ouv-scene" viewBox="0 0 360 290" preserveAspectRatio="xMidYMax ${matchMedia('(min-width:900px)').matches?'meet':'slice'}" aria-hidden="true">
  <g data-c="loin"><path d="M-1400 232V190q550-70 1100-20q90-60 200-22t220-14 240 6 230-20 260 22 260-10q400-60 1100 10V232z" fill="${cl(.09)}"/></g>
  <g data-c="mi">${arbre(-60,.8)}${arbre(330,1)}${arbre(470,.75)}${arbre(585,1.1)}${arbre(720,.8)}${arbre(1120,.9)}</g>
  <g data-c="pres">${agence(84,'')}${agence(1010,'')}
    <rect x="-1400" y="232" width="4200" height="120" fill="${nu(.42)}"/><path d="M-1400 262H2800" stroke="${cl(.55)}" stroke-width="3" stroke-dasharray="26 20"/>
    <g data-c="van"><g data-c="caisse"><path d="M-64-64H22V-8H-64z" fill="#fff"/><path d="M22-50H44l18 22v20H22z" fill="#fff"/><path d="M29-43H41l11 15H29z" fill="${cl(.3)}"/><rect x="-64" y="-20" width="126" height="6" fill="var(--amber)"/></g>
      <g class="ouv-roue" transform="translate(-38 -4)"><circle r="13" fill="#10181a"/><path d="M-6 0H6M0-6V6" stroke="#fff" stroke-width="3"/></g><g class="ouv-roue" transform="translate(36 -4)"><circle r="13" fill="#10181a"/><path d="M-6 0H6M0-6V6" stroke="#fff" stroke-width="3"/></g></g>
    <g data-c="colis"><rect x="-15" y="-28" width="30" height="28" fill="var(--amber)"/><rect x="-4" y="-28" width="8" height="28" fill="#fff"/></g>
    <g data-c="ok" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><circle r="22" fill="#1d7a4c" stroke="none"/><path d="M-10 1-3 8 10-8"/></g>
  </g></svg>`}

const Ouverture={actif:null,
  jouer(auLancement){if(Ouverture.actif)return;let vu=true;try{vu=localStorage.getItem('presentation')==='1'}catch(e){}
    /* avec la vidéo des voyageurs, on arrive tout de suite au bouton « Regarder et écouter » ; les agents retrouvent la présentation dans leur espace */
    const montrer=!auLancement||(!vu&&!(typeof GUIDES!=='undefined'&&Object.keys(GUIDES).length)),calme=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el=document.createElement('div');el.id='ouv';el.innerHTML=`<div class="ouv-tete"><div class="ouv-logo">${logoHTML()}</div><b></b><span></span></div>${decor()}<div class="ouv-bas"><div class="ouv-txt" aria-live="polite"></div><div class="ouv-pied"><button class="ouv-passer" data-o="fin">Passer</button><button class="ouv-suite" data-o="suite"></button></div></div>`;
    el.querySelector('.ouv-tete b').textContent=MARQUE.nom;el.querySelector('.ouv-tete span').textContent=MARQUE.slogan;document.body.appendChild(el);
    const q={};el.querySelectorAll('[data-c]').forEach(x=>q[x.dataset.c]=x);const roues=el.querySelectorAll('.ouv-roue path');
    let n=-1,p=-.72,de=p,vers=0,t0=performance.now(),duree=calme?1:1500,fini=false,raf=0,minuterie=0;
    const doux=u=>u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2,pos=(e,x,y,s=1)=>e.setAttribute('transform',`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`),bord=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
    const image=t=>{if(fini)return;const u=Math.min(1,(t-t0)/duree);p=de+(vers-de)*doux(u);
      /* p : 0 agence de départ, 1 sur la route, 2 agence d'arrivée */
      const x=p<=0?200+p*420:p<=1?200+p*345:545+(p-1)*320,cam=Math.max(0,p)*360;
      q.loin.setAttribute('transform',`translate(${(-cam*.35).toFixed(1)} 0)`);q.mi.setAttribute('transform',`translate(${(-cam*.8).toFixed(1)} 0)`);q.pres.setAttribute('transform',`translate(${(-cam).toFixed(1)} 0)`);
      pos(q.van,x,250);roues.forEach(r=>r.setAttribute('transform',`rotate(${(x*4.4%360).toFixed(0)})`));
      const m=bord(p,0,.3),d=bord(p,1.72,2);let bx,by,bs;
      if(p<1.5){bx=300+(x-20-300)*m;by=250+(-14)*m-Math.sin(m*Math.PI)*62;bs=m>=1?0:1}else{const sx=x-20;bx=sx+(962-sx)*d;by=236+14*d-Math.sin(d*Math.PI)*56;bs=d>0?1:0}
      if(p<=0){bx=300;by=250;bs=bord(p,-.35,0)}
      pos(q.colis,bx,by,bs*1.15);const k=bord(p,1.94,2);pos(q.ok,962,184,k);
      if(u<1)raf=requestAnimationFrame(image);else raf=0};
    const aller=(v,ms)=>{de=p;vers=v;t0=performance.now();duree=calme?1:ms;if(!raf)raf=requestAnimationFrame(image)};
    const fin=()=>{if(fini)return;fini=true;clearTimeout(minuterie);cancelAnimationFrame(raf);if(montrer)try{localStorage.setItem('presentation','1')}catch(e){}el.className='part';Ouverture.actif=null;setTimeout(()=>el.remove(),calme?0:320)};
    const etape=i=>{if(i<0)return;if(i>=ETAPES.length)return fin();clearTimeout(minuterie);n=i;el.className='pres';const b=document.createElement('div');b.innerHTML=`<h1>${ETAPES[i][0]}</h1><p>${ETAPES[i][1]}</p>`;el.querySelector('.ouv-txt').replaceChildren(b);el.querySelector('.ouv-suite').textContent=i===ETAPES.length-1?'Commencer':'Suivant';aller(i,i?1500:500)};
    Ouverture.actif={retour(){n>0?etape(n-1):fin()}};
    let x0=null,glisse=0;el.addEventListener('touchstart',e=>x0=e.touches[0].clientX,{passive:true});
    el.addEventListener('touchend',e=>{if(x0===null||n<0)return;const d=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(d)<50)return;glisse=Date.now();if(d<0){if(n<ETAPES.length-1)etape(n+1)}else etape(n-1)});
    el.addEventListener('click',e=>{if(Date.now()-glisse<400)return;if(n<0)return montrer?etape(0):fin();const b=e.target.closest('[data-o]');if(b)b.dataset.o==='fin'?fin():etape(n+1)});
    if(auLancement){el.className='intro';raf=requestAnimationFrame(image);minuterie=setTimeout(()=>montrer?etape(0):fin(),calme?900:2100)}else{p=0;etape(0)}}};
if(Web.page)Web.installer();else Ouverture.jouer(true);
