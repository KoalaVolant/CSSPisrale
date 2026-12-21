/* Ticket Quest V8 — writes only the relevant fields of the existing Todo Quest document. */
(()=>{'use strict';
const M=window.TicketQuestModel,$=s=>document.querySelector(s),main=$('#main'),dialog=$('#dialog'),dialogContent=$('#dialog-content');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc, fmt=n=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n);
const dateLabel=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'—';
const disabled=condition=>condition?' disabled':'', selected=(v,w)=>v===w?' selected':'';
const fields=(list,value,empty='Aucun')=>'<option value="">'+esc(empty)+'</option>'+list.map(x=>'<option value="'+attr(x.id)+'"'+selected(value,x.id)+'>'+esc(x.name)+'</option>').join('');
const pages=['focus','tickets','waiting','parking','replies','stats','settings'];
let page='focus',focusSince=0,reminderDismissed=false,db,auth,user=null,profileRef,ownRef,unsubs=[],revision=0,shared=null,privateState=null,ready=false,busy=false,problem='',demo=false;
let search='',filter='open',pick=false,pickerSearch='',period='all',toastTimer,drag=null,renderPending=false;
const drafts=new Map(),expanded=new Set(),metaDrafts=new Map(),itemEditors=new Map(),scheduleDrafts=new Map();
const itemKey=(t,i)=>JSON.stringify([t.id,i.id]);
let createDraft={},advancedCreate=false,sort='oldest';
const settingsDrafts=new Map();let categoryEdit=null;
const settingsKey=f=>JSON.stringify([f.dataset.form,f.dataset.key||'',f.dataset.oldName||'']);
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
function forget(){ready=false;shared=null;privateState=null;problem='';drafts.clear();expanded.clear();metaDrafts.clear();itemEditors.clear();scheduleDrafts.clear();settingsDrafts.clear();categoryEdit=null;createDraft={};advancedCreate=false;sort='oldest';filter='open';search='';pickerSearch='';pick=false;focusSince=0;reminderDismissed=false;cancelDrag();if(dialog.open)dialog.close();}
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
    if(Object.keys(patch).length)tx.update(ref,{...patch,_by:'ticketquest-v9',_savedAt:firebase.firestore.FieldValue.serverTimestamp()});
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
 const block=M.items(t).find(x=>x.id===i.dependsOn&&!x.done),editor=itemEditors.get(itemKey(t,i));
 const controls=button('✎','editItem',tid(t)+' '+iid(i)+' aria-label="Modifier la tâche" title="Modifier la tâche"','icon task-edit write')+
 button('×','removeItem',tid(t)+' '+iid(i)+' aria-label="Supprimer la tâche" title="Supprimer la tâche"','icon danger task-delete write');
 return '<li class="task '+(i.done?'done':'')+(editor?' editing':'')+'" data-row="'+attr(i.id)+'" '+tid(t)+'>'+
 '<div class="task-line"><button type="button" class="grip write" data-grip="'+attr(i.id)+'" '+tid(t)+' aria-label="Déplacer '+attr(i.name)+'" title="Glisser-déposer">⠿</button>'+
 '<input type="checkbox" class="write" data-toggle '+tid(t)+' '+iid(i)+(i.done?' checked':'')+disabled(!!block&&!i.done)+' aria-label="'+attr(i.name)+'">'+
 '<span class="task-name"><span>'+esc(i.name)+'</span>'+(block?'<small>Après : '+esc(block.name)+'</small>':'')+'</span>'+
 (!focus||i.done?'<span class="pts">'+(i.done?'+':'')+fmt(M.itemValue(shared,t,i))+' pts</span>':'')+controls+'</div>'+
 (editor?'<form class="task-editor write" data-form="editItem" '+tid(t)+' '+iid(i)+'>'+field('Intitulé','name',editor.data.name,'text','required maxlength="200"')+
 field('Points de base','points',editor.data.points,'number','required min="0" max="100000" step="0.01"')+
 selectField('Dépend de','dependsOn',fields(M.items(t).filter(x=>x.id!==i.id).map(x=>({id:x.id,name:x.name})),editor.data.dependsOn,'Aucune'))+
 '<div class="inline"><button class="primary" type="submit">OK</button>'+button('Annuler','cancelItem',tid(t)+' '+iid(i))+'</div></form>':'')+'</li>';
}
function quickMeta(t){
 const draft=metaDrafts.get(t.id),p=draft?.data||t;
 return '<form class="ticket-quick-meta write" data-form="ticketMeta" '+tid(t)+'>'+
 '<label class="quick-meta-field"><span>Statut personnalisé</span><input id="status-'+attr(t.id)+'" name="customStatus" value="'+attr(p.customStatus||'')+'" placeholder="Ex. Retour client" maxlength="100"></label>'+
 '<label class="quick-meta-field"><span>Personne attendue</span><input id="person-'+attr(t.id)+'" name="waitingPerson" value="'+attr(p.waitingPerson||'')+'" placeholder="Nom / service" maxlength="120"></label>'+
 '<div class="meta-controls"><button type="submit" class="meta-save">Enregistrer</button>'+button('×','resetMeta',tid(t)+' aria-label="Annuler les modifications du statut et de la personne" title="Annuler les modifications"','meta-reset'+(draft?'':' hidden'))+'</div></form>';
}
function tag(label,value,cls){return value?'<span class="info-tag '+cls+'"><b>'+label+' :</b> '+esc(value)+'</span>':'';}
function reconcileScheduleMeta(t){
 const draft=metaDrafts.get(t.id);
 // Seul le marqueur historique Scheduled est effacé lors de la migration ; ne pas perdre une saisie de personne en cours.
 if(draft&&String(t.customStatus||'').trim().toLowerCase()==='scheduled'){
  if(String(draft.data.customStatus||'').trim().toLowerCase()==='scheduled')draft.data.customStatus='';
  if(String(draft.base.customStatus||'').trim().toLowerCase()==='scheduled')draft.base.customStatus='';
 }
}
function scheduleLabel(t){return M.validSchedule(t.scheduledAt)?dateLabel(t.scheduledAt)+' · '+t.scheduledAt.slice(11,16):'Horaire à définir';}
function scheduleForm(t){
 const draft=scheduleDrafts.get(t.id);if(!draft||t.done)return '';
 return '<form class="schedule-form write" data-form="schedule" '+tid(t)+'><label class="field">Date (Paris)<input id="schedule-date-'+attr(t.id)+'" type="date" name="date" required value="'+attr(draft.date)+'"></label><label class="field">Heure<input id="schedule-time-'+attr(t.id)+'" type="time" name="time" required value="'+attr(draft.time)+'"></label><div class="schedule-controls"><button class="primary" type="submit">Enregistrer le RDV</button>'+button('Annuler','cancelSchedule',tid(t))+(M.scheduled(t)?button('Déplanifier','unschedule',tid(t),'danger write'):'')+'</div></form>';
}
function ticketCard(t,focus=false){
 const state=M.state(t),items=M.items(t),earned=M.ticketPoints(shared,t),tags=tag('Catégorie',t.category,'category-tag')+tag('Type',getLevel('workTicketTypes',t.typeId),'type-tag')+tag('Urgence',getLevel('workUrgencies',t.urgency),'urgency-tag')+tag('Difficulté',getLevel('workDifficulties',t.difficulty),'difficulty-tag');
 const url=M.safeUrl(t.url),inputDraft=drafts.get(t.id)||{},open=focus||expanded.has(t.id),age=M.ageHours(t),remaining=items.filter(i=>!i.done).length;
 const finish=!t.done&&!M.pending(t)?button('Terminer','finish',tid(t),'write compact-action'):'';
 const actionBadge=t.done?'':'<span class="action-badge '+(remaining?'action-required':'action-clear')+'" title="'+(remaining?remaining+' action(s) restante(s)':items.length?'Toutes les tâches sont terminées':'Aucune tâche renseignée')+'">'+(remaining?'● À faire · '+remaining:'✓ Rien à faire')+'</span>';

 return '<article class="card compact-card '+state+(remaining?' has-actions':' no-actions')+(open?' expanded':'')+'"><div class="compact-head">'+
 (focus?'<div class="compact-title">': '<button type="button" class="ticket-toggle compact-title" data-action="expand" '+tid(t)+' aria-expanded="'+open+'"><span class="chevron">'+(open?'▾':'▸')+'</span><span class="title-content">')+
 '<strong>'+esc(t.name)+'</strong><span class="compact-meta">'+actionBadge+'<span class="badge ' +state+'">État : '+M.labels[state]+'</span>'+
 (age!==null?'<span class="age" data-age-ticket="'+attr(t.id)+'" title="Ancienneté Salesforce">'+fmt(age)+' h</span>':'')+
 tags+(privateState.resume?.[t.id]&&!t.done?'<span class="resume-badge" title="Note de reprise">📍</span>':'')+(M.scheduled(t)?'<span class="scheduled-badge" title="Heure de Paris">◷ '+esc(scheduleLabel(t))+'</span>':'')+'</span>'+
 (focus?'</div>':'</span></button>')+
 '<div class="compact-actions"><span class="earn"><b>+'+fmt(earned)+'</b> pts</span>'+
 (url?'<a class="sf-link" href="'+attr(url)+'" target="_blank" rel="noopener noreferrer" title="Ouvrir Salesforce">↗ SF</a>':'')+
 (!t.done?button(M.scheduled(t)?'RDV':'Planifier','schedule',tid(t)+' title="Planifier ou modifier un rendez-vous"','icon write schedule-button'):'')+
 button(focused(t)?'− Focus':'+ Focus','focus',tid(t)+' data-value="'+!focused(t)+'"','icon write')+finish+'</div></div>'+scheduleForm(t)+quickMeta(t)+
 (open?'<div class="compact-body">'+
 resumeForm(t)+
 (M.waiting(t)?'<div class="note warn">En attente'+(t.waitingPerson?' : '+esc(t.waitingPerson):'')+(t.followUpDate?' · Relance le '+dateLabel(t.followUpDate):'')+'</div>':'')+
 (M.cooling(t)?'<div class="note">Cooling jusqu’au '+dateLabel(t.coolingUntil)+(M.pending(t)?' · actions inachevées : clôture bloquée':'')+'</div>':'')+
 (!focus&&t.due?'<div class="meta">Échéance : '+dateLabel(t.due)+'</div>':'')+
 (items.length?'<ul class="tasks">'+items.map(i=>taskRow(t,i,focus)).join('')+'</ul>':'')+
 (!t.done?'<form class="add-form write" data-form="add" '+tid(t)+'><input id="task-name-'+attr(t.id)+'" name="name" maxlength="200" required placeholder="Nouvelle tâche" value="'+attr(inputDraft.name||'')+'" aria-label="Nouvelle tâche"><input name="points" type="number" min="0" max="100000" step="0.01" value="'+attr(inputDraft.points??privateState.defaultPoints)+'" required aria-label="Points de base"><button class="primary">＋</button></form>':'')+
 '<div class="foot">'+button('Modifier','edit',tid(t))+
 (!t.done&&!M.pending(t)&&!M.cooling(t)?button(M.waiting(t)?'Reprendre':'En attente','waiting',tid(t)+' data-value="'+!M.waiting(t)+'"','write'):'')+
 (M.scheduled(t)?button('Déplanifier','unschedule',tid(t),'write'):'')+
 (!t.done&&!M.cooling(t)?button('Cooling','cooling',tid(t),'write'):'')+
 (M.cooling(t)?button('＋7 j','extend',tid(t),'write')+button('Réouvrir','reopen',tid(t),'write'):'')+
 (t.done?button('Rouvrir','reopen',tid(t),'write'):'')+
 (!focus?button('Supprimer','removeTicket',tid(t),'danger write'):'')+'</div>'+
 (!focus&&M.arr(t.activityHistory).length?'<details><summary>Historique</summary><ul>'+M.arr(t.activityHistory).slice().reverse().map(e=>'<li>'+esc(new Date(e.at).toLocaleString('fr-FR'))+' · '+esc(e.label)+'</li>').join('')+'</ul></details>':'')+'</div>':'')+'</article>';
}
function focusView(){
 const active=M.sortByAge(privateState.focus.map(ticket).filter(Boolean)),scheduled=M.sortBySchedule(all().filter(t=>M.scheduled(t)&&!focused(t))),available=M.sortByAge(all().filter(t=>!t.done&&!focused(t)));
 const choices=available.filter(t=>String(t.name).toLocaleLowerCase('fr').includes(pickerSearch.toLocaleLowerCase('fr')));
 return head('Espace de travail','Concentration','Le Focus est ta sélection manuelle. Les rendez-vous Scheduled sont affichés séparément, par date et heure.',button('＋ Sélectionner des tickets','picker','','primary'))+
 '<div id="focus-reminder" class="note warn hidden" style="margin-bottom:16px"><div class="inline"><span>Voilà deux heures que tu es sur la page Concentration. Pense à faire une pause si tu en as besoin.</span>'+button('Masquer','dismissReminder')+'</div></div>'+
 '<div class="toolbar">'+button('✎ Parking rapide','parkDialog')+button('＋ Nouveau ticket','create')+'</div>'+
 (pick?'<section class="panel focus-picker"><input id="picker-search" type="search" placeholder="Rechercher un ticket" value="'+attr(pickerSearch)+'" aria-label="Rechercher un ticket">'+(choices.length?choices.map(t=>button('<span>'+esc(t.name)+(M.scheduled(t)?' <small class="scheduled-badge">Scheduled · '+esc(scheduleLabel(t))+'</small>':'')+'</span><b>＋</b>','focus',tid(t)+' data-value="true"','choice write')).join(''):'<p class="meta">Aucun ticket correspondant.</p>')+button('Fermer la sélection','picker')+'</section>':'')+
 '<section class="focus-section focus-manual"><div class="focus-section-head"><h2>◎ Focus · '+active.length+'</h2><span>Choisis manuellement</span></div><div class="grid">'+(active.length?active.map(t=>ticketCard(t,true)).join(''):empty('Aucun ticket en Focus','Sélectionne les tickets prioritaires pour les afficher ici.',button('Choisir des tickets','picker','','primary')))+
 privateState.focus.filter(id=>!ticket(id)).map(id=>'<div class="panel meta">Un ticket sélectionné a été supprimé. '+button('Retirer','focus','data-ticket="'+attr(id)+'" data-value="false"','write')+'</div>').join('')+'</div></section>'+
 '<section class="focus-section focus-scheduled"><div class="focus-section-head"><h2>◷ Scheduled · '+scheduled.length+'</h2><span>Rendez-vous planifiés · hors Focus</span></div><div class="grid">'+(scheduled.length?scheduled.map(t=>ticketCard(t,true)).join(''):empty('Aucun ticket Scheduled','Planifie un rendez-vous depuis un ticket pour le retrouver ici.'))+'</div></section>';
}
function ticketsView(){
 const query=search.trim().toLocaleLowerCase('fr');
 const rows=M.sortByAge(all().filter(t=>(filter==='all'||(filter==='open'?['active','ready','waiting','scheduled'].includes(M.state(t)):filter==='active'?['active','ready'].includes(M.state(t)):M.state(t)===filter))&&[t.name,t.category,t.customStatus,t.waitingPerson,t.url,...M.items(t).map(i=>i.name)].join(' ').toLocaleLowerCase('fr').includes(query)),sort);
 return head('Gestion des tickets','Tickets','Tes tickets To Do Quest, synchronisés en direct.','')+inlineCreate()+
 '<div class="toolbar"><input id="ticket-search" type="search" placeholder="Rechercher un ticket, une catégorie, une tâche…" value="'+attr(search)+'"><select id="ticket-filter">'+[['open','À traiter + En attente + Scheduled'],['active','À traiter'],['all','Tous'],['waiting','En attente'],['scheduled','Scheduled'],['cooling','Cooling'],['done','Terminés']].map(([v,n])=>'<option value="'+v+'"'+selected(filter,v)+'>'+n+'</option>').join('')+'</select><select id="ticket-sort" aria-label="Ordre Salesforce"><option value="oldest"'+selected(sort,'oldest')+'>Plus anciens d’abord</option><option value="newest"'+selected(sort,'newest')+'>Plus récents d’abord</option></select><span class="subtle">'+rows.length+' résultat(s)</span></div><div class="ticket-list">'+(rows.length?rows.map(t=>ticketCard(t)).join(''):empty('Aucun ticket','Change les filtres ou crée un ticket.'))+'</div>';
}
function waitingView(){
 const scheduled=M.sortBySchedule(all().filter(M.scheduled)),cooling=all().filter(M.cooling).sort((a,b)=>a.coolingUntil.localeCompare(b.coolingUntil)),waiting=all().filter(M.waiting).sort((a,b)=>(a.followUpDate||'9999').localeCompare(b.followUpDate||'9999'));
 return head('Suivi','Attentes, Scheduled & cooling','Les tickets en attente, planifiés ou en cooling.')+'<h2>Scheduled · '+scheduled.length+'</h2><div class="ticket-list">'+(scheduled.length?scheduled.map(t=>ticketCard(t)).join(''):empty('Aucun rendez-vous','Les tickets planifiés apparaîtront ici.'))+'</div>'+'<h2>En attente · '+waiting.length+'</h2><div class="ticket-list">'+(waiting.length?waiting.map(t=>ticketCard(t)).join(''):empty('Aucun ticket en attente','Les tickets en attente apparaîtront ici.'))+'</div><h2>Cooling · '+cooling.length+'</h2><p class="meta">Clôture après sept jours si toutes les tâches sont terminées, lorsque l’une des applications est ouverte et connectée.</p><div class="ticket-list">'+(cooling.length?cooling.map(t=>ticketCard(t)).join(''):empty('Aucun cooling','Aucun ticket dans ce statut.'))+'</div>';
}
function resumeForm(t){const r=privateState.resume?.[t.id];return '<form class="resume-form write" data-form="resume" '+tid(t)+'><label for="resume-'+attr(t.id)+'">📍 Où j’en suis'+(r?' <small class="meta">('+esc(new Date(r.at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}))+')</small>':'')+'</label><textarea data-keep id="resume-'+attr(t.id)+'" name="text" maxlength="1000" rows="2" placeholder="Ex. attente retour client sur le point 2, relancer avec le modèle « Relance »">'+esc(r?.text||'')+'</textarea><button class="secondary">Enregistrer la note</button></form>';}
let tplEdit=null;
function repliesView(){
 const list=[...privateState.templates].sort((a,b)=>a.title.localeCompare(b.title,'fr')),e=tplEdit&&tplEdit!=='new'?list.find(x=>x.id===tplEdit):null;
 return head('Rédaction','Modèles de réponses','Tes réponses client prêtes à copier, à adapter avant envoi.',button('＋ Nouveau modèle','tplNew','','primary write'))+
 (tplEdit?'<section class="panel"><form class="write tpl-form" data-form="tpl" data-id="'+attr(e?.id||'')+'">'+field('Titre','title',e?.title||'','text','required maxlength="120" data-keep id="tpl-title"')+'<label>Texte<textarea data-keep id="tpl-body" name="body" required maxlength="5000" rows="8">'+esc(e?.body||'')+'</textarea></label><div class="row-actions"><button class="primary">Enregistrer</button>'+button('Annuler','tplCancel')+'</div></form></section>':'')+
 '<section class="panel">'+(list.length?list.map(x=>'<article class="tpl"><header><strong>'+esc(x.title)+'</strong><span>'+button('Copier','tplCopy','data-id="'+attr(x.id)+'"','primary compact-action')+button('Modifier','tplEdit','data-id="'+attr(x.id)+'"','write')+button('×','tplRemove','data-id="'+attr(x.id)+'" aria-label="Supprimer le modèle"','icon write')+'</span></header><pre>'+esc(x.body)+'</pre></article>').join(''):'<p class="meta">Aucun modèle. Crée ta première réponse type (accusé de réception, relance, clôture…).</p>')+'</section>';
}
function parkingView(){return head('Notes rapides','Parking mental','Dépose une idée sans perdre le fil de tes tickets.')+'<section class="panel"><form class="parking-form write" data-form="park"><input name="name" id="park-input" required maxlength="500" placeholder="À faire ou à garder en tête…"><button class="primary">Ajouter</button></form>'+
 (privateState.parking.length?privateState.parking.map(n=>'<div class="parking-row '+(n.done?'done':'')+'"><input class="write" type="checkbox" data-park-check="'+attr(n.id)+'"'+(n.done?' checked':'')+' aria-label="Marquer comme traitée"><span>'+esc(n.name)+'</span>'+button('×','parkRemove','data-id="'+attr(n.id)+'" aria-label="Supprimer la note"','icon write')+'</div>').join(''):'<p class="meta">Le parking est vide.</p>')+'</section>';}
function statistics(){
 let from='';if(period!=='all'){const days=Number(period);const now=new Date();now.setDate(now.getDate()-days+1);from=M.day(now);}const s=M.stats(shared,from,M.day());
 const metric=(label,value)=>'<div class="panel metric"><small>'+label+'</small><strong>'+fmt(value)+'</strong></div>';
 return head('Suivi','Statistiques','Les points affichés sont ceux des tâches de tickets, déjà comptés dans To Do Quest.')+
 '<div class="toolbar"><label class="inline">Période <select id="stats-period">'+[['all','Tout'],['1','Aujourd’hui'],['7','7 jours'],['30','30 jours']].map(([v,n])=>'<option value="'+v+'"'+selected(period,v)+'>'+n+'</option>').join('')+'</select></label></div>'+
 '<div class="count-grid">'+metric('Tâches validées',s.actions)+metric('Tickets terminés',s.closed)+metric('Points gagnés',s.earned)+'</div>'+
 '<section class="panel"><h2>Par type de ticket</h2><div class="table-wrap"><table><thead><tr><th>Type de ticket</th><th>Tâches</th><th>Tickets</th><th>Points gagnés</th></tr></thead><tbody>'+Object.values(s.byType).sort((a,b)=>b.points-a.points).map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+r.actions+'</td><td>'+r.tickets+'</td><td>'+fmt(r.points)+'</td></tr>').join('')+'</tbody></table></div>'+(!Object.keys(s.byType).length?'<p class="meta">Pas encore de données pour cette période.</p>':'')+'<p class="meta">Statistiques des tickets présents dans la base. Les tickets supprimés ne figurent plus ici, mais leurs points validés sont conservés dans le solde de To Do Quest.</p></section>';
}
function settings(){
 const groups=[['workTicketTypes','Types de tickets','Nouveau type'],['workUrgencies','Urgences','Nouvelle urgence'],['workDifficulties','Difficultés','Nouvelle difficulté']];
 const catDraft=settingsDrafts.get(JSON.stringify(['category','','']))||{};
 const categoryRows=categoryList().map(c=>{
  const key=JSON.stringify(['renameCategory','',c]),draft=settingsDrafts.get(key)||{};
  return categoryEdit===c?'<form class="setting-row category-rename write" data-form="renameCategory" data-old-name="'+attr(c)+'"><input name="name" required maxlength="120" value="'+attr(draft.name??c)+'" aria-label="Nouveau nom de la catégorie"><button class="primary">OK</button>'+button('Annuler','cancelCategory','data-old-name="'+attr(c)+'"')+'</form>':
   '<div class="setting-row"><span>'+esc(c)+'</span>'+button('✎','renameCategory','data-old-name="'+attr(c)+'" title="Renommer la catégorie" aria-label="Renommer '+attr(c)+'"','icon write')+button('×','deleteCategory','data-old-name="'+attr(c)+'" title="Supprimer la catégorie" aria-label="Supprimer '+attr(c)+'"','icon danger write')+'</div>';
 }).join('');
 const levelGroup=([key,title,placeholder])=>{
  const draft=settingsDrafts.get(JSON.stringify(['addLevel',key,'']))||{};
  return '<section class="panel"><h2>'+title+'</h2>'+options(key).map(l=>'<div class="setting-row"><span>'+esc(l.name)+'</span><b class="pts">'+(l.pointMode==='multiply'?'×':'＋')+fmt(Number(l.pointValue)||0)+'</b>'+button('Modifier','level','data-key="'+key+'" data-id="'+attr(l.id)+'"','icon')+'</div>').join('')+
  '<form class="inline-config write" data-form="addLevel" data-key="'+key+'"><div class="inline-config-main"><input name="name" required maxlength="100" value="'+attr(draft.name||'')+'" placeholder="'+placeholder+'" aria-label="'+placeholder+'"><button class="primary">Ajouter</button></div><div class="inline-config-options">'+
  field('Couleur','color',draft.color||'#64748b','color')+selectField('Calcul','pointMode','<option value="add"'+selected(draft.pointMode,'add')+'>Addition</option><option value="multiply"'+selected(draft.pointMode,'multiply')+'>Multiplication</option>')+
  field('Valeur','pointValue',draft.pointValue??0,'number','required min="0" max="100000" step="0.01"')+'</div></form></section>';
 };
 return head('Préférences','Configuration','Les barèmes de tickets sont communs avec To Do Quest.')+
 '<div class="grid"><section class="panel"><h2>Points par défaut</h2><form class="inline write" data-form="defaultPoints"><input type="number" name="points" min="0" max="100000" step="0.01" value="'+attr(privateState.defaultPoints)+'" required><button>Enregistrer</button></form><p class="meta">Valeur initiale lors de l’ajout d’une tâche, ajustable à chaque fois.</p></section>'+
 '<section class="panel"><h2>Catégories</h2>'+categoryRows+'<form class="inline-config-main write category-add" data-form="category"><input name="name" required maxlength="120" value="'+attr(catDraft.name||'')+'" placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie"><button class="primary">Ajouter</button></form></section>'+
 groups.map(levelGroup).join('')+'</div><p class="note" style="margin-top:16px">Les tickets utilisent la grille de points de To Do Quest. Modifier un barème peut recalculer la valeur des tâches déjà terminées, comme dans To Do Quest.</p>';
}
function render(){
 if(drag){renderPending=true;return;}
 const focusEl=document.activeElement,focusId=focusEl?.id,caret=focusEl?.selectionStart;
 const parkText=$('#park-input')?.value;
 const settingsFocus=focusEl?.form&&['category','renameCategory','addLevel'].includes(focusEl.form.dataset.form)?{key:settingsKey(focusEl.form),name:focusEl.name}:null;
 const editFocus=focusEl?.form?.dataset?.form==='editItem'?{ticket:focusEl.form.dataset.ticket,item:focusEl.form.dataset.item,name:focusEl.name}:null;
 const createForm=$('#create-form'),extra=$('#create-extra'),createFocus=createForm&&focusEl?.form===createForm?focusEl.name:null;
 if(extra)advancedCreate=extra.open;
 if(!readyData()){
  main.innerHTML='<section class="welcome"><img src="icon.svg" alt=""><h1>Ticket Quest</h1><p>'+esc(problem|| (user?'Chargement de tes tickets…':'Connecte-toi avec le même compte Google que To Do Quest pour retrouver tes tickets et créditer tes points.'))+'</p>'+(!user?button('Connexion Google','login','','primary')+' '+button('Essayer avec des exemples','demo'):'<a href="../tododo/index.html">Ouvrir To Do Quest</a>')+'</section>';return;
 }
 const kept=new Map([...document.querySelectorAll('[data-keep][id]')].map(el=>[el.id,el.value]));
 main.innerHTML=({focus:focusView,tickets:ticketsView,waiting:waitingView,parking:parkingView,replies:repliesView,stats:statistics,settings})[page]();
 for(const [k,v] of kept){const el=document.getElementById(k);if(el)el.value=v;}
 if(parkText!==undefined&&$('#park-input'))$('#park-input').value=parkText;
 if(focusId){const el=document.getElementById(focusId);if(el){el.focus({preventScroll:true});if(typeof caret==='number'&&el.setSelectionRange)try{el.setSelectionRange(caret,caret);}catch{}}}
 if(editFocus){const form=Array.from(document.querySelectorAll('form[data-form="editItem"]')).find(f=>f.dataset.ticket===editFocus.ticket&&f.dataset.item===editFocus.item);const el=form?.elements.namedItem(editFocus.name);if(el){el.focus({preventScroll:true});if(typeof caret==='number'&&el.setSelectionRange)try{el.setSelectionRange(caret,caret);}catch{}}}
 if(settingsFocus){const form=Array.from(document.querySelectorAll('form[data-form]')).find(f=>settingsKey(f)===settingsFocus.key);const el=form?.elements.namedItem(settingsFocus.name);if(el){el.focus({preventScroll:true});if(typeof caret==='number'&&el.setSelectionRange)try{el.setSelectionRange(caret,caret);}catch{}}}
 if(createFocus){const el=$('#create-form')?.elements.namedItem(createFocus);if(el){el.focus({preventScroll:true});if(typeof caret==='number'&&el.setSelectionRange)try{el.setSelectionRange(caret,caret);}catch{}}}
 updateReminder();
}
function updateReminder(){const el=$('#focus-reminder');if(el)el.classList.toggle('hidden',!(page==='focus'&&focusSince&&Date.now()-focusSince>=7200000&&!reminderDismissed));}
function openDialog(title,content,submit,extra=''){
 dialogContent.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+esc(title)+'</h2>'+button('×','closeDialog','aria-label="Fermer"','icon')+'</div><form class="dialog-form" id="editor">'+content+'<p class="dialog-message" id="dialog-message"></p><div class="dialog-actions">'+extra+button('Annuler','closeDialog')+'<button type="submit" class="primary write">Enregistrer</button></div></form>';
 dialog.showModal();
 $('#editor').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,msg=$('#dialog-message');if(busy)return;try{await submit(Object.fromEntries(new FormData(form)));dialog.close();toast('Enregistré');}catch(err){msg.textContent=err.message||'Échec de l’enregistrement';}});
}
const field=(label,key,value='',type='text',extra='',wide=false)=>'<label class="field'+(wide?' wide':'')+'">'+label+'<input type="'+type+'" name="'+key+'" value="'+attr(value)+'" '+extra+'></label>';
const selectField=(label,key,opts,extra='')=>'<label class="field">'+label+'<select name="'+key+'" '+extra+'>'+opts+'</select></label>';
function categoriesField(p){const categories=[...new Set([...categoryList(),p.category].filter(Boolean))];return selectField('Catégorie','category','<option value="">Sans catégorie</option>'+categories.map(c=>'<option value="'+attr(c)+'"'+selected(c,p.category)+'>'+esc(c)+'</option>').join(''));}
function extraFields(p){return categoriesField(p)+selectField('Urgence','urgency',fields(options('workUrgencies'),p.urgency,'Sans urgence'))+selectField('Difficulté','difficulty',fields(options('workDifficulties'),p.difficulty,'Sans difficulté'))+
 field('Lien Salesforce','url',p.url,'url','placeholder="https://…" maxlength="2000"')+field('Début facultatif','startDate',p.startDate,'date')+field('Échéance','due',p.due,'date')+field('Statut personnalisé / blocage','customStatus',p.customStatus,'text','maxlength="100"')+field('Personne / service attendu','waitingPerson',p.waitingPerson,'text','maxlength="120"')+field('Relance','followUpDate',p.followUpDate,'date');}
function createFields(p){return field('Sujet / référence','name',p.name,'text','required maxlength="200" placeholder="Client / sujet ou référence"')+field('Ancienneté Salesforce (h) *','ageHours',p.ageHours,'number','required min="0" max="100000" step="1" placeholder="Ex. 309"')+selectField('Type *','typeId',fields(options('workTicketTypes'),p.typeId,'Choisir un type'),'required')+field('Première tâche (facultative)','firstTask',p.firstTask,'text','maxlength="200"')+field('Points de base','firstPoints',p.firstPoints??privateState.defaultPoints,'number','min="0" max="100000" step="0.01"');}
function inlineCreate(){const p=createDraft;return '<section class="panel quick-create"><h2>＋ Créer un ticket</h2><form data-form="create" id="create-form" class="write"><div class="create-fields">'+createFields(p)+'<button type="submit" class="primary">Créer le ticket</button></div><details id="create-extra"'+(advancedCreate?' open':'')+'><summary>Champs supplémentaires</summary><div class="create-extra-fields">'+extraFields(p)+'</div></details><p class="meta">Le type et l’ancienneté sont obligatoires. Saisis 0 h pour un ticket qui vient d’ouvrir.'+(!options('workTicketTypes').length?' <a href="#settings">Créer un type dans Configuration</a>.':'')+'</p></form></section>';}
function editTicket(t){
 const p=t||{};const age=t?M.ageHours(t):null;
 openDialog(t?'Modifier le ticket':'Nouveau ticket','<div class="form-grid">'+(t?field('Intitulé (référence ou titre court)','name',p.name,'text','required maxlength="200"',true)+field('Ancienneté Salesforce (h)','ageHours',age??'','number','min="0" max="100000" step="1"')+selectField('Type','typeId',fields(options('workTicketTypes'),p.typeId,'Sans type')):createFields(p))+extraFields(p)+'</div><p class="meta">Évite de saisir des informations confidentielles : conserve les détails clients dans Salesforce.</p>',
 async data=>{await mutate(t?{kind:'edit',ticket:t.id,data,base:M.clone(t),baseAge:age??''}:{kind:'create',data:{...data,id:M.id()}});});
}
function finishWithoutTasks(t){
 const base=privateState.defaultPoints,estimate=M.itemValue(shared,t,{points:base});
 openDialog('Terminer sans tâche',field('Points de base à attribuer','points',base,'number','required min="0" max="100000" step="0.01"')+'<p class="note" id="finish-estimate">+'+fmt(estimate)+' pts gagnés après application des barèmes.</p><p class="meta">Une action de clôture déjà validée sera créée automatiquement pour créditer le solde To Do Quest. Aucun détail à saisir.</p>',data=>mutate({kind:'finish',ticket:t.id,points:data.points}));
 $('#editor').addEventListener('input',e=>{if(e.target.name==='points'){const n=Number(e.target.value);$('#finish-estimate').textContent=e.target.value!==''&&Number.isFinite(n)&&n>=0?'+'+fmt(M.itemValue(shared,t,{points:n}))+' pts gagnés après application des barèmes.':'Saisis un montant valide.';}});
}
function editLevel(key,level){const l=level||{};openDialog(level?'Modifier le barème':'Ajouter un barème',field('Nom','name',l.name,'text','required maxlength="100"')+field('Couleur','color',l.color||'#64748b','color')+selectField('Calcul','pointMode','<option value="add"'+selected(l.pointMode,'add')+'>Addition</option><option value="multiply"'+selected(l.pointMode,'multiply')+'>Multiplication</option>')+field('Valeur','pointValue',l.pointValue??0,'number','required min="0" max="100000" step="0.01"'),data=>mutate({kind:'saveLevel',key,data:{...data,id:l.id||M.id()},base:level?M.clone(level):null}));}
function startDemo(){
 detach();demo=true;user=null;problem='';const d=M.day();
 shared={workTickets:[{id:'demo1',name:'#000001 — Synchronisation de fichiers',category:'Poste de travail',items:[{id:'a',name:'Vérifier la synchronisation',points:5,done:true,doneAt:d},{id:'b',name:'Contrôler la configuration',points:10,done:false},{id:'c',name:'Valider le fonctionnement',points:5,done:false,dependsOn:'b'}],done:false,waiting:false},{id:'demo2',name:'#000002 — Connexion VPN',category:'Réseau',items:[{id:'d',name:'Tester la connexion',points:10,done:false},{id:'e',name:'Contrôler le journal',points:5,done:false}],done:false,waiting:false}],workCategories:[{name:'Poste de travail'},{name:'Réseau'}],workTicketTypes:[{id:'demo-type',name:'Incident',pointMode:'add',pointValue:0,color:'#64748b'}]};shared.workTickets.forEach(t=>t.typeId='demo-type');shared.workTickets.push({id:'demo3',name:'#000003 — Mise à jour planifiée',category:'Poste de travail',typeId:'demo-type',customStatus:'Scheduled',items:[],done:false,waiting:true});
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
 case 'expand':if(t){if(expanded.has(t.id))expanded.delete(t.id);else expanded.add(t.id);render();}break;
 case 'edit':if(t)editTicket(t);break;
 case 'editItem':if(item){const key=itemKey(t,item);if(itemEditors.has(key))itemEditors.delete(key);else itemEditors.set(key,{base:M.clone(item),data:{name:item.name,points:item.points,dependsOn:item.dependsOn||''}});render();}break;
 case 'resetMeta':if(t){metaDrafts.delete(t.id);render();}break;
 case 'cancelItem':if(item){itemEditors.delete(itemKey(t,item));render();}break;
 case 'focus':await act({kind:'focus',ticket:b.dataset.ticket,value:b.dataset.value==='true'},true,b.dataset.value==='true'?'Ajouté au focus':'Retiré du focus');break;
 case 'schedule':if(t&&!t.done){if(scheduleDrafts.has(t.id))scheduleDrafts.delete(t.id);else {const at=M.validSchedule(t.scheduledAt)?t.scheduledAt:'';scheduleDrafts.set(t.id,{date:at?at.slice(0,10):M.day(),time:at?at.slice(11,16):'',base:{scheduledAt:t.scheduledAt||'',state:M.state(t)}});}render();}break;
 case 'cancelSchedule':if(t){scheduleDrafts.delete(t.id);render();}break;
 case 'unschedule':if(t&&confirm('Retirer le rendez-vous Scheduled de ce ticket ?')){if(await act({kind:'unschedule',ticket:t.id,base:{scheduledAt:t.scheduledAt||'',state:M.state(t)}})){scheduleDrafts.delete(t.id);reconcileScheduleMeta(t);render();}}break;
 case 'waiting':await act({kind:'waiting',ticket:t.id,value:b.dataset.value==='true'});break;
 case 'cooling':case 'extend':case 'reopen':if(t)await act({kind:a,ticket:t.id});break;
 case 'finish':if(t){if(!M.items(t).length)finishWithoutTasks(t);else await act({kind:a,ticket:t.id});}break;
 case 'removeTicket':if(t&&confirm('Supprimer ce ticket dans les deux applications ? Les points déjà gagnés restent conservés.'))await act({kind:a,ticket:t.id});break;
 case 'removeItem':if(item&&confirm('Supprimer cette tâche dans les deux applications ? Les points déjà gagnés restent conservés.')){if(await act({kind:a,ticket:t.id,item:item.id})){itemEditors.delete(itemKey(t,item));render();}}break;
 case 'parkDialog':openDialog('Parking rapide',field('Note','name','','text','required maxlength="500"'),data=>mutate({kind:'park',id:M.id(),name:data.name},true));break;
 case 'parkRemove':await act({kind:a,id:b.dataset.id},true);break;
 case 'tplNew':tplEdit='new';render();break;
 case 'tplEdit':tplEdit=b.dataset.id;render();break;
 case 'tplCancel':tplEdit=null;render();break;
 case 'tplRemove':if(confirm('Supprimer ce modèle ?'))await act({kind:a,id:b.dataset.id},true,'Modèle supprimé');break;
 case 'tplCopy':{const x=privateState.templates.find(y=>y.id===b.dataset.id);if(x)navigator.clipboard?.writeText(x.body).then(()=>toast('Copié, colle-le dans Salesforce'),()=>toast('Copie impossible : sélectionne le texte.'));break;}
 case 'renameCategory':categoryEdit=b.dataset.oldName;render();break;
 case 'cancelCategory':settingsDrafts.delete(JSON.stringify(['renameCategory','',b.dataset.oldName]));categoryEdit=null;render();break;
 case 'deleteCategory':{const oldName=b.dataset.oldName;if(confirm('Supprimer la catégorie « '+oldName+' » ? Elle sera retirée des tickets et tâches professionnelles associés, sans les supprimer.')){if(await act({kind:'deleteCategory',oldName})){if(categoryEdit===oldName)categoryEdit=null;settingsDrafts.delete(JSON.stringify(['renameCategory','',oldName]));if(createDraft.category===oldName)createDraft.category='';render();}}break;}
 case 'level':editLevel(b.dataset.key,options(b.dataset.key).find(x=>x.id===b.dataset.id));break;
 }
});
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.matches('[data-form]'))return;e.preventDefault();const data=Object.fromEntries(new FormData(f)),type=f.dataset.form;
 if(type==='add'){const id=f.dataset.ticket;if(await act({kind:'add',ticket:id,id:M.id(),name:data.name,points:data.points})){drafts.delete(id);render();}}
 else if(type==='schedule'){const t=ticket(f.dataset.ticket),draft=t&&scheduleDrafts.get(t.id);if(!draft)return;if(await act({kind:'schedule',ticket:t.id,at:data.date+'T'+data.time,base:draft.base})){scheduleDrafts.delete(t.id);reconcileScheduleMeta(t);render();}}
 else if(type==='ticketMeta'){const t=ticket(f.dataset.ticket);if(!t)return;const draft=metaDrafts.get(t.id);if(await act({kind:'ticketMeta',ticket:t.id,data,base:draft?.base||M.clone(t)})){metaDrafts.delete(t.id);render();}}
 else if(type==='editItem'){const t=ticket(f.dataset.ticket),i=t&&M.items(t).find(x=>x.id===f.dataset.item);if(!i)return;const key=itemKey(t,i),editor=itemEditors.get(key);if(!editor)return;if(await act({kind:'editItem',ticket:t.id,item:i.id,data,base:editor.base})){itemEditors.delete(key);render();}}
 else if(type==='create'){if(await act({kind:'create',data:{...data,id:M.id()}})){createDraft={};advancedCreate=false;const extra=$('#create-extra');if(extra)extra.open=false;filter='open';search='';render();$('#create-form')?.elements.namedItem('name')?.focus();}}
 else if(type==='resume')await act({kind:'resume',ticket:f.dataset.ticket,text:data.text},true,data.text.trim()?'Note de reprise enregistrée':'Note de reprise effacée');
 else if(type==='tpl'){if(await act({kind:'tplSave',id:f.dataset.id||M.id(),title:data.title,body:data.body},true,'Modèle enregistré')){tplEdit=null;render();}}
 else if(type==='park'){if(await act({kind:'park',id:M.id(),name:data.name},true)){if($('#park-input'))$('#park-input').value='';}}
 else if(type==='defaultPoints')await act({kind:'defaultPoints',value:data.points},true);
 else if(type==='category'){if(await act({kind:'addCategory',name:data.name})){settingsDrafts.delete(settingsKey(f));render();}}
 else if(type==='renameCategory'){const oldName=f.dataset.oldName;if(await act({kind:'renameCategory',oldName,name:data.name})){settingsDrafts.delete(settingsKey(f));categoryEdit=null;if(createDraft.category===oldName)createDraft.category=data.name.trim().slice(0,120);render();}}
 else if(type==='addLevel'){if(await act({kind:'saveLevel',key:f.dataset.key,createOnly:true,data:{...data,id:M.id()}})){settingsDrafts.delete(settingsKey(f));render();}}
});
document.addEventListener('input',e=>{
 const el=e.target;if(el.id==='ticket-search'){search=el.value;render();return;}if(el.id==='picker-search'){pickerSearch=el.value;render();return;}
 const schedule=el.closest('form[data-form="schedule"]');if(schedule){const draft=scheduleDrafts.get(schedule.dataset.ticket);if(draft)Object.assign(draft,Object.fromEntries(new FormData(schedule)));}
 const config=el.closest('form[data-form="category"],form[data-form="renameCategory"],form[data-form="addLevel"]');if(config){const data=Object.fromEntries(new FormData(config));if(el.name==='pointMode'&&data.pointValue===(data.pointMode==='multiply'?'0':'1')){const v=config.elements.namedItem('pointValue');v.value=data.pointMode==='multiply'?'1':'0';data.pointValue=v.value;}settingsDrafts.set(settingsKey(config),data);}
 const create=el.closest('#create-form');if(create)createDraft=Object.fromEntries(new FormData(create));
 const meta=el.closest('form[data-form="ticketMeta"]');if(meta){const t=ticket(meta.dataset.ticket);if(t){const old=metaDrafts.get(t.id);metaDrafts.set(t.id,{base:old?.base||M.clone(t),data:Object.fromEntries(new FormData(meta))});meta.querySelector('.meta-reset')?.classList.remove('hidden');}}
 const edit=el.closest('form[data-form="editItem"]');if(edit){const t=ticket(edit.dataset.ticket),i=t&&M.items(t).find(x=>x.id===edit.dataset.item);if(i){const editor=itemEditors.get(itemKey(t,i));if(editor)editor.data=Object.fromEntries(new FormData(edit));}}
 const f=el.closest('form[data-form="add"]');if(f)drafts.set(f.dataset.ticket,Object.fromEntries(new FormData(f)));
});
document.addEventListener('change',async e=>{
 const el=e.target;if(el.id==='ticket-sort'){sort=el.value;render();return;}if(el.id==='ticket-filter'){filter=el.value;render();return;}if(el.id==='stats-period'){period=el.value;render();return;}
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
setInterval(()=>{updateReminder();for(const el of document.querySelectorAll('[data-age-ticket]')){const t=ticket(el.dataset.ageTicket);if(t){const age=M.ageHours(t);el.textContent=age===null?'':fmt(age)+' h';}}if(readyData()&&!busy&&(demo||navigator.onLine)&&all().some(t=>M.cooling(t)&&Date.parse(t.coolingUntil)<=Date.now()&&!M.pending(t)))act({kind:'auto'},false,'');},15000);
nav();
try{
 if(!window.firebase||!window.FIREBASE_CONFIG)throw Error('Firebase indisponible');
 firebase.initializeApp(window.FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore();
 $('#auth').disabled=false;
 auth.onAuthStateChanged(u=>{if(u){demo=false;$('#auth').textContent='Déconnexion';subscribe(u);}else if(!demo){detach();user=null;$('#auth').textContent='Connexion Google';syncLabel('Non connecté');render();}},()=>showError('Authentification indisponible.'));
}catch(e){syncLabel('Firebase indisponible');render();}
})();
