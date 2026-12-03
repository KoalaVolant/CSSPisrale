/* Ticket Quest V1 — writes only the relevant fields of the existing Todo Quest document. */
(()=>{'use strict';
const M=window.TicketQuestModel,$=s=>document.querySelector(s),main=$('#main'),dialog=$('#dialog'),dialogContent=$('#dialog-content');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc, fmt=n=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n);
const dateLabel=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'—';
const disabled=condition=>condition?' disabled':'', selected=(v,w)=>v===w?' selected':'';
const fields=(list,value,empty='Aucun')=>'<option value="">'+esc(empty)+'</option>'+list.map(x=>'<option value="'+attr(x.id)+'"'+selected(value,x.id)+'>'+esc(x.name)+'</option>').join('');
const pages=['focus','tickets','waiting','parking','stats','settings'];
let page='focus',focusSince=0,reminderDismissed=false,db,auth,user=null,profileRef,ownRef,unsubs=[],revision=0,shared=null,privateState=null,ready=false,busy=false,problem='',demo=false;
let search='',filter='active',pick=false,pickerSearch='',period='all',toastTimer,drag=null,renderPending=false;
const drafts=new Map();
const readyData=()=>ready&&shared&&privateState;
const all=()=>M.tickets(shared||{});
const ticket=id=>all().find(t=>t.id===id);
const focused=t=>privateState?.focus.includes(t.id);
const options=key=>M.levels(shared||{},key);
const categoryList=()=>M.arr(shared?.workCategories).map(c=>typeof c==='string'?c:c?.name).filter(Boolean);
const getLevel=(key,id)=>options(key).find(l=>l.id===id)?.name;
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3500);}
function syncLabel(msg){$('#sync').textContent=msg;}
function showError(message){problem=message;ready=false;syncLabel('Accès indisponible');render();}
function setReady(){ready=!!shared&&!!privateState&&!problem;syncLabel(ready?(demo?'Démo locale':navigator.onLine?'Synchronisé':'Hors connexion — lecture seule'):'Chargement…');if(ready&&page==='focus'&&!focusSince)focusSince=Date.now();render();}
function forget(){ready=false;shared=null;privateState=null;problem='';drafts.clear();search='';pickerSearch='';pick=false;focusSince=0;reminderDismissed=false;cancelDrag();if(dialog.open)dialog.close();}
function detach(){unsubs.forEach(u=>u());unsubs=[];profileRef=null;ownRef=null;revision++;forget();}
function subscribe(u){
 detach();user=u;const stamp=revision;
 profileRef=db.collection('users').doc(u.uid);ownRef=db.collection('ticketQuestUsers').doc(u.uid);
 syncLabel('Chargement du compte…');render();
 function failed(err){if(stamp!==revision)return;forget();showError(err?.code==='permission-denied'?'Accès Firestore refusé. Vérifie la règle ticketQuestUsers indiquée dans le fichier de déploiement.':'Impossible de lire Firebase. Vérifie ta connexion puis actualise.');}
 unsubs.push(profileRef.onSnapshot({includeMetadataChanges:true},snap=>{
  if(stamp!==revision||snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;
  if(!snap.exists){showError('Aucune sauvegarde To Do Quest pour ce compte. Connecte-toi d’abord dans To Do Quest et initialise tes données.');return;}
  shared=snap.data();setReady();
 },failed));
 unsubs.push(ownRef.onSnapshot({includeMetadataChanges:true},snap=>{
  if(stamp!==revision||snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;
  privateState=M.ownState(snap.exists?snap.data():{});setReady();
 },failed));
}
async function mutate(op,own=false){
 if(!readyData()||busy)throw Error('Une opération est déjà en cours ou la connexion est indisponible.');
 if(!demo&&!navigator.onLine)throw Error('Hors connexion : aucune modification n’a été envoyée.');
 const stamp=revision,ref=own?ownRef:profileRef,activeDb=db;let success=false;busy=true;document.body.classList.add('busy');syncLabel(demo?'Démo locale':'Enregistrement…');
 try{
  if(demo){if(own)privateState=M.applyOwn(privateState,op);else shared={...shared,...M.apply(shared,op)};render();success=true;}
  else {
   const result=await activeDb.runTransaction(async tx=>{
    const snap=await tx.get(ref);
    if(!own&&!snap.exists)throw Error('Le document To Do Quest n’existe plus.');
    const latest=snap.exists?snap.data():{};
    if(own){const value=M.applyOwn(latest,op);tx.set(ref,value,{merge:true});return value;}
    const patch=M.apply(latest,op);
    if(Object.keys(patch).length)tx.update(ref,{...patch,_by:'ticketquest-v1',_savedAt:firebase.firestore.FieldValue.serverTimestamp()});
    return patch;
   });
   // Ne jamais réécrire en local un instantané obsolète ; les listeners reçoivent la version serveur.
   if(stamp!==revision)throw Error('Compte changé pendant l’opération.');
   success=true;
   if(!own&&op.kind!=='auto'&&!Object.keys(result).length)toast('Aucune modification nécessaire.');
  }
 }finally{busy=false;document.body.classList.remove('busy');if(stamp===revision){syncLabel(demo?'Démo locale':!navigator.onLine?'Hors connexion':success?'Synchronisé':'Modification non confirmée');render();}}
}
async function act(op,own=false,message='Enregistré'){try{await mutate(op,own);if(message)toast(message);return true;}catch(err){toast(err.message||'Erreur de synchronisation.');render();return false;}}
function nav(){
 const next=location.hash.slice(1);const target=pages.includes(next)?next:'focus';
 if(page!==target){page=target;focusSince=page==='focus'&&ready?Date.now():0;reminderDismissed=false;pick=false;window.scrollTo(0,0);}
 else if(page==='focus'&&ready&&!focusSince)focusSince=Date.now();
 for(const a of document.querySelectorAll('#nav a')){a.classList.toggle('active',a.dataset.page===page);if(a.dataset.page===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
 render();
}
function head(k,title,sub,action=''){return '<header class="page-head"><div><div class="eyebrow">'+esc(k)+'</div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div>'+action+'</header>';}
const button=(text,action,attrs='',cls='')=>'<button type="button" class="'+cls+'" data-action="'+action+'" '+attrs+'>'+text+'</button>';
const tid=t=>'data-ticket="'+attr(t.id)+'"';
const iid=i=>'data-item="'+attr(i.id)+'"';
function empty(title,sub,action=''){return '<div class="empty"><h3>'+esc(title)+'</h3><p>'+esc(sub)+'</p>'+action+'</div>';}
function taskRow(t,i,focus){
 const block=M.items(t).find(x=>x.id===i.dependsOn&&!x.done);
 return '<li class="task '+(i.done?'done':'')+'" data-row="'+attr(i.id)+'" '+tid(t)+'>'+
 '<button type="button" class="grip write" data-grip="'+attr(i.id)+'" '+tid(t)+' aria-label="Déplacer '+attr(i.name)+'" title="Glisser-déposer">⠿</button>'+
 '<input type="checkbox" class="write" data-toggle '+tid(t)+' '+iid(i)+(i.done?' checked':'')+disabled(!!block&&!i.done)+' aria-label="'+attr(i.name)+'">'+
 '<span class="task-name"><span>'+esc(i.name)+'</span>'+(block?'<small>Après : '+esc(block.name)+'</small>':'')+'</span>'+
 (!focus||i.done?'<span class="pts">'+(i.done?'+':'')+fmt(M.itemValue(shared,t,i))+' pts</span>':'')+
 (!focus?button('⋯','editItem',tid(t)+' '+iid(i)+' aria-label="Modifier la tâche"','icon'):'')+'</li>';
}
function ticketCard(t,focus=false){
 const state=M.state(t),items=M.items(t),earned=M.ticketPoints(shared,t),tags=[t.category,getLevel('workTicketTypes',t.typeId),getLevel('workUrgencies',t.urgency),getLevel('workDifficulties',t.difficulty)].filter(Boolean);
 const url=M.safeUrl(t.url),inputDraft=drafts.get(t.id)||{};
 return '<article class="card '+state+'"><div class="card-head"><div><span class="badge '+state+'">'+M.labels[state]+'</span><h2>'+esc(t.name)+'</h2></div>'+button(focused(t)?'− Focus':'+ Focus','focus',tid(t)+' data-value="'+!focused(t)+'"','icon write')+'</div>'+
 (tags.length?'<div class="tags">'+tags.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>':'')+
 (t.customStatus?'<div class="meta">'+esc(t.customStatus)+'</div>':'')+
 (M.waiting(t)?'<div class="note warn">En attente'+(t.waitingPerson?' : '+esc(t.waitingPerson):'')+(t.followUpDate?' · Relance le '+dateLabel(t.followUpDate):'')+'</div>':'')+
 (M.cooling(t)?'<div class="note">Cooling jusqu’au '+dateLabel(t.coolingUntil)+(M.pending(t)?' · actions inachevées : clôture bloquée':'')+'</div>':'')+
 (!focus&&t.due?'<div class="meta">Échéance : '+dateLabel(t.due)+'</div>':'')+
 (items.length?'<ul class="tasks">'+items.map(i=>taskRow(t,i,focus)).join('')+'</ul>':'<div class="meta">Aucune tâche pour le moment.</div>')+
 (!t.done?'<form class="add-form write" data-form="add" '+tid(t)+'><input name="name" maxlength="200" required placeholder="Nouvelle tâche" value="'+attr(inputDraft.name||'')+'" aria-label="Nouvelle tâche"><input name="points" type="number" min="0" max="100000" step="0.01" value="'+attr(inputDraft.points??privateState.defaultPoints)+'" required aria-label="Points de base"><button class="primary">＋</button></form>':'')+
 '<div class="foot">'+(url?'<a href="'+attr(url)+'" target="_blank" rel="noopener noreferrer">↗ Salesforce</a>':'')+
 button('Modifier','edit',tid(t))+
 (!t.done&&!M.pending(t)&&!M.cooling(t)?button(M.waiting(t)?'Reprendre':'En attente','waiting',tid(t)+' data-value="'+!M.waiting(t)+'"','write'):'')+
 (!t.done&&!M.cooling(t)?button('Cooling','cooling',tid(t),'write'):'')+
 (M.cooling(t)?button('＋7 j','extend',tid(t),'write')+button('Réouvrir','reopen',tid(t),'write'):'')+
 (!t.done&&items.length&&!M.pending(t)?button('Terminer','finish',tid(t),'write'):'')+
 (t.done?button('Rouvrir','reopen',tid(t),'write'):'')+
 (!focus?button('Supprimer','removeTicket',tid(t),'danger write'):'')+
 '<span class="earn"><b>+'+fmt(earned)+'</b> pts gagnés</span></div>'+
 (!focus&&M.arr(t.activityHistory).length?'<details><summary>Historique</summary><ul>'+M.arr(t.activityHistory).slice().reverse().map(e=>'<li>'+esc(new Date(e.at).toLocaleString('fr-FR'))+' · '+esc(e.label)+'</li>').join('')+'</ul></details>':'')+'</article>';
}
function focusView(){
 const active=privateState.focus.map(ticket).filter(Boolean),available=all().filter(t=>!t.done&&!focused(t));
 const choices=available.filter(t=>String(t.name).toLocaleLowerCase('fr').includes(pickerSearch.toLocaleLowerCase('fr')));
 return head('Espace de travail','Concentration','Uniquement les tickets sur lesquels tu veux avancer.',button('＋ Sélectionner des tickets','picker','','primary'))+
 '<div id="focus-reminder" class="note warn hidden" style="margin-bottom:16px"><div class="inline"><span>Voilà deux heures que tu es sur la page Concentration. Pense à faire une pause si tu en as besoin.</span>'+button('Masquer','dismissReminder')+'</div></div>'+
 '<div class="toolbar">'+button('✎ Parking rapide','parkDialog')+button('＋ Nouveau ticket','create')+'<span class="subtle">'+active.length+' ticket'+(active.length===1?'':'s')+' sélectionné'+(active.length===1?'':'s')+'</span></div>'+
 (pick?'<section class="panel focus-picker"><input id="picker-search" type="search" placeholder="Rechercher un ticket" value="'+attr(pickerSearch)+'" aria-label="Rechercher un ticket">'+(choices.length?choices.map(t=>button('<span>'+esc(t.name)+'</span><b>＋</b>','focus',tid(t)+' data-value="true"','choice write')).join(''):'<p class="meta">Aucun ticket correspondant.</p>')+button('Fermer la sélection','picker')+'</section>':'')+
 '<div class="grid">'+(active.length?active.map(t=>ticketCard(t,true)).join(''):empty('Aucun ticket sélectionné','Choisis les tickets à afficher ici. Ils restent sélectionnés jusqu’à leur retrait.',button('Choisir des tickets','picker','','primary')))+
 privateState.focus.filter(id=>!ticket(id)).map(id=>'<div class="panel meta">Un ticket sélectionné a été supprimé. '+button('Retirer','focus','data-ticket="'+attr(id)+'" data-value="false"','write')+'</div>').join('')+'</div>';
}
function ticketsView(){
 const query=search.trim().toLocaleLowerCase('fr');
 const rows=all().filter(t=>(filter==='all'||(filter==='active'?['active','ready'].includes(M.state(t)):M.state(t)===filter))&&[t.name,t.category,t.customStatus,t.url,...M.items(t).map(i=>i.name)].join(' ').toLocaleLowerCase('fr').includes(query));
 return head('Gestion des tickets','Tickets','Tes tickets To Do Quest, synchronisés en direct.',button('＋ Nouveau ticket','create','','primary'))+
 '<div class="toolbar"><input id="ticket-search" type="search" placeholder="Rechercher un ticket, une catégorie, une tâche…" value="'+attr(search)+'"><select id="ticket-filter">'+[['active','À traiter'],['all','Tous'],['waiting','En attente'],['cooling','Cooling'],['done','Terminés']].map(([v,n])=>'<option value="'+v+'"'+selected(filter,v)+'>'+n+'</option>').join('')+'</select><span class="subtle">'+rows.length+' résultat(s)</span></div><div class="grid">'+(rows.length?rows.map(t=>ticketCard(t)).join(''):empty('Aucun ticket','Change les filtres ou crée un ticket.'))+'</div>';
}
function waitingView(){
 const cooling=all().filter(M.cooling).sort((a,b)=>a.coolingUntil.localeCompare(b.coolingUntil)),waiting=all().filter(M.waiting).sort((a,b)=>(a.followUpDate||'9999').localeCompare(b.followUpDate||'9999'));
 return head('Suivi','Attentes & cooling','Les tickets ne nécessitant pas d’action immédiate.')+'<h2>En attente · '+waiting.length+'</h2><div class="grid">'+(waiting.length?waiting.map(t=>ticketCard(t)).join(''):empty('Aucun ticket en attente','Les tickets en attente apparaîtront ici.'))+'</div><h2>Cooling · '+cooling.length+'</h2><p class="meta">Clôture après sept jours si toutes les tâches sont terminées, lorsque l’une des applications est ouverte et connectée.</p><div class="grid">'+(cooling.length?cooling.map(t=>ticketCard(t)).join(''):empty('Aucun cooling','Aucun ticket dans ce statut.'))+'</div>';
}
function parkingView(){return head('Notes rapides','Parking mental','Dépose une idée sans perdre le fil de tes tickets.')+'<section class="panel"><form class="parking-form write" data-form="park"><input name="name" id="park-input" required maxlength="500" placeholder="À faire ou à garder en tête…"><button class="primary">Ajouter</button></form>'+
 (privateState.parking.length?privateState.parking.map(n=>'<div class="parking-row '+(n.done?'done':'')+'"><input class="write" type="checkbox" data-park-check="'+attr(n.id)+'"'+(n.done?' checked':'')+' aria-label="Marquer comme traitée"><span>'+esc(n.name)+'</span>'+button('×','parkRemove','data-id="'+attr(n.id)+'" aria-label="Supprimer la note"','icon write')+'</div>').join(''):'<p class="meta">Le parking est vide.</p>')+'</section>';}
function statistics(){
 let from='';if(period!=='all'){const days=Number(period);const now=new Date();now.setDate(now.getDate()-days+1);from=M.day(now);}const s=M.stats(shared,from,M.day());
 const metric=(label,value)=>'<div class="panel metric"><small>'+label+'</small><strong>'+fmt(value)+'</strong></div>';
 return head('Suivi','Statistiques','Les points affichés sont ceux des tâches de tickets, déjà comptés dans To Do Quest.')+
 '<div class="toolbar"><label class="inline">Période <select id="stats-period">'+[['all','Tout'],['1','Aujourd’hui'],['7','7 jours'],['30','30 jours']].map(([v,n])=>'<option value="'+v+'"'+selected(period,v)+'>'+n+'</option>').join('')+'</select></label></div>'+
 '<div class="count-grid">'+metric('Tâches validées',s.actions)+metric('Tickets terminés',s.closed)+metric('Points gagnés',s.earned)+'</div>'+
 '<section class="panel"><h2>Par catégorie</h2><div class="table-wrap"><table><thead><tr><th>Catégorie</th><th>Tâches</th><th>Tickets</th><th>Points gagnés</th></tr></thead><tbody>'+Object.entries(s.byCategory).sort((a,b)=>b[1].points-a[1].points).map(([k,r])=>'<tr><td>'+esc(k)+'</td><td>'+r.actions+'</td><td>'+r.tickets+'</td><td>'+fmt(r.points)+'</td></tr>').join('')+'</tbody></table></div>'+(!Object.keys(s.byCategory).length?'<p class="meta">Pas encore de données pour cette période.</p>':'')+'<p class="meta">Statistiques des tickets présents dans la base. Les tickets supprimés ne figurent plus ici, mais leurs points validés sont conservés dans le solde de To Do Quest.</p></section>';
}
function settings(){
 const groups=[['workTicketTypes','Types de tickets'],['workUrgencies','Urgences'],['workDifficulties','Difficultés']];
 return head('Préférences','Configuration','Les barèmes de tickets sont communs avec To Do Quest.')+
 '<div class="grid"><section class="panel"><h2>Points par défaut</h2><form class="inline write" data-form="defaultPoints"><input type="number" name="points" min="0" max="100000" step="0.01" value="'+attr(privateState.defaultPoints)+'" required><button>Enregistrer</button></form><p class="meta">Valeur initiale lors de l’ajout d’une tâche, ajustable à chaque fois.</p></section>'+
 '<section class="panel"><h2>Catégories</h2>'+categoryList().map(c=>'<div class="setting-row"><span>'+esc(c)+'</span></div>').join('')+'<form class="inline write" data-form="category"><input name="name" required maxlength="120" placeholder="Nouvelle catégorie"><button>Ajouter</button></form></section>'+
 groups.map(([key,title])=>'<section class="panel"><h2>'+title+'</h2>'+options(key).map(l=>'<div class="setting-row"><span>'+esc(l.name)+'</span><b class="pts">'+(l.pointMode==='multiply'?'×':'＋')+fmt(Number(l.pointValue)||0)+'</b>'+button('Modifier','level','data-key="'+key+'" data-id="'+attr(l.id)+'"','icon')+'</div>').join('')+button('＋ Ajouter','level','data-key="'+key+'"')+'</section>').join('')+'</div><p class="note" style="margin-top:16px">Les tickets utilisent la grille de points de To Do Quest. Modifier un barème peut recalculer la valeur des tâches déjà terminées, comme dans To Do Quest.</p>';
}
function render(){
 if(drag){renderPending=true;return;}
 const focusEl=document.activeElement,focusId=focusEl?.id,caret=focusEl?.selectionStart;
 const parkText=$('#park-input')?.value;
 if(!readyData()){
  main.innerHTML='<section class="welcome"><img src="icon.svg" alt=""><h1>Ticket Quest</h1><p>'+esc(problem|| (user?'Chargement de tes tickets…':'Connecte-toi avec le même compte Google que To Do Quest pour retrouver tes tickets et créditer tes points.'))+'</p>'+(!user?button('Connexion Google','login','','primary')+' '+button('Essayer avec des exemples','demo'):'<a href="../tododo/index.html">Ouvrir To Do Quest</a>')+'</section>';return;
 }
 main.innerHTML=({focus:focusView,tickets:ticketsView,waiting:waitingView,parking:parkingView,stats:statistics,settings})[page]();
 if(parkText!==undefined&&$('#park-input'))$('#park-input').value=parkText;
 if(focusId){const el=document.getElementById(focusId);if(el){el.focus({preventScroll:true});if(typeof caret==='number'&&el.setSelectionRange)try{el.setSelectionRange(caret,caret);}catch{}}}
 updateReminder();
}
function updateReminder(){const el=$('#focus-reminder');if(el)el.classList.toggle('hidden',!(page==='focus'&&focusSince&&Date.now()-focusSince>=7200000&&!reminderDismissed));}
function openDialog(title,content,submit,extra=''){
 dialogContent.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+esc(title)+'</h2>'+button('×','closeDialog','aria-label="Fermer"','icon')+'</div><form class="dialog-form" id="editor">'+content+'<p class="dialog-message" id="dialog-message"></p><div class="dialog-actions">'+extra+button('Annuler','closeDialog')+'<button type="submit" class="primary write">Enregistrer</button></div></form>';
 dialog.showModal();
 $('#editor').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,msg=$('#dialog-message');if(busy)return;try{await submit(Object.fromEntries(new FormData(form)));dialog.close();toast('Enregistré');}catch(err){msg.textContent=err.message||'Échec de l’enregistrement';}});
}
const field=(label,key,value='',type='text',extra='',wide=false)=>'<label class="field'+(wide?' wide':'')+'">'+label+'<input type="'+type+'" name="'+key+'" value="'+attr(value)+'" '+extra+'></label>';
const selectField=(label,key,opts)=>'<label class="field">'+label+'<select name="'+key+'">'+opts+'</select></label>';
function editTicket(t){
 const p=t||{};const categories=[...new Set([...categoryList(),p.category].filter(Boolean))];
 openDialog(t?'Modifier le ticket':'Nouveau ticket','<div class="form-grid">'+field('Intitulé (référence ou titre court)','name',p.name,'text','required maxlength="200"',true)+field('Lien Salesforce','url',p.url,'url','placeholder="https://…" maxlength="2000"',true)+
 selectField('Catégorie','category','<option value="">Sans catégorie</option>'+categories.map(c=>'<option value="'+attr(c)+'"'+selected(c,p.category)+'>'+esc(c)+'</option>').join(''))+
 selectField('Type','typeId',fields(options('workTicketTypes'),p.typeId,'Sans type'))+selectField('Urgence','urgency',fields(options('workUrgencies'),p.urgency,'Sans urgence'))+selectField('Difficulté','difficulty',fields(options('workDifficulties'),p.difficulty,'Sans difficulté'))+
 field('Début','startDate',p.startDate||M.day(),'date')+field('Échéance','due',p.due,'date')+field('Statut personnalisé / blocage','customStatus',p.customStatus,'text','maxlength="100"',true)+field('Personne / service attendu','waitingPerson',p.waitingPerson,'text','maxlength="120"')+field('Relance','followUpDate',p.followUpDate,'date')+
 (!t?field('Première tâche (facultative)','firstTask','','text','maxlength="200"')+field('Points de base','firstPoints',privateState.defaultPoints,'number','min="0" max="100000" step="0.01"'):'')+'</div><p class="meta">Évite de saisir des informations confidentielles : conserve les détails clients dans Salesforce.</p>',
 async data=>{await mutate(t?{kind:'edit',ticket:t.id,data,base:M.clone(t)}:{kind:'create',data:{...data,id:M.id()}});});
}
function editItem(t,i){openDialog('Modifier la tâche',field('Intitulé','name',i.name,'text','required maxlength="200"')+field('Points de base','points',i.points,'number','required min="0" max="100000" step="0.01"')+
 selectField('Dépend de','dependsOn',fields(M.items(t).filter(x=>x.id!==i.id).map(x=>({id:x.id,name:x.name})),i.dependsOn,'Aucune')),
 data=>mutate({kind:'editItem',ticket:t.id,item:i.id,data,base:M.clone(i)}),button('Supprimer','removeItem',tid(t)+' '+iid(i),'danger write'));}
function editLevel(key,level){const l=level||{};openDialog(level?'Modifier le barème':'Ajouter un barème',field('Nom','name',l.name,'text','required maxlength="100"')+field('Couleur','color',l.color||'#64748b','color')+selectField('Calcul','pointMode','<option value="add"'+selected(l.pointMode,'add')+'>Addition</option><option value="multiply"'+selected(l.pointMode,'multiply')+'>Multiplication</option>')+field('Valeur','pointValue',l.pointValue??0,'number','required min="0" max="100000" step="0.01"'),data=>mutate({kind:'saveLevel',key,data:{...data,id:l.id||M.id()},base:level?M.clone(level):null}));}
function startDemo(){
 detach();demo=true;user=null;problem='';const d=M.day();
 shared={workTickets:[{id:'demo1',name:'#000001 — Synchronisation de fichiers',category:'Poste de travail',items:[{id:'a',name:'Vérifier la synchronisation',points:5,done:true,doneAt:d},{id:'b',name:'Contrôler la configuration',points:10,done:false},{id:'c',name:'Valider le fonctionnement',points:5,done:false,dependsOn:'b'}],done:false,waiting:false},{id:'demo2',name:'#000002 — Connexion VPN',category:'Réseau',items:[{id:'d',name:'Tester la connexion',points:10,done:false},{id:'e',name:'Contrôler le journal',points:5,done:false}],done:false,waiting:false}],workCategories:[{name:'Poste de travail'},{name:'Réseau'}]};
 privateState=M.ownState({focus:['demo1','demo2']});$('#auth').textContent='Connexion Google';$('#auth').disabled=!auth;setReady();toast('Exemples fictifs : aucune donnée Firebase modifiée.');
}
async function login(){if(!auth){toast('Firebase indisponible.');return;}try{if(demo){detach();demo=false;render();}await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());}catch(e){toast(e.message||'Connexion impossible.');}}
async function signOut(){try{await auth.signOut();}catch(e){toast('Déconnexion impossible.');}}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action, t=ticket(b.dataset.ticket),item=t&&M.items(t).find(i=>i.id===b.dataset.item);
 if(a==='login'){login();return;}if(a==='demo'){startDemo();return;}if(a==='closeDialog'){dialog.close();return;}
 if(!readyData())return;
 switch(a){
 case 'picker':pick=!pick;pickerSearch='';render();if(pick)$('#picker-search')?.focus();break;
 case 'dismissReminder':reminderDismissed=true;updateReminder();break;
 case 'create':editTicket();break;
 case 'edit':if(t)editTicket(t);break;
 case 'editItem':if(item)editItem(t,item);break;
 case 'focus':await act({kind:'focus',ticket:b.dataset.ticket,value:b.dataset.value==='true'},true,b.dataset.value==='true'?'Ajouté au focus':'Retiré du focus');break;
 case 'waiting':await act({kind:'waiting',ticket:t.id,value:b.dataset.value==='true'});break;
 case 'cooling':case 'extend':case 'reopen':case 'finish':if(t)await act({kind:a,ticket:t.id});break;
 case 'removeTicket':if(t&&confirm('Supprimer ce ticket dans les deux applications ? Les points déjà gagnés restent conservés.'))await act({kind:a,ticket:t.id});break;
 case 'removeItem':if(item&&confirm('Supprimer cette tâche dans les deux applications ? Les points déjà gagnés restent conservés.')){if(await act({kind:a,ticket:t.id,item:item.id}))dialog.close();}break;
 case 'parkDialog':openDialog('Parking rapide',field('Note','name','','text','required maxlength="500"'),data=>mutate({kind:'park',id:M.id(),name:data.name},true));break;
 case 'parkRemove':await act({kind:a,id:b.dataset.id},true);break;
 case 'level':editLevel(b.dataset.key,options(b.dataset.key).find(x=>x.id===b.dataset.id));break;
 }
});
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.matches('[data-form]'))return;e.preventDefault();const data=Object.fromEntries(new FormData(f)),type=f.dataset.form;
 if(type==='add'){const id=f.dataset.ticket;if(await act({kind:'add',ticket:id,id:M.id(),name:data.name,points:data.points})){drafts.delete(id);render();}}
 else if(type==='park'){if(await act({kind:'park',id:M.id(),name:data.name},true)){if($('#park-input'))$('#park-input').value='';}}
 else if(type==='defaultPoints')await act({kind:'defaultPoints',value:data.points},true);
 else if(type==='category')await act({kind:'addCategory',name:data.name});
});
document.addEventListener('input',e=>{
 const el=e.target;if(el.id==='ticket-search'){search=el.value;render();return;}if(el.id==='picker-search'){pickerSearch=el.value;render();return;}
 const f=el.closest('form[data-form="add"]');if(f)drafts.set(f.dataset.ticket,Object.fromEntries(new FormData(f)));
});
document.addEventListener('change',async e=>{
 const el=e.target;if(el.id==='ticket-filter'){filter=el.value;render();return;}if(el.id==='stats-period'){period=el.value;render();return;}
 if(el.matches('[data-toggle]')){const t=ticket(el.dataset.ticket),i=t&&M.items(t).find(x=>x.id===el.dataset.item);if(!i)return;const next=el.checked;el.checked=!!i.done;await act({kind:'toggle',ticket:t.id,item:i.id,done:next});}
 else if(el.matches('[data-park-check]'))await act({kind:'parkDone',id:el.dataset.parkCheck,value:el.checked},true);
});
function cancelDrag(){if(!drag)return;drag.source.classList.remove('dragged');drag.target?.classList.remove('drag-target');drag=null;if(renderPending){renderPending=false;render();}}
document.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-grip]');if(!h||e.button!==0||!e.isPrimary||busy||!readyData())return;e.preventDefault();const row=h.closest('[data-row]');drag={ticket:h.dataset.ticket,item:h.dataset.grip,pointer:e.pointerId,source:row,target:null};row.classList.add('dragged');h.setPointerCapture(e.pointerId);});
document.addEventListener('pointermove',e=>{if(!drag||drag.pointer!==e.pointerId)return;const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-row]');drag.target?.classList.remove('drag-target');drag.target=row&&row.dataset.ticket===drag.ticket&&row!==drag.source?row:null;drag.target?.classList.add('drag-target');});
document.addEventListener('pointerup',async e=>{if(!drag||drag.pointer!==e.pointerId)return;const {ticket,item,target}=drag;cancelDrag();if(target)await act({kind:'move',ticket,item,target:target.dataset.row});});
document.addEventListener('pointercancel',cancelDrag);document.addEventListener('lostpointercapture',cancelDrag);
document.addEventListener('keydown',e=>{const h=e.target.closest('[data-grip]');if(!h||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const t=ticket(h.dataset.ticket);if(!t)return;const list=M.items(t),pos=list.findIndex(i=>i.id===h.dataset.grip),target=list[pos+(e.key==='ArrowUp'?-1:1)];if(target)act({kind:'move',ticket:t.id,item:h.dataset.grip,target:target.id});});
window.addEventListener('hashchange',nav);
window.addEventListener('online',()=>{if(!demo)syncLabel(ready?'Synchronisé':'Connexion…');});
window.addEventListener('offline',()=>{if(!demo)syncLabel('Hors connexion — lecture seule');});
$('#auth').addEventListener('click',()=>user?signOut():login());
setInterval(()=>{updateReminder();if(readyData()&&!busy&&(demo||navigator.onLine)&&all().some(t=>M.cooling(t)&&Date.parse(t.coolingUntil)<=Date.now()&&!M.pending(t)))act({kind:'auto'},false,'');},15000);
nav();
try{
 if(!window.firebase||!window.FIREBASE_CONFIG)throw Error('Firebase indisponible');
 firebase.initializeApp(window.FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore();
 $('#auth').disabled=false;
 auth.onAuthStateChanged(u=>{if(u){demo=false;$('#auth').textContent='Déconnexion';subscribe(u);}else if(!demo){detach();user=null;$('#auth').textContent='Connexion Google';syncLabel('Non connecté');render();}},()=>showError('Authentification indisponible.'));
}catch(e){syncLabel('Firebase indisponible');render();}
})();
