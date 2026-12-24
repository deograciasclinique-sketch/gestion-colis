'use strict';
/* Version installée depuis le navigateur (iPhone surtout) : remplace ce que l'APK demande à Android. */
const Web=(()=>{
  const apk=!!window.Android,ua=navigator.userAgent,iOS=/iP(hone|ad|od)/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1),android=/Android/.test(ua);
  const installee=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  /* un voyageur venu par un lien garde ses billets dans son navigateur, sans être obligé d'installer */
  const dejaClient=()=>{try{return !!localStorage['client-'+MARQUE.id]}catch(e){return false}};
  const dejaPC=()=>{try{return localStorage.navigateur==='1'}catch(e){return true}};
  const W={iOS,navigateur:!apk&&!installee&&!MARQUE.pc,base:apk||!MARQUE.id?'colis':'colis-'+MARQUE.id,pc:!apk&&!iOS&&!android,page:!apk&&!installee&&!!MARQUE.id&&!MARQUE.pc&&!/^#(v$|[bc]=)/.test(location.hash)&&!dejaClient()&&(iOS||android||!dejaPC())};
  const ouvrir=u=>{location.href=u};
  /* Le document est imprimé depuis la page elle-même : sur iPhone, une fenêtre à part est bloquée. */
  W.print=async(titre,html)=>{const d=new DOMParser().parseFromString(html,'text/html');let css=[...d.querySelectorAll('style')].map(s=>s.textContent).join(''),format='';
    css=css.replace(/@page\{[^}]*\}/g,m=>{format+=m;return''}).replace(/(^|\})body\{/g,'$1:host{');
    document.querySelectorAll('.impression').forEach(x=>x.remove());
    const hote=document.createElement('div');hote.id='impression';hote.className='impression';const r=hote.attachShadow({mode:'open'});r.innerHTML='<style>'+css+'</style>'+d.body.innerHTML;
    const st=document.createElement('style');st.className='impression';st.textContent=format+'@media screen{#impression{display:none!important}}@media print{html,body{height:auto!important;display:block!important;background:#fff!important}body>*:not(#impression){display:none!important}}';
    document.head.append(st);document.body.append(hote);await Promise.all([...r.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));
    const avant=document.title;document.title=titre;window.addEventListener('afterprint',()=>{document.title=avant},{once:true});window.print()};
  W.sms=(tel,m)=>ouvrir('sms:'+tel.replace(/[^\d+]/g,'')+(iOS?'&':'?')+'body='+encodeURIComponent(m));
  W.whatsapp=(tel,m)=>{const q='phone='+tel+'&text='+encodeURIComponent(m);iOS||android?ouvrir('whatsapp://send?'+q):window.open('https://api.whatsapp.com/send?'+q,'_blank','noopener')};
  W.partager=m=>{if(navigator.share&&(iOS||android))return navigator.share({text:m}).catch(()=>{});iOS||android?ouvrir('whatsapp://send?text='+encodeURIComponent(m)):window.open('https://api.whatsapp.com/send?text='+encodeURIComponent(m),'_blank','noopener')};
  W.ouvrir=u=>{const w=window.open(u,'_blank','noopener');return w};
  W.call=tel=>ouvrir('tel:'+tel.replace(/[^\d+]/g,''));
  const telecharger=(f)=>{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);window.nativeSaved(true)};
  /* iPhone : le fichier passe par la feuille de partage, ouverte par un appui direct. */
  W.save=(nom,mime,texte)=>{const f=new File([texte],nom,{type:mime});if(!iOS||!navigator.canShare||!navigator.canShare({files:[f]}))return telecharger(f);
    sheet('<h2>Votre fichier est prêt</h2><p>Touchez « Enregistrer », puis choisissez « Enregistrer dans Fichiers » ou envoyez-le.</p><button class="btn p" id="wok">Enregistrer</button><button class="btn" id="wno">Annuler</button>');
    const fin=ok=>{closeModal();window.nativeSaved(ok)};
    document.getElementById('wno').onclick=()=>fin(false);
    document.getElementById('wok').onclick=()=>navigator.share({files:[f]}).then(()=>fin(true),e=>{if(e.name!=='AbortError'){closeModal();telecharger(f)}})};
  /* Page d'installation : un seul lien pour les deux téléphones. */
  W.installer=()=>{const el=document.createElement('div');el.id='inst';const safari=!/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|WhatsApp/.test(ua);
    const partage='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
    const win=/Windows/.test(ua),bureau='<h2>Sur ordinateur</h2>'+(win?'<a class="btn p" href="installation-pc.exe" download>Télécharger pour Windows</a><ol><li><span>Ouvrez le fichier téléchargé.</span></li><li><span>Si Windows affiche un écran bleu, choisissez « Informations complémentaires », puis « Exécuter quand même ».</span></li><li><span>L’application s’ouvre et son icône reste sur le Bureau.</span></li></ol>':'<p class="inst-note">L’application marche dans ce navigateur, même sans Internet. Dans Chrome ou Edge, le menu propose aussi de l’installer.</p>')+'<button class="btn'+(win?'':' p')+'" id="inav">Utiliser dans ce navigateur</button>';
    el.innerHTML='<div class="inst-tete"><div class="ouv-logo">'+logoHTML()+'</div><h1></h1><p></p></div><div class="inst-bas">'+(W.pc?bureau:iOS?
      '<h2>Installer sur iPhone</h2>'+(safari?'':'<p class="inst-note">Ouvrez d’abord ce lien dans Safari : copiez-le, puis collez-le dans Safari.</p><button class="btn p" id="icopie">Copier le lien</button>')+
      '<ol><li><span>Touchez Partager '+partage+' en bas de Safari. S’il n’y est pas, touchez d’abord « ••• ».</span></li><li><span>Choisissez « Sur l’écran d’accueil ».</span></li><li><span>Touchez « Ajouter ».</span></li><li><span>Fermez Safari et ouvrez l’application avec sa nouvelle icône.</span></li></ol>'
      :'<h2>Installer sur Android</h2><a class="btn p" href="application.apk" download>Télécharger l’application</a><ol><li><span>Ouvrez le fichier téléchargé.</span></li><li><span>Si le téléphone le demande, autorisez l’installation depuis cette source.</span></li><li><span>Touchez « Installer ».</span></li></ol>')+'</div>';
    el.querySelector('h1').textContent=MARQUE.nom;el.querySelector('.inst-tete p').textContent=MARQUE.slogan;document.body.append(el);
    const nv=el.querySelector('#inav');if(nv)nv.onclick=()=>{try{localStorage.navigateur='1'}catch(e){}location.reload()};
    const c=el.querySelector('#icopie');if(c)c.onclick=()=>navigator.clipboard.writeText(location.href).then(()=>{c.textContent='Lien copié'},()=>{c.textContent=location.href})};
  if(!apk&&MARQUE.id){if(MARQUE.pc)setInterval(()=>fetch('/_vie').then(r=>r.json()).then(j=>{/* programme mis à jour pendant que la fenêtre était ouverte */if(j.code>MARQUE.code&&!document.querySelector('#modal').innerHTML&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))location.reload()}).catch(()=>{}),30000);
    else if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
    if((installee||W.pc)&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}
  return W})();
