'use strict';
/* Démarrage : tout est chargé, on ouvre l'écran qui convient. */
DB.open().then(DB.load).then(Msg.charger).then(Voy.charger).then(Client.lire).then(async()=>{if(DB.cfg&&!DB.users.length){await DB.put([],true);await DB.load()}Sync.soon(500)}).then(async()=>{if(await ouvrirLien())return;const r=Client.d.role;return go(DB.cfg&&r!=='client'?'login':Client.dispo()?r==='client'?'kBillets':r==='agent'?'start':'choix':DB.cfg?'login':'start',null,true)}).then(()=>setTimeout(Maj.discret,4000)).catch(e=>{$('#main').textContent='Impossible d’ouvrir les données : '+e.message});
addEventListener('hashchange',()=>ouvrirLien());
