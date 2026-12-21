/* Vacances Quest V1 — version simple de To Do Quest pour les congés.
   Lit et écrit le même document Firestore users/{uid} : points, habitudes, récompenses et agenda restent communs. */
(function(){
'use strict';
const M=window.VacancesModel,$=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>(Math.round((Number(v)||0)*100)/100).toLocaleString('fr-FR',{maximumFractionDigits:2});
const CAT_KEY='vacances-quest-categories-v1';
let auth=null,db=null,ref=null,ownRef=null,unsub=null,unsubOwn=null,own=M.ownState({}),ownError='',editRp='',data=null,demo=false,busy=false,tab=(location.hash||'#today').slice(1),todoFilter='',toastTimer=0;
let localCategories=(()=>{try{const c=JSON.parse(localStorage.getItem(CAT_KEY));return Array.isArray(c)&&c.length?c:M.DEFAULT_CATEGORIES;}catch{return M.DEFAULT_CATEGORIES;}})();

const cats=()=>own.categories.length?own.categories:localCategories;
function toast(m){const el=$('#toast');el.textContent=m;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3000);}
function sync(m){$('#sync').textContent=m;}
async function act(op,message,isOwn=false){
 if(!data||busy)return;
 if(!demo&&!navigator.onLine){toast('Hors connexion : rien n’a été envoyé.');return;}
 busy=true;document.body.classList.add('busy');
 try{
  if(isOwn&&ownError)throw Error(ownError);
  if(demo){if(isOwn)own={...own,...M.applyOwn(own,op)};else data={...data,...M.apply(data,op)};}
  else if(isOwn)await db.runTransaction(async tx=>{const snap=await tx.get(ownRef);tx.set(ownRef,{...M.applyOwn(M.ownState(snap.exists?snap.data():{}),op),updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});});
  else await db.runTransaction(async tx=>{
   const snap=await tx.get(ref);if(!snap.exists)throw Error('Document To Do Quest introuvable.');
   const patch=M.apply(snap.data(),op);
   tx.update(ref,{...patch,_by:'vacances-v1',_savedAt:firebase.firestore.FieldValue.serverTimestamp()});
  });
  if(message)toast(message);
 }catch(e){toast(e.message||'Erreur de synchronisation.');}
 finally{busy=false;document.body.classList.remove('busy');render();}
}

/* ---------- Vues ---------- */
function pointsBar(){
 if(!data)return '';
 const bal=M.balance(data),fav=(data.rewards||[]).find(r=>r.favorite);
 let favHtml='<a href="#rewards" class="fav-empty">☆ Choisis une récompense favorite</a>';
 if(fav){const have=Math.min(Number(fav.cost)||0,bal+(Number(fav.saved)||0)),pct=fav.cost?Math.min(100,Math.round(have/fav.cost*100)):100;
  favHtml='<a href="#rewards" class="fav"><span>⭐ '+esc(fav.name)+'</span><span class="bar"><i style="width:'+pct+'%"></i></span><small>'+fmt(have)+' / '+fmt(fav.cost)+' pts</small></a>';}
 return '<div class="balance"><b>'+fmt(bal)+'</b> pts</div>'+favHtml;
}
function card(title,body,extra=''){return '<section class="card"><h2>'+title+extra+'</h2>'+body+'</section>';}
function taskRow(t){
 return '<li class="row'+(t.status==='done'?' done':'')+'"><button class="check" data-act="toggleTask" data-id="'+esc(t.id)+'" aria-label="'+(t.status==='done'?'Rouvrir':'Terminer')+' '+esc(t.title)+'">'+(t.status==='done'?'✔':'')+'</button><span class="grow">'+esc(t.title)+(t.category?' <em class="tag">'+esc(t.category)+'</em>':'')+'</span><small>+'+fmt(M.taskValue(data,t))+'</small>'+(t.status!=='done'?'<button class="ghost small" data-act="deleteTask" data-id="'+esc(t.id)+'" aria-label="Supprimer">×</button>':'')+'</li>';
}
function habitsBlock(day){
 const list=(data.habits||[]).filter(h=>M.habitDueOn(h,day));
 if(!list.length)return '<p class="muted">Aucune habitude prévue aujourd’hui.</p>';
 return '<ul class="list">'+list.map(h=>{const done=M.habitDoneOn(h,day);return '<li class="row'+(done?' done':'')+'"><button class="check" data-act="habit" data-id="'+esc(h.id)+'" aria-label="'+esc(h.title)+'">'+(done?'✔':'')+'</button><span class="grow">'+esc(h.title)+'</span></li>';}).join('')+'</ul>';
}
function actionsBlock(day){
 const list=M.activeActions(data);if(!list.length)return '<p class="muted">Aucune action dans To Do Quest.</p>';
 return '<div class="actions">'+list.map(a=>{const n=M.actionEvents(data,a,day).length,next=M.actionNextPoints(data,a,day);
  return '<div class="action '+(a.kind==='bad'?'bad':'good')+'"><button data-act="action" data-id="'+esc(a.id)+'">'+(a.kind==='bad'?'−':'+')+fmt(next)+' · '+esc(a.name)+'</button><small>'+n+' aujourd’hui'+(n?' · <button class="link" data-act="undoAction" data-id="'+esc(a.id)+'">annuler</button>':'')+'</small></div>';}).join('')+'</div>';
}
function upcoming(days){
 const from=M.today(),to=M.dateAdd(from,days),cats=data.appointmentCategories||[];
 const items=(data.appointments||[]).filter(a=>a.start>=from&&a.start<=to).sort((a,b)=>a.start.localeCompare(b.start));
 if(!items.length)return '<p class="muted">Rien de prévu.</p>';
 return '<ul class="list">'+items.map(a=>{const c=cats.find(x=>x.id===a.categoryId);const d=new Date(a.start+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'});
  return '<li class="row'+(a.status==='done'?' done':'')+'"><button class="check" data-act="toggleAppointment" data-id="'+esc(a.id)+'" aria-label="Fait">'+(a.status==='done'?'✔':'')+'</button><span class="date">'+esc(d)+'</span><span class="grow">'+esc(a.title)+(a.details?' <small class="muted">'+esc(a.details)+'</small>':'')+'</span>'+(c?'<i class="dot" style="background:'+esc(c.color||'#999')+'" title="'+esc(c.name)+'"></i>':'')+'</li>';}).join('')+'</ul>';
}
function todayView(){
 const day=M.today(),open=M.vacationTasks(data,cats()).filter(t=>t.status!=='done'&&(!t.due||t.due<=day));
 return card('☀️ Aujourd’hui',open.length?'<ul class="list">'+open.slice(0,5).map(taskRow).join('')+'</ul>'+(open.length>5?'<p class="muted">+'+(open.length-5)+' autres dans To-do. Une chose à la fois 🙂</p>':''):'<p class="muted">Rien d’obligatoire. Profite !</p>')
  +card('🔁 Habitudes & routines',habitsBlock(day))
  +card('✨ Bonnes actions',actionsBlock(day))
  +card('📅 Aujourd’hui et demain',upcoming(1))
  +gratitudeBlock(day)+booksBlock()+notesBlock();
}

function gratitudeBlock(day){
 const g=(data.gratitude||[]).find(x=>x.date===day);
 return card('🙏 Gratitude du jour',g?'<p>✔ '+esc(g.text)+' <small class="muted">+'+fmt(g.points)+' pt</small></p>':'<form data-form="gratitude" class="form line"><input name="text" required maxlength="500" class="grow" placeholder="Un truc cool aujourd’hui…"><input name="moment" maxlength="40" placeholder="Quand ?" style="width:90px"><button class="primary">+ pts</button></form>');
}
function notesBlock(){
 const list=[...(data.randomNotes||[])].reverse().slice(0,6),types=data.randomNoteTypes||[];
 return card('💭 Notes au pif','<form data-form="note" class="form line"><input name="content" required maxlength="2000" class="grow" placeholder="Une idée à poser là…">'+(types.length?'<select name="type"><option value="">Sans type</option>'+types.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select>':'')+'<button class="primary">Noter</button></form>'
  +(list.length?'<ul class="list">'+list.map(n=>'<li class="row"><span class="grow">'+esc(n.content||n.title)+(n.type?' <em class="tag">'+esc(n.type)+'</em>':'')+'</span><button class="ghost small" data-act="deleteNote" data-id="'+esc(n.id)+'" aria-label="Supprimer">×</button></li>').join('')+'</ul>':''));
}
function ownWarning(){return ownError?'<p class="warn">'+esc(ownError)+'</p>':'';}
function booksBlock(){
 const reading=own.books.filter(b=>!b.done),done=own.books.filter(b=>b.done);
 return card('📚 Mes livres',ownWarning()+(reading.length?'<ul class="list">'+reading.map(b=>'<li class="row"><button class="check" data-own="1" data-act="bookDone" data-id="'+esc(b.id)+'" aria-label="Fini">'+'</button><span class="grow">'+esc(b.title)+(b.author?' <small class="muted">'+esc(b.author)+'</small>':'')+'</span><input class="page" data-change="bookPage" data-id="'+esc(b.id)+'" value="'+esc(b.page)+'" placeholder="page" aria-label="Page en cours"></li>').join('')+'</ul>':'<p class="muted">Aucun livre en cours.</p>')
  +'<details><summary class="muted">Ajouter un livre'+(done.length?' · '+done.length+' fini(s)':'')+'</summary><form data-form="bookAdd" class="form line"><input name="title" required maxlength="200" placeholder="Titre" class="grow"><input name="author" maxlength="120" placeholder="Auteur"><button class="ghost">Ajouter</button></form>'
  +(done.length?'<ul class="list">'+done.map(b=>'<li class="row done"><button class="check" data-own="1" data-act="bookDone" data-id="'+esc(b.id)+'" aria-label="Rouvrir">✔</button><span class="grow">'+esc(b.title)+'</span><button class="ghost small" data-own="1" data-act="bookDelete" data-id="'+esc(b.id)+'" aria-label="Supprimer">×</button></li>').join('')+'</ul>':'')+'</details>');
}
function rpForm(r){
 r=r||{};const v=k=>esc(r[k]||'');
 return '<form data-form="rpSave" data-id="'+v('id')+'" class="form"><input name="subject" required maxlength="200" placeholder="Nom du sujet" value="'+v('subject')+'"><input name="url" type="url" maxlength="500" placeholder="Lien du sujet (https://…)" value="'+v('url')+'"><div class="line"><input name="partners" maxlength="200" placeholder="Avec qui" value="'+v('partners')+'"><input name="character" maxlength="120" placeholder="Mon perso" value="'+v('character')+'"><input name="forum" maxlength="120" placeholder="Forum" value="'+v('forum')+'" list="forums"></div><div class="line"><label>Dernière réponse <input name="lastReply" type="date" value="'+v('lastReply')+'"></label><label><input name="event" type="checkbox"'+(r.event?' checked':'')+'> Event</label><label>Limite <input name="deadline" type="date" value="'+v('deadline')+'"></label></div><input name="notes" maxlength="500" placeholder="Notes (facultatif)" value="'+v('notes')+'"><div class="line"><button class="primary">'+(r.id?'Enregistrer':'Ajouter le sujet')+'</button>'+(r.id?'<button type="button" class="ghost" data-edit-rp="">Annuler</button>':'')+'</div></form>';
}
function rpView(){
 const day=M.today(),list=M.rpSorted(own.rp,day),archived=own.rp.filter(r=>r.archived),forums=[...new Set(own.rp.map(r=>r.forum).filter(Boolean))];
 const row=r=>{
  if(editRp===r.id)return '<li class="rp">'+rpForm(r)+'</li>';
  const since=r.lastReply?M.dayDiff(r.lastReply,day):null,left=r.event&&r.deadline?M.dayDiff(day,r.deadline):null;
  const badge=left!==null?'<span class="badge '+(left<0?'late':left<=3?'soon':'')+'">'+(left<0?'Limite dépassée':left===0?'Limite aujourd’hui':'Limite J-'+left)+'</span>':'';
  return '<li class="rp'+(r.event?' event':'')+'"><div class="line"><b class="grow">'+(r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.subject)+' ↗</a>':esc(r.subject))+'</b>'+badge+'</div>'
   +'<small class="muted">'+[r.character&&'🎭 '+esc(r.character),r.partners&&'👥 '+esc(r.partners),r.forum&&'🏛️ '+esc(r.forum)].filter(Boolean).join(' · ')+'</small>'
   +'<div class="line"><small class="grow">'+(since===null?'Pas encore de réponse':since===0?'Répondu aujourd’hui':'Dernière rép. il y a '+since+' j')+'</small><button class="primary small" data-own="1" data-act="rpReplied" data-id="'+esc(r.id)+'">J’ai répondu</button><button class="ghost small" data-edit-rp="'+esc(r.id)+'">Modifier</button><button class="ghost small" data-own="1" data-act="rpArchive" data-id="'+esc(r.id)+'" title="Archiver">🗄</button></div>'+(r.notes?'<small>'+esc(r.notes)+'</small>':'')+'</li>';};
 return ownWarning()+'<datalist id="forums">'+forums.map(f=>'<option value="'+esc(f)+'">').join('')+'</datalist>'
  +card('🎲 Mes RP ('+list.length+')',list.length?'<ul class="list">'+list.map(row).join('')+'</ul><p class="muted">Events avec limite en premier, puis les sujets qui attendent ta réponse depuis le plus longtemps.</p>':'<p class="muted">Aucun sujet suivi.</p>')
  +(editRp==='new'?card('➕ Nouveau sujet',rpForm()):'<p><button class="primary" data-edit-rp="new">➕ Ajouter un sujet</button></p>')
  +(archived.length?'<details class="card"><summary>Archivés ('+archived.length+')</summary><ul class="list">'+archived.map(r=>'<li class="row"><span class="grow">'+esc(r.subject)+'</span><button class="ghost small" data-own="1" data-act="rpArchive" data-id="'+esc(r.id)+'">Ressortir</button></li>').join('')+'</ul></details>':'');
}
function packView(){
 const l=own.packing,out=l.filter(x=>x.out).length,back=l.filter(x=>x.back).length;
 return ownWarning()+card('🧳 Ma valise','<form data-form="packAdd" class="form line"><input name="name" required maxlength="120" class="grow" placeholder="Ex. chargeur, livre, dés…"><button class="primary">Ajouter</button></form>'
  +(l.length?'<table class="pack"><thead><tr><th>Objet</th><th>Aller<br><small>'+out+'/'+l.length+'</small></th><th>Retour<br><small>'+back+'/'+l.length+'</small></th><th></th></tr></thead><tbody>'+l.map(x=>'<tr><td><input data-change="packRename" data-id="'+esc(x.id)+'" value="'+esc(x.name)+'" aria-label="Nom"></td><td><button class="check'+(x.out?' on':'')+'" data-own="1" data-act="packToggle" data-side="out" data-id="'+esc(x.id)+'" aria-label="Aller">'+(x.out?'✔':'')+'</button></td><td><button class="check'+(x.back?' on':'')+'" data-own="1" data-act="packToggle" data-side="back" data-id="'+esc(x.id)+'" aria-label="Retour">'+(x.back?'✔':'')+'</button></td><td><button class="ghost small" data-own="1" data-act="packDelete" data-id="'+esc(x.id)+'" aria-label="Supprimer">×</button></td></tr>').join('')+'</tbody></table><p><button class="ghost small" data-own="1" data-act="packReset">Tout décocher (nouveau voyage)</button></p>':'<p class="muted">Liste vide. Elle reste d’un voyage à l’autre.</p>'));
}
function todoView(){
 const all=M.vacationTasks(data,cats()),list=all.filter(t=>!todoFilter||t.category===todoFilter);
 const open=list.filter(t=>t.status!=='done'),done=list.filter(t=>t.status==='done').sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||'')).slice(0,10);
 return card('➕ Nouvelle to-do','<form data-form="addTask" class="form"><input name="title" required maxlength="200" placeholder="Ex. finir le chapitre 3"><div class="line"><select name="category">'+cats().map(c=>'<option>'+esc(c)+'</option>').join('')+'</select><select name="points" aria-label="Points"><option value="5">5 pts · petit</option><option value="10" selected>10 pts · moyen</option><option value="20">20 pts · gros</option></select><input name="due" type="date" aria-label="Pour le"></div><button class="primary">Ajouter</button></form>')
  +'<div class="chips"><button class="chip'+(!todoFilter?' on':'')+'" data-filter="">Tout</button>'+cats().map(c=>'<button class="chip'+(todoFilter===c?' on':'')+'" data-filter="'+esc(c)+'">'+esc(c)+'</button>').join('')+'</div>'
  +card('À faire ('+open.length+')',open.length?'<ul class="list">'+open.map(taskRow).join('')+'</ul>':'<p class="muted">Liste vide.</p>')
  +(done.length?card('Fait récemment','<ul class="list">'+done.map(taskRow).join('')+'</ul>'):'')
  +'<details class="card"><summary>Catégories des vacances</summary><form data-form="categories" class="form"><input name="list" value="'+esc(cats().join(', '))+'" aria-label="Catégories séparées par des virgules"><button class="ghost">Enregistrer</button></form><p class="muted">Séparées par des virgules. Les tâches To Do Quest de ces catégories (simples, non récurrentes) apparaissent aussi ici.</p></details>';
}
function sportView(){
 const pts=data.sportPoints||{},day=M.today(),todayS=(data.sportSessions||[]).filter(s=>s.date===day);
 return M.SPORTS.map(s=>card((s.kind==='game'?'💃 ':s.kind==='walk'?'🚶 ':'🏋️ ')+esc(s.name),'<form data-form="sport" data-sport="'+s.kind+'" class="form line"><input name="name" value="'+esc(s.name)+'" maxlength="120" aria-label="Nom"><input name="minutes" type="number" min="1" max="600" value="'+s.minutes+'" aria-label="Minutes"><span class="muted">min</span>'+(s.kind==='walk'?'<input name="steps" type="number" min="0" placeholder="pas (facultatif)">':'')+'<button class="primary">C’est fait · +'+fmt(pts[s.kind])+'</button></form>')).join('')
  +card('Aujourd’hui',todayS.length?'<ul class="list">'+todayS.map(s=>'<li class="row"><span class="grow">'+esc(s.name)+' · '+fmt(s.minutes)+' min</span><small>+'+fmt(s.points)+'</small></li>').join('')+'</ul>':'<p class="muted">Pas encore bougé aujourd’hui. Une chanson suffit 🎶</p>');
}
function agendaView(){
 const cats=data.appointmentCategories||[];
 return card('➕ Nouveau rendez-vous','<form data-form="addAppointment" class="form"><input name="title" required maxlength="200" placeholder="Ex. session RPG chez Léo"><div class="line"><input name="date" type="date" required value="'+M.today()+'"><input name="details" maxlength="300" placeholder="Heure, lieu…"><select name="categoryId"><option value="">Sans catégorie</option>'+cats.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></div><button class="primary">Ajouter</button></form>')
  +card('📅 Les 14 prochains jours',upcoming(14));
}
function rewardsView(){
 const bal=M.balance(data),list=M.rewardsSorted(data);
 if(!list.length)return card('🎁 Récompenses','<p class="muted">Aucune récompense : ajoute-les dans To Do Quest.</p>');
 return card('🎁 Récompenses','<p class="muted">Solde disponible : '+fmt(bal)+' pts. ⭐ = favorite, affichée en haut de l’écran.</p><ul class="list rewards">'+list.map(r=>{
  const rem=M.rewardRemaining(r),pct=r.cost?Math.min(100,Math.round((Number(r.saved)||0)/r.cost*100)):100,ok=M.canClaim(data,r);
  return '<li class="reward'+(r.favorite?' is-fav':'')+'"><div class="line"><button class="star" data-act="favorite" data-id="'+esc(r.id)+'" aria-label="Favorite">'+(r.favorite?'⭐':'☆')+'</button><b class="grow">'+esc(r.name)+'</b><small>'+fmt(r.cost)+' pts</small></div><span class="bar"><i style="width:'+pct+'%"></i></span><div class="line"><small class="grow">'+fmt(r.saved||0)+' épargnés · reste '+fmt(rem)+'</small>'
   +(rem>0&&bal>0?'<form data-form="deposit" data-id="'+esc(r.id)+'" class="mini"><input name="amount" type="number" min="0.01" step="0.01" max="'+Math.min(bal,rem)+'" value="'+Math.min(5,bal,rem)+'" aria-label="Points à épargner"><button class="ghost small">Épargner</button></form>':'')
   +(ok?'<button class="primary small" data-act="claim" data-id="'+esc(r.id)+'">Obtenir</button>':'')+'</div></li>';}).join('')+'</ul>');
}
function render(){
 document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.dataset.tab===tab));
 $('#points').innerHTML=pointsBar();
 if(!data){$('#main').innerHTML='<section class="card"><h2>Bienvenue 🌴</h2><p>Connecte-toi avec le même compte Google que To Do Quest. Tes points, habitudes, récompenses et ton agenda sont partagés.</p><p><button class="ghost" id="demo">Essayer avec des données de démo</button></p></section>';return;}
 const views={rp:rpView,pack:packView,today:todayView,todo:todoView,sport:sportView,agenda:agendaView,rewards:rewardsView};
 $('#main').innerHTML=(views[tab]||todayView)();
}

/* ---------- Événements ---------- */
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');
 const ed=e.target.closest('[data-edit-rp]');if(ed){editRp=ed.dataset.editRp;render();return;}
 if(b){const k=b.dataset.act,id=b.dataset.id;
  if(b.dataset.own){if(['packDelete','bookDelete'].includes(k)&&!confirm('Supprimer ?'))return;if(k==='packReset'&&!confirm('Décocher Aller et Retour pour tout ?'))return;act({kind:k,id,side:b.dataset.side},'',true);return;}
  if(k==='deleteNote'&&!confirm('Supprimer cette note ?'))return;
  if(k==='deleteTask'&&!confirm('Supprimer cette to-do ?'))return;
  if(k==='claim'&&!confirm('Obtenir cette récompense ? Les points seront dépensés.'))return;
  const msg={toggleTask:'Enregistré',habit:'Habitude mise à jour',action:'Action enregistrée',undoAction:'Annulé',favorite:'Favorite mise à jour',claim:'Récompense gagnée 🎉 (dans l’Inventaire de To Do Quest)',toggleAppointment:'',deleteTask:'Supprimée',deleteNote:'Note supprimée'}[k];
  act({kind:k,id},msg);return;}
 const f=e.target.closest('[data-filter]');if(f){todoFilter=f.dataset.filter;render();return;}
 if(e.target.id==='demo')startDemo();
});
document.addEventListener('submit',e=>{
 const f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();
 const v=Object.fromEntries(new FormData(f));
 switch(f.dataset.form){
  case 'addTask':act({kind:'addTask',...v},'To-do ajoutée');break;
  case 'sport':act({kind:'sport',sport:f.dataset.sport,...v},'Bravo, activité enregistrée 💪');break;
  case 'addAppointment':act({kind:'addAppointment',...v},'Ajouté à l’agenda');break;
  case 'deposit':act({kind:'deposit',id:f.dataset.id,amount:Number(String(v.amount).replace(',','.'))},'Points épargnés');break;
  case 'categories':{const list=[...new Set(String(v.list).split(',').map(x=>x.trim()).filter(Boolean))].slice(0,12);if(!list.length)return;localCategories=list;try{localStorage.setItem(CAT_KEY,JSON.stringify(list));}catch{}if(!ownError)act({kind:'categories',list},'Catégories enregistrées',true);else render();break;}
  case 'gratitude':act({kind:'gratitude',...v},'Gratitude enregistrée 🙏');break;
  case 'note':act({kind:'note',...v},'Note enregistrée');break;
  case 'bookAdd':act({kind:'bookAdd',...v},'Livre ajouté',true);break;
  case 'packAdd':act({kind:'packAdd',...v},'',true);break;
  case 'rpSave':{const id=f.dataset.id;act({kind:'rpSave',id,...v,event:!!v.event},id?'Sujet mis à jour':'Sujet ajouté',true).then(()=>{editRp='';render();});break;}
 }
});
document.addEventListener('change',e=>{const el=e.target.closest('[data-change]');if(el)act({kind:el.dataset.change,id:el.dataset.id,name:el.value,page:el.value},'',true);});
window.addEventListener('hashchange',()=>{tab=(location.hash||'#today').slice(1);render();});
window.addEventListener('online',()=>sync('Synchronisé'));window.addEventListener('offline',()=>sync('Hors connexion'));

function startDemo(){
 demo=true;const d=M.today();
 data={tasks:[{id:'t1',title:'Lire 30 pages',category:'Lecture',points:10,status:'todo',scope:'personal',subtasks:[],due:d}],categories:[],habits:[{id:'h1',title:'Boire de l’eau',frequency:'daily',basePoints:2,comboPoints:0.5,maxPoints:10,history:[],startDate:d}],
  goodBadActions:[{id:'a1',name:'Aider quelqu’un',kind:'good',base:3,step:1,maxPerUse:5,dailyCap:20}],goodBadEvents:[],sportSessions:[],sportPoints:{game:25,walk:30,mini:10},
  appointments:[{id:'r1',title:'Soirée JDR',start:M.dateAdd(d,1),status:'pending'}],appointmentCategories:[],rewards:[{id:'w1',name:'Nouveau livre',cost:100,saved:0,favorite:true},{id:'w2',name:'Jeu vidéo',cost:500,saved:0}],adjust:50,gratitude:[],randomNotes:[],randomNoteTypes:['Idée de perso']};
 own=M.ownState({packing:[{id:'p1',name:'Chargeur',out:true,back:false},{id:'p2',name:'Dés',out:false,back:false}],rp:[{id:'r1',subject:'Le bal masqué',url:'https://example.org',partners:'Léo',character:'Ysolde',forum:'Forum A',lastReply:M.dateAdd(d,-6),event:true,deadline:M.dateAdd(d,2)},{id:'r2',subject:'La taverne',partners:'Mia',character:'Brann',forum:'Forum B',lastReply:M.dateAdd(d,-2)}],books:[{id:'b1',title:'Dune',author:'F. Herbert',page:'120',done:false}]});
 sync('Démo locale (rien n’est enregistré)');render();
}
function init(){
 render();
 try{
  if(!window.firebase||!window.FIREBASE_CONFIG)throw Error('Firebase indisponible');
  firebase.initializeApp(window.FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore();
  const btn=$('#auth');btn.disabled=false;
  btn.onclick=()=>auth.currentUser?auth.signOut():auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>toast(e.message));
  auth.onAuthStateChanged(u=>{
   if(unsub){unsub();unsub=null;}if(unsubOwn){unsubOwn();unsubOwn=null;}own=M.ownState({});ownError='';
   btn.textContent=u?'Déconnexion':'Connexion Google';
   if(!u){if(!demo){data=null;sync('Non connecté');}render();return;}
   demo=false;ref=db.collection('users').doc(u.uid);ownRef=db.collection('vacancesQuestUsers').doc(u.uid);
   unsubOwn=ownRef.onSnapshot(snap=>{own=M.ownState(snap.exists?snap.data():{});ownError='';render();},err=>{ownError=err.code==='permission-denied'?'Valise, RP et livres indisponibles : ajoute la règle Firestore vacancesQuestUsers (voir LIRE-VACANCES.txt).':'Valise, RP et livres : erreur Firebase.';render();});sync('Chargement…');
   unsub=ref.onSnapshot(snap=>{
    if(!snap.exists){data=null;sync('Aucune donnée To Do Quest');render();return;}
    data=snap.data();sync(navigator.onLine?'Synchronisé':'Hors connexion');render();
   },err=>{data=null;sync(err.code==='permission-denied'?'Accès refusé':'Erreur Firebase');render();});
  });
 }catch(e){sync('Hors ligne : mode démo possible');}
}
init();
})();
