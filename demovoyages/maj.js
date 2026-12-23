'use strict';
/* Mise à jour depuis le menu. Android vérifie lui-même que la nouvelle version vient du même éditeur. */
const Maj={info:null,etat:'',occupe:false,
  apk:()=>!!(window.Android&&Android.majInstaller),
  base(){if(!window.Android&&!MARQUE.pc)return'';const u=(DB.cfg&&DB.cfg.sync&&DB.cfg.sync.url)||MARQUE.serveur;return u&&MARQUE.id?u.replace(/\/+$/,'')+'/app/'+MARQUE.id+'/':null},
  neuve:()=>!!(Maj.info&&Maj.info.code>(MARQUE.code||0)),
  async chercher(){const b=Maj.base();if(b===null||!MARQUE.id)throw new Error('Reliez d’abord l’application au serveur : Menu, Synchronisation.');
    let r,j;try{r=await fetch(b+'version.json?'+Date.now(),{cache:'no-store'});j=r.ok&&await r.json()}catch(e){throw new Error('Pas de connexion au serveur.')}
    if(!j||!Number.isSafeInteger(j.code)||!/^[0-9a-f]{64}$/.test(j.sha256||''))throw new Error('Aucune version n’est publiée pour cette application.');Maj.info=j;if(Maj.neuve()&&!Maj.occupe)Maj.etat='';return Maj.neuve()},
  /* une vérification discrète par jour */
  async discret(){try{if(Date.now()-(+localStorage.majvue||0)<864e5&&!Maj.info)return;await Maj.chercher();localStorage.majvue=Maj.neuve()?0:Date.now();if(me)refresh('home')}catch(e){}},
  bandeau:()=>Maj.neuve()?`<button class="alerte" data-a="goto" data-v="maj">Version ${esc(Maj.info.v)} disponible : mettre à jour</button>`:'',
  dire(t){Maj.etat=t;const e=$('#me');if(e)e.textContent=t},
  async installer(){if(Maj.occupe)return;Maj.occupe=true;
    if(window.Android){if(!Maj.apk()){Maj.occupe=false;throw new Error('Installez cette version à la main une première fois.')}Maj.dire('Téléchargement…');Android.majInstaller(Maj.base()+'application.apk?'+Maj.info.code,Maj.info.sha256);return}
    if(MARQUE.pc){Maj.occupe=false;const a=document.createElement('a');a.href=Maj.base()+'installation-pc.exe';a.download='';a.click();Maj.dire('Ouvrez le fichier téléchargé : la nouvelle version remplace celle-ci et vos colis restent.');return}
    Maj.dire('Téléchargement…');try{const s=await navigator.serviceWorker.ready;let fait=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!fait){fait=true;location.reload()}});await s.update();
      const w=s.installing||s.waiting;if(!w){location.reload();return}const go=()=>w.postMessage('maintenant');if(w.state==='installed')go();else w.addEventListener('statechange',()=>{if(w.state==='installed')go();if(w.state==='redundant'){Maj.occupe=false;Maj.dire('La mise à jour a échoué. Réessayez.')}})}
    catch(e){Maj.occupe=false;Maj.dire('');throw new Error('La mise à jour a échoué. Vérifiez votre connexion.')}}
};
window.nativeMaj=(e,x)=>{if(e==='progres')return Maj.dire('Téléchargement : '+x+' %');Maj.occupe=e==='confirmer';
  Maj.dire({confirmer:'Touchez « Mettre à jour » dans la fenêtre d’Android.',annule:'Mise à jour annulée. Vos données sont intactes.',reseau:'Téléchargement interrompu. Vérifiez votre connexion.',fichier:'Le fichier reçu est abîmé. Réessayez.',editeur:'Cette version ne peut pas remplacer la vôtre. Sauvegardez vos données et contactez votre fournisseur.',place:'Pas assez de place sur le téléphone.'}[e]||'Installation impossible. Contactez votre fournisseur.')};
