/* Vacances Quest V1 — version simple de To Do Quest pour les congés.
   Lit et écrit le même document Firestore users/{uid} : points, habitudes, récompenses et agenda restent communs. */
(function(){
'use strict';
const M=window.VacancesModel,$=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>(Math.round((Number(v)||0)*100)/100).toLocaleString('fr-FR',{maximumFractionDigits:2});
const CAT_KEY='vacances-quest-categories-v1';
let auth=null,db=null,ref=null,ownRef=null,unsub=null,unsubOwn=null,own=M.ownState({}),ownError='',editRp='',editBook='',editAppt='',editMeta='',data=null,demo=false,busy=false,tab=(location.hash||'#today').slice(1),todoFilter='',toastTimer=0;
let localCategories=(()=>{try{const c=JSON.parse(localStorage.getItem(CAT_KEY));return Array.isArray(c)&&c.length?c:M.DEFAULT_CATEGORIES;}catch{return M.DEFAULT_CATEGORIES;}})();

const cats=()=>own.categories.length?own.categories:localCategories;
/* V5 : les RP viennent de To Do Quest (users/{uid}) */
const RPS=()=>M.ownState({rp:data&&data.rp,rpMeta:data&&data.rpMeta});
let rpMigrating=false;
function migrateRp(){
 if(demo||!data||ownError||rpMigrating||!M.rpMissing(data,own))return;
 rpMigrating=true;act({kind:'rpImport',rp:own.rp,rpMeta:own.rpMeta},'Tes RP sont maintenant rangés avec To Do Quest').finally(()=>{rpMigrating=false;});
}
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
const VIEW_META={today:['☀️','Aujourd’hui','#0d9488'],todo:['✅','To-do','#2563eb'],sport:['💃','Sport','#ea580c'],agenda:['📅','Agenda','#0891b2'],rp:['🎲','Mes RP','#7c3aed'],pack:['🧳','Valise','#0f766e'],rewards:['🎁','Cadeaux','#b7791f']};
const PALETTE=['#b7791f','#db2777','#7c3aed','#2563eb','#0891b2','#16a34a','#ea580c','#e11d48','#0f766e','#6366f1'];
function catColor(name){const n=String(name||'');if(!n||n==='Sans catégorie')return '#94a3b8';let h=0;for(const ch of n)h=(h*31+ch.codePointAt(0))>>>0;return PALETTE[h%PALETTE.length];}
function pointsBar(){
 if(!data)return '';
 const bal=M.balance(data),fav=(data.rewards||[]).find(r=>r.favorite);
 let favHtml='<a href="#rewards" class="fav-empty">☆ Choisis une récompense favorite</a>';
 if(fav){const have=Math.min(Number(fav.cost)||0,bal+(Number(fav.saved)||0)),pct=fav.cost?Math.min(100,Math.round(have/fav.cost*100)):100;
  favHtml='<a href="#rewards" class="fav"><span>⭐ '+esc(fav.name)+'</span><span class="bar"><i style="width:'+pct+'%"></i></span><small>'+fmt(have)+' / '+fmt(fav.cost)+' pts</small></a>';}
 const al=M.alterFor(data,M.today()),al2=M.alter2For(data,M.today());
 return '<div class="balance"><b>'+fmt(bal)+'</b> pts</div>'+(al?'<div class="alter" style="border-color:'+esc(al.color||'#999')+';color:'+esc(al.color||'inherit')+'">C’est la journée de <b>'+esc(al.name)+'</b>'+(al2?' &amp; <b style="color:'+esc(al2.color||'inherit')+'">'+esc(al2.name)+'</b>':'')+'</div>':'')+favHtml;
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
 const all=M.activeActions(data);if(!all.length)return '<p class="muted">Aucune action dans To Do Quest.</p>';
 const good=all.filter(a=>a.kind!=='bad'),bad=all.filter(a=>a.kind==='bad');
 const one=list=>'<div class="actions">'+list.map(a=>{const n=M.actionEvents(data,a,day).length,next=M.actionNextPoints(data,a,day);
  return '<div class="action '+(a.kind==='bad'?'bad':'good')+'"><button data-act="action" data-id="'+esc(a.id)+'">'+(a.kind==='bad'?'−':'+')+fmt(next)+' · '+esc(a.name)+'</button><small>'+n+' aujourd’hui'+(n?' · <button class="link" data-act="undoAction" data-id="'+esc(a.id)+'">annuler</button>':'')+'</small></div>';}).join('')+'</div>';
 return (good.length?'<h3 class="sub good">😇 Bonnes actions</h3>'+one(good):'')+(bad.length?'<h3 class="sub bad">😈 Mauvaises actions</h3>'+one(bad):'');
}
function upcoming(days){
 const from=M.today(),to=M.dateAdd(from,days),cats=data.appointmentCategories||[];
 const items=(data.appointments||[]).filter(a=>a.start>=from&&a.start<=to).sort((a,b)=>a.start.localeCompare(b.start));
 if(!items.length)return '<p class="muted">Rien de prévu.</p>';
 return '<ul class="list">'+items.map(a=>{const c=cats.find(x=>x.id===a.categoryId);const d=new Date(a.start+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'});
  return '<li class="row'+(a.status==='done'?' done':'')+'"><button class="check" data-act="toggleAppointment" data-id="'+esc(a.id)+'" aria-label="Fait">'+(a.status==='done'?'✔':'')+'</button><span class="date">'+esc(d)+'</span><span class="grow linkish" data-appt-edit="'+esc(a.id)+'" title="Modifier">'+esc(a.title)+(a.details?' <small class="muted">'+esc(a.details)+'</small>':'')+'</span>'+(c?'<i class="dot" style="background:'+esc(c.color||'#999')+'" title="'+esc(c.name)+'"></i>':'')+'<button class="ghost small" data-act="deleteAppointment" data-id="'+esc(a.id)+'" aria-label="Supprimer">×</button></li>';}).join('')+'</ul>';
}
function upcomingBlock(day){
 const lim=M.dateAdd(day,14),items=[];
 const tag=d=>{const n=M.dayDiff(day,d);return n<0?['late','en retard']:n===0?['today','aujourd’hui']:n===1?['soon','demain']:[n<=3?'soon':'','dans '+n+' j'];};
 (data.rp||[]).forEach(r=>{const st=M.rpStatus(r,day);if(r.event&&r.deadline&&r.deadline<=lim&&!['termine','abandonne'].includes(st))items.push({icon:'🎲',label:'Event RP : '+r.subject,date:r.deadline,href:'#rp'});});
 (data.appointments||[]).forEach(a=>{if(a.status==='done'||!a.start)return;const end=a.end||a.start;if(end<day||a.start>lim)return;items.push({icon:'📅',label:a.title,date:a.start<day?day:a.start,href:'#agenda'});});
 (data.customReminders||[]).forEach(c=>{if(!c.date||(c.repeat&&c.repeat!=='none')||c.date<day||c.date>M.dateAdd(day,7))return;items.push({icon:'🔔',label:c.label,date:c.date,href:''});});
 if(!items.length)return '';
 items.sort((a,b)=>a.date.localeCompare(b.date));
 return '<section class="up97"><h2>📣 À ne pas rater</h2>'+items.slice(0,8).map(x=>{const [c,w]=tag(x.date);return '<a class="uprow '+c+'"'+(x.href?' href="'+x.href+'"':'')+'><span>'+x.icon+'</span><span class="grow">'+esc(x.label)+'</span><b>'+w+'</b></a>';}).join('')+'</section>';
}
function todayView(){
 const day=M.today(),open=M.vacationTasks(data,cats()).filter(t=>t.status!=='done'&&(!t.due||t.due<=day));
 return upcomingBlock(day)+'<div class="grid">'+card('☀️ Aujourd’hui',open.length?'<ul class="list">'+open.slice(0,5).map(taskRow).join('')+'</ul>'+(open.length>5?'<p class="muted">+'+(open.length-5)+' autres dans To-do. Une chose à la fois 🙂</p>':''):'<p class="muted">Rien d’obligatoire. Profite !</p>')
  +card('🔁 Habitudes & routines',habitsBlock(day))
  +card('✨ Bonnes et mauvaises actions',actionsBlock(day))
  +card('📅 Aujourd’hui et demain',upcoming(1))
  +gratitudeBlock(day)+booksBlock()+notesBlock()+'</div>';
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
 return card('📚 Mes livres',ownWarning()+(reading.length?'<ul class="list">'+reading.map(b=>editBook===b.id?'<li class="row"><form data-form="bookEdit" data-id="'+esc(b.id)+'" class="form line grow"><input name="title" required maxlength="200" value="'+esc(b.title)+'" class="grow" aria-label="Titre"><input name="author" maxlength="120" value="'+esc(b.author||'')+'" placeholder="Auteur"><button class="primary small">OK</button><button type="button" class="ghost small" data-book-edit="">Annuler</button></form></li>':'<li class="row"><button class="check" data-own="1" data-act="bookDone" data-id="'+esc(b.id)+'" aria-label="Fini">'+'</button><span class="grow">'+esc(b.title)+(b.author?' <small class="muted">'+esc(b.author)+'</small>':'')+'</span><input class="page" data-change="bookPage" data-id="'+esc(b.id)+'" value="'+esc(b.page)+'" placeholder="page" aria-label="Page en cours"><button class="ghost small" data-book-edit="'+esc(b.id)+'" aria-label="Modifier">✏️</button><button class="ghost small" data-own="1" data-act="bookDelete" data-id="'+esc(b.id)+'" aria-label="Supprimer">×</button></li>').join('')+'</ul>':'<p class="muted">Aucun livre en cours.</p>')
  +'<details><summary class="muted">Ajouter un livre'+(done.length?' · '+done.length+' fini(s)':'')+'</summary><form data-form="bookAdd" class="form line"><input name="title" required maxlength="200" placeholder="Titre" class="grow"><input name="author" maxlength="120" placeholder="Auteur"><button class="ghost">Ajouter</button></form>'
  +(done.length?'<ul class="list">'+done.map(b=>'<li class="row done"><button class="check" data-own="1" data-act="bookDone" data-id="'+esc(b.id)+'" aria-label="Rouvrir">✔</button><span class="grow">'+esc(b.title)+'</span><button class="ghost small" data-own="1" data-act="bookDelete" data-id="'+esc(b.id)+'" aria-label="Supprimer">×</button></li>').join('')+'</ul>':'')+'</details>');
}
const imgUrl=u=>{u=String(u||'').trim();let m=u.match(/^https?:\/\/(?:www\.)?zupimages\.net\/viewer\.php\?id=([\w\/.\-]+)/i);if(m)return 'https://zupimages.net/up/'+m[1];m=u.match(/^https?:\/\/(?:www\.|m\.)?imgur\.com\/(?!a\/|gallery\/)([A-Za-z0-9]{5,8})(?:[?#].*)?$/);if(m)return 'https://i.imgur.com/'+m[1]+'.png';return u;};
const ppChip=n=>'<span class="chip on">'+esc(n)+'<input type="hidden" name="pp" value="'+esc(n)+'"> <button type="button" class="x" data-pp-del="1" aria-label="Retirer">×</button></span>';
function ppAdd(box){if(!box)return;const inp=box.querySelector('.pp-search'),raw=inp.value.trim();if(!raw)return;const k=metaFind('partners',raw),name=k?k.name:raw;const sel=box.querySelector('.pp-sel');if(![...sel.querySelectorAll('input[name=pp]')].some(i=>i.value.toLowerCase()===name.toLowerCase()))sel.insertAdjacentHTML('beforeend',ppChip(name));inp.value='';inp.focus();}
function rpForm(r){
 r=r||{};const v=k=>esc(r[k]||'');const M2=RPS().rpMeta;
 const sel=(name,list,cur,ph)=>{list=list.filter(x=>!x.old||String(x.name).toLowerCase()===String(cur||'').toLowerCase());const names=list.map(x=>x.name);const extra=cur&&!names.some(n=>n.toLowerCase()===String(cur).toLowerCase())?[cur]:[];return '<label>'+ph+' <select name="'+name+'"><option value="">—</option>'+[...names,...extra].map(n=>'<option'+(String(n).toLowerCase()===String(cur||'').toLowerCase()?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';};
 const mine=String(r.partners||'').split(',').map(x=>x.trim()).filter(Boolean),known=M2.partners.map(p=>p.name);
 const free=mine.filter(n=>!known.some(k=>k.toLowerCase()===n.toLowerCase())).join(', ');
 return '<form data-form="rpSave" data-id="'+v('id')+'" class="form rp-form"><label>Nom du sujet <input name="subject" required maxlength="200" value="'+v('subject')+'"></label><label>Lien du sujet <input name="url" type="url" maxlength="500" placeholder="https://…" value="'+v('url')+'"></label>'
  +'<div class="line">'+sel('character',M2.characters,r.character,'Mon perso')+sel('forum',M2.forums,r.forum,'Forum')+'<label>Statut <select name="status">'+M.RP_STATUSES.map(([k,l])=>'<option value="'+k+'"'+(k===(r.status||'en_cours')?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label></div>'
  +'<div class="pp-pick"><small>Avec qui (partenaires)</small><div class="chips pp-sel">'+mine.map(ppChip).join('')+'</div><div class="line"><input class="pp-search grow" list="pp-list" placeholder="Tape un nom pour chercher un partenaire…" aria-label="Chercher un partenaire"><button type="button" class="ghost small" data-pp-add="1">Ajouter</button></div><datalist id="pp-list">'+M2.partners.filter(p=>!p.old).map(p=>'<option value="'+esc(p.name)+'">').join('')+'</datalist></div>'
  +'<div class="line"><label>Ma dernière réponse <input name="lastReply" type="date" value="'+v('lastReply')+'"></label><label><input name="event" type="checkbox"'+(r.event?' checked':'')+'> Event</label><label>Limite <input name="deadline" type="date" value="'+v('deadline')+'"></label></div><label>Notes <input name="notes" maxlength="500" value="'+v('notes')+'"></label><div class="line"><button class="primary">'+(r.id?'Enregistrer':'Ajouter le sujet')+'</button><button type="button" class="ghost" data-edit-rp="">Annuler</button></div></form>';
}
let rpViewName='actifs',metaOpen=false;
document.addEventListener('toggle',e=>{if(e.target.classList&&e.target.classList.contains('meta-card'))metaOpen=e.target.open;},true);
const metaFind=(list,name)=>{const n=String(name||'').trim().toLowerCase();return n?(RPS().rpMeta[list]||[]).find(x=>String(x.name).trim().toLowerCase()===n):null;};
const isOldForum=r=>!!metaFind('forums',r.forum)?.old;
const avatar=(m,name,cls)=>{const col=m?.color||'#94a3b8';return m?.avatar?'<img class="av '+cls+'" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:this.className,textContent:this.alt.charAt(0).toUpperCase(),style:this.getAttribute(\'style\')}))" src="'+esc(imgUrl(m.avatar))+'" alt="'+esc(name)+'" title="'+esc(name)+'" loading="lazy" referrerpolicy="no-referrer" style="--c:'+esc(col)+'">':'<span class="av '+cls+'" title="'+esc(name)+'" style="--c:'+esc(col)+'">'+esc(String(name||'?').trim().charAt(0).toUpperCase())+'</span>';};
const rpList=(day,v)=>v==='ancien'?M.rpSorted(RPS().rp,day,'tous').filter(isOldForum):M.rpSorted(RPS().rp,day,v).filter(r=>!isOldForum(r));
function metaBlock(){
 const M2=RPS().rpMeta;
 const form=(list,x,ph)=>'<form data-form="metaSave" data-list="'+list+'" data-id="'+esc(x?x.id:'')+'" class="form meta-form"><div class="line"><input name="name" required maxlength="120" placeholder="'+ph+'" value="'+esc(x?x.name:'')+'" class="grow"><input name="color" type="color" value="'+esc(x&&x.color||'#7c3aed')+'" aria-label="Couleur"></div><input name="avatar" type="url" maxlength="500" placeholder="Lien de l’avatar (https://…)" value="'+esc(x&&x.avatar||'')+'">'+(list==='forums'?'<input name="url" type="url" maxlength="500" placeholder="Lien du forum (facultatif)" value="'+esc(x&&x.url||'')+'">':'')+'<label><input name="old" type="checkbox"'+(x&&x.old?' checked':'')+'> Ancien (plus proposé pour un nouveau sujet)</label>'+'<div class="line"><button class="primary small">'+(x?'Enregistrer':'Ajouter')+'</button><button type="button" class="ghost small" data-meta-edit="">Annuler</button></div></form>';
 const item=(list,x,ph)=>editMeta===list+'|'+x.id?'<li>'+form(list,x,ph)+'</li>':'<li class="row'+(x.old?' old':'')+'">'+avatar(x,x.name,'sm')+'<span class="grow">'+esc(x.name)+'</span><button class="ghost small" data-meta-old="'+esc(x.id)+'" data-list="'+list+'" title="'+(x.old?'Remettre en actif':'Ranger dans les anciens')+'">'+(x.old?'♻️':'📦')+'</button><button class="ghost small" data-meta-edit="'+list+'|'+esc(x.id)+'" aria-label="Modifier">✏️</button><button class="ghost small" data-meta-del="'+esc(x.id)+'" data-list="'+list+'" aria-label="Supprimer">×</button></li>';
 const sec=(list,title,ph)=>{const all=M2[list]||[],act=all.filter(x=>!x.old),old=all.filter(x=>x.old);return '<details class="meta" open><summary><h3>'+title+' <small class="muted">'+act.length+'</small></h3></summary><ul class="list">'+act.map(x=>item(list,x,ph)).join('')+'</ul>'
  +(editMeta==='new|'+list?form(list,null,ph):'<button class="ghost small" data-meta-edit="new|'+list+'">+ Ajouter</button>')+(old.length?'<details class="old-meta"'+(old.some(x=>editMeta===list+'|'+x.id)?' open':'')+'><summary class="muted">📦 Anciens · '+old.length+'</summary><ul class="list">'+old.map(x=>item(list,x,ph)).join('')+'</ul></details>':'')+'</details>';};
 return '<details class="card meta-card"'+(editMeta||metaOpen?' open':'')+'><summary>🎭 Mes persos, partenaires et forums</summary>'+sec('characters','🎭 Mes persos','Nom du perso')+sec('partners','👥 Persos avec qui je RP','Nom du perso partenaire')+sec('forums','🏛️ Forums','Nom du forum')+'<p class="muted">Si tu renommes, les sujets suivent. 📦 range un perso, un partenaire ou un forum dans « Anciens » : il n’est plus proposé pour un nouveau sujet. Un forum ancien range ses sujets dans l’onglet Anciens forums. Avatar : colle le lien direct de l’image (clic droit → « Copier l’adresse de l’image ») ; les liens zupimages « viewer » et imgur sont convertis tout seuls.</p></details>';
}
function rpView(){
 const day=M.today();
 const count=v=>rpList(day,v).length,list=rpList(day,rpViewName);
 const views=[['actifs','Actifs'],['a_repondre','À moi'],['relancer','À relancer'],['en_cours','En cours / relancés'],['pause','En pause'],['termine','Terminés'],['abandonne','Abandonnés'],['tous','Tous'],['ancien','Anciens forums']];
 const row=r=>{
  if(editRp===r.id)return '<li class="rp">'+rpForm(r)+'</li>';
  const st=M.rpStatus(r,day),since=r.lastReply?M.dayDiff(r.lastReply,day):null,left=r.event&&r.deadline?M.dayDiff(day,r.deadline):null;
  const badge=left!==null&&!['termine','abandonne'].includes(st)?'<span class="badge '+(left<0?'late':left<=3?'soon':'')+'">'+(left<0?'Limite dépassée':left===0?'Limite aujourd’hui':'Limite J-'+left)+'</span>':'';
  const auto=st!==(r.status||'en_cours')&&['relancer','abandonne'].includes(st)?' <small class="muted">(auto)</small>':'';
  const quick=st==='a_repondre'?'<button class="primary small" data-own="1" data-act="rpReplied" data-id="'+esc(r.id)+'">J’ai répondu</button>':st==='relancer'?'<button class="primary small" data-own="1" data-act="rpStatus" data-status="relance" data-id="'+esc(r.id)+'">J’ai relancé</button>':'';
  const avs=(r.character?'<a class="avlink" href="../persos/#perso='+encodeURIComponent(r.character)+'" target="_blank" rel="noopener" title="Fiche de '+esc(r.character)+' (Mes persos)">'+avatar(metaFind('characters',r.character),r.character,'me')+'</a>':'')+String(r.partners||'').split(',').map(x=>x.trim()).filter(Boolean).map(n=>avatar(metaFind('partners',n),n,'pa')).join('');
  return '<li class="rp rp5 st-'+st+(r.event?' event':'')+'"><div class="rp-av">'+avs+'</div><div class="rp-body"><div class="line"><b class="grow">'+(r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.subject)+' ↗</a>':esc(r.subject))+'</b>'+badge+'<span class="status">'+esc(M.RP_LABEL[st])+auto+'</span></div>'
   +'<div class="rp-who"><small class="muted grow">'+[r.character&&'🎭 '+esc(r.character),r.partners&&'👥 '+esc(r.partners)].filter(Boolean).join(' · ')+'</small>'+(r.forum?'<span class="forum" style="--c:'+esc(metaFind('forums',r.forum)?.color||'#64748b')+'">'+esc(r.forum)+(isOldForum(r)?' · ancien':'')+'</span>':'')+'</div>'
   +'<div class="line"><small class="grow">'+(since===null?'Pas encore de réponse':since===0?'Ma dernière réponse : aujourd’hui':'Ma dernière réponse : il y a '+since+' j')+(st==='relance'&&r.relanceAt?' · relancé il y a '+M.dayDiff(r.relanceAt,day)+' j':'')+'</small>'+quick
   +'<select class="small-select" data-change="rpStatus" data-id="'+esc(r.id)+'" aria-label="Statut">'+M.RP_STATUSES.map(([k,l])=>'<option value="'+k+'"'+(k===st?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select><button class="ghost small" data-edit-rp="'+esc(r.id)+'">✏️ Modifier</button><button class="ghost small" data-act="rpDelete" data-id="'+esc(r.id)+'" aria-label="Supprimer">×</button></div>'+(r.notes?'<small>'+esc(r.notes)+'</small>':'')+'</div></li>';};
 return '<div class="chips">'+views.map(([k,l])=>'<button class="chip'+(rpViewName===k?' on':'')+'" data-rpview="'+k+'">'+esc(l)+' <small>'+count(k)+'</small></button>').join('')+'</div>'
  +(editRp==='new'?card('➕ Nouveau sujet',rpForm()):'<p><button class="primary" data-edit-rp="new">➕ Ajouter un sujet</button></p>')
  +card('🎲 '+esc(views.find(v=>v[0]===rpViewName)[1])+' ('+list.length+')',list.length?'<ul class="list rp-list">'+list.map(row).join('')+'</ul>':'<p class="muted">Rien ici.</p>')
  +metaBlock()+'<p class="muted">Ces sujets sont les mêmes que dans To Do Quest (page Mes RP). Automatique : « En cours » sans réponse de ta part depuis 30 jours passe en « À relancer ». « Relancé » depuis 60 jours passe en « Abandonné ». Tu peux toujours changer le statut à la main.</p>';
}
function packView(){
 const l=own.packing,out=l.filter(x=>x.out).length,back=l.filter(x=>x.back).length;
 return ownWarning()+card('🧳 Ma valise','<form data-form="packAdd" class="form line"><input name="name" required maxlength="120" class="grow" placeholder="Ex. chargeur, livre, dés…"><button class="primary">Ajouter</button></form>'
  +(l.length?'<table class="pack"><thead><tr><th></th><th>Objet</th><th>Aller<br><small>'+out+'/'+l.length+'</small></th><th>Retour<br><small>'+back+'/'+l.length+'</small></th><th></th></tr></thead><tbody>'+l.map((x,i)=>'<tr draggable="true" data-pack-id="'+esc(x.id)+'"><td class="grip"><span aria-hidden="true">⠿</span><button class="mv" data-own="1" data-act="packMove" data-dir="-1" data-id="'+esc(x.id)+'" aria-label="Monter"'+(i?'':' disabled')+'>↑</button><button class="mv" data-own="1" data-act="packMove" data-dir="1" data-id="'+esc(x.id)+'" aria-label="Descendre"'+(i<l.length-1?'':' disabled')+'>↓</button></td><td><input data-change="packRename" data-id="'+esc(x.id)+'" value="'+esc(x.name)+'" aria-label="Nom"></td><td><button class="check'+(x.out?' on':'')+'" data-own="1" data-act="packToggle" data-side="out" data-id="'+esc(x.id)+'" aria-label="Aller">'+(x.out?'✔':'')+'</button></td><td><button class="check'+(x.back?' on':'')+'" data-own="1" data-act="packToggle" data-side="back" data-id="'+esc(x.id)+'" aria-label="Retour">'+(x.back?'✔':'')+'</button></td><td><button class="ghost small" data-own="1" data-act="packDelete" data-id="'+esc(x.id)+'" aria-label="Supprimer">×</button></td></tr>').join('')+'</tbody></table><p><button class="ghost small" data-own="1" data-act="packReset">Tout décocher (nouveau voyage)</button></p>':'<p class="muted">Liste vide. Elle reste d’un voyage à l’autre.</p>'));
}
function todoView(){
 const all=M.vacationTasks(data,cats()),list=all.filter(t=>!todoFilter||t.category===todoFilter);
 const open=list.filter(t=>t.status!=='done'),done=list.filter(t=>t.status==='done').sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||'')).slice(0,10);
 return card('➕ Nouvelle to-do','<form data-form="addTask" class="form"><input name="title" required maxlength="200" placeholder="Ex. finir le chapitre 3"><div class="line"><select name="category">'+cats().map(c=>'<option>'+esc(c)+'</option>').join('')+'</select><label class="pts">Points <input name="points" type="number" min="0" max="1000" step="1" value="10" list="pts-hints"></label><datalist id="pts-hints"><option value="2"><option value="5"><option value="10"><option value="20"><option value="50"></datalist><input name="due" type="date" aria-label="Pour le"></div><button class="primary">Ajouter</button></form>')
  +'<div class="chips"><button class="chip'+(!todoFilter?' on':'')+'" data-filter="">Tout</button>'+cats().map(c=>'<button class="chip'+(todoFilter===c?' on':'')+'" data-filter="'+esc(c)+'">'+esc(c)+'</button>').join('')+'<button class="chip add" data-addcat="1" title="Ajouter une catégorie">＋ Catégorie</button></div>'
  +card('À faire ('+open.length+')',open.length?'<ul class="list">'+open.map(taskRow).join('')+'</ul>':'<p class="muted">Liste vide.</p>')
  +(done.length?card('Fait récemment','<ul class="list">'+done.map(taskRow).join('')+'</ul>'):'')
  +'<details class="card"><summary>Catégories des vacances</summary><form data-form="categories" class="form"><input name="list" value="'+esc(cats().join(', '))+'" aria-label="Catégories séparées par des virgules"><button class="ghost">Enregistrer</button></form><p class="muted">Séparées par des virgules. Les tâches To Do Quest de ces catégories (simples, non récurrentes) apparaissent aussi ici.</p></details>';
}
function sportView(){
 const pts=data.sportPoints||{},day=M.today(),todayS=(data.sportSessions||[]).filter(s=>s.date===day);
 return '<div class="grid">'+M.SPORTS.map(s=>card((s.kind==='game'?'💃 ':s.kind==='walk'?'🚶 ':'🏋️ ')+esc(s.name),'<form data-form="sport" data-sport="'+s.kind+'" class="form line"><input name="name" value="'+esc(s.name)+'" maxlength="120" aria-label="Nom"><input name="minutes" type="number" min="1" max="600" value="'+s.minutes+'" aria-label="Minutes"><span class="muted">min</span>'+(s.kind==='walk'?'<input name="steps" type="number" min="0" placeholder="pas (facultatif)">':'')+'<label class="pts">Points <input name="points" type="number" min="0" max="1000" step="0.05" value="'+esc(Number(pts[s.kind])||0)+'"></label><button class="primary">C’est fait</button></form>')).join('')
  +card('Aujourd’hui',todayS.length?'<ul class="list">'+todayS.map(s=>'<li class="row"><span class="grow">'+esc(s.name)+' · '+fmt(s.minutes)+' min</span><small>+'+fmt(s.points)+'</small></li>').join('')+'</ul>':'<p class="muted">Pas encore bougé aujourd’hui. Une chanson suffit 🎶</p>')+'</div>';
}
let agendaMonth='',agendaPick='';
function monthGrid(cats){
 const m=agendaMonth||M.today().slice(0,7),first=m+'-01',d0=new Date(first+'T12:00:00'),shift=(d0.getDay()+6)%7,start=M.dateAdd(first,-shift),day=M.today();
 const title=d0.toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
 const cells=Array.from({length:42},(_,i)=>M.dateAdd(start,i));const rows=cells[35].slice(0,7)!==m?35:42;
 return '<div class="cal-head"><button class="ghost small" data-agnav="-1" aria-label="Mois précédent">←</button><b>'+esc(title)+'</b><button class="ghost small" data-agnav="1" aria-label="Mois suivant">→</button><button class="ghost small" data-agnav="0">Aujourd’hui</button></div>'
  +'<div class="cal">'+['L','M','M','J','V','S','D'].map(x=>'<div class="cal-wd">'+x+'</div>').join('')
  +cells.slice(0,rows).map(date=>{const items=(data.appointments||[]).filter(a=>a.start<=date&&(a.end||a.start)>=date),al=M.alterFor(data,date);
   return '<button type="button" class="cal-day'+(date.slice(0,7)!==m?' out':'')+(date===day?' now':'')+(date===agendaPick?' pick':'')+'" data-agday="'+date+'"'+(al?' style="--al:'+esc(al.color||'transparent')+'"':'')+'><span class="n">'+Number(date.slice(8))+'</span>'
    +items.slice(0,3).map(a=>{const c=cats.find(x=>x.id===a.categoryId);return '<span class="ev'+(a.status==='done'?' done':'')+'" data-appt-edit="'+esc(a.id)+'" title="Modifier" style="--c:'+esc(c?.color||'#0891b2')+'">'+esc(a.title)+'</span>';}).join('')+(items.length>3?'<small>+'+(items.length-3)+'</small>':'')+'</button>';}).join('')+'</div>'
  +(agendaPick?(()=>{const l=(data.appointments||[]).filter(a=>a.start<=agendaPick&&(a.end||a.start)>=agendaPick);return '<div class="day-list"><b>'+esc(new Date(agendaPick+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}))+'</b>'+(l.length?'<ul class="list">'+l.map(a=>'<li class="row'+(a.status==='done'?' done':'')+'"><button class="check" data-act="toggleAppointment" data-id="'+esc(a.id)+'" aria-label="Fait">'+(a.status==='done'?'✔':'')+'</button><span class="grow linkish" data-appt-edit="'+esc(a.id)+'" title="Modifier">'+esc(a.title)+'</span><button class="ghost small" data-act="deleteAppointment" data-id="'+esc(a.id)+'" aria-label="Supprimer">×</button></li>').join('')+'</ul>':'<p class="muted">Rien ce jour-là.</p>')+'</div>';})():'');
}
function apptEditCard(cats){
 const a=(data.appointments||[]).find(x=>x.id===editAppt);if(!a)return '';
 return card('✏️ Modifier le rendez-vous','<form data-form="updateAppointment" data-id="'+esc(a.id)+'" class="form"><input name="title" required maxlength="200" value="'+esc(a.title)+'"><div class="line"><input name="date" type="date" required value="'+esc(a.start)+'"><input name="details" maxlength="300" placeholder="Heure, lieu…" value="'+esc(a.details||'')+'"><select name="categoryId"><option value="">Sans catégorie</option>'+cats.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===a.categoryId?' selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select></div><div class="line"><button class="primary">Enregistrer</button><button type="button" class="ghost" data-act="toggleAppointment" data-id="'+esc(a.id)+'">'+(a.status==='done'?'Remettre à faire':'Marquer fait')+'</button><button type="button" class="ghost danger" data-act="deleteAppointment" data-id="'+esc(a.id)+'">🗑 Supprimer</button><button type="button" class="ghost" data-appt-edit="">Fermer</button></div></form>');
}
function agendaView(){
 const cats=data.appointmentCategories||[];
 return apptEditCard(cats)+card('➕ Nouveau rendez-vous','<form data-form="addAppointment" class="form"><input name="title" required maxlength="200" placeholder="Ex. session RPG chez Léo"><div class="line"><input name="date" type="date" required value="'+(agendaPick||M.today())+'"><input name="details" maxlength="300" placeholder="Heure, lieu…"><select name="categoryId"><option value="">Sans catégorie</option>'+cats.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></div><button class="primary">Ajouter</button></form>')
  +card('🗓️ Mois',monthGrid(cats))+card('📅 Les 14 prochains jours',upcoming(14))
  +((data.alters||[]).length?card('🫂 Journées des alters','<div class="alter-week">'+Array.from({length:7},(_,i)=>{const date=M.dateAdd(M.today(),i),a=M.alterFor(data,date),a2=M.alter2For(data,date);return '<div class="aday'+(i===0?' now':'')+'"><small>'+esc(new Date(date+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'short',day:'numeric'}))+'</small><b style="color:'+esc(a?.color||'inherit')+'">'+esc(a?a.name:'—')+'</b>'+(a2?'<b style="color:'+esc(a2.color||'inherit')+'">'+esc(a2.name)+'</b>':'')+'</div>';}).join('')+'</div><p class="muted">Se règle dans To Do Quest.</p>'):'');
}
function rewardsView(){
 const bal=M.balance(data),list=M.rewardsSorted(data);
 if(!list.length)return card('🎁 Récompenses','<p class="muted">Aucune récompense : ajoute-les dans To Do Quest.</p>');
 const groups=[...new Set(list.map(r=>r.category||'Sans catégorie'))];
 const item=r=>{
  const rem=M.rewardRemaining(r),pct=r.cost?Math.min(100,Math.round((Number(r.saved)||0)/r.cost*100)):100,ok=M.canClaim(data,r);
  return '<li class="reward'+(r.favorite?' is-fav':'')+'"><div class="line"><button class="star" data-act="favorite" data-id="'+esc(r.id)+'" aria-label="Favorite">'+(r.favorite?'⭐':'☆')+'</button><b class="grow">'+esc(r.name)+'</b><small>'+fmt(r.cost)+' pts</small></div><span class="bar"><i style="width:'+pct+'%"></i></span><div class="line"><small class="grow">'+fmt(r.saved||0)+' épargnés · reste '+fmt(rem)+'</small>'
   +(rem>0&&bal>0?'<form data-form="deposit" data-id="'+esc(r.id)+'" class="mini"><input name="amount" type="number" min="0.01" step="0.01" max="'+Math.min(bal,rem)+'" value="'+Math.min(5,bal,rem)+'" aria-label="Points à épargner"><button class="ghost small">Épargner</button></form>':'')
   +(ok?'<button class="primary small" data-act="claim" data-id="'+esc(r.id)+'">Obtenir</button>':'')+'</div></li>';};
 return '<p class="solde">Solde disponible : <b>'+fmt(bal)+' pts</b> <small class="muted">⭐ = favorite, affichée en haut de l’écran.</small></p>'+groups.map(g=>'<section class="rgroup" style="--rc:'+catColor(g)+'"><h2>'+esc(g)+' <small>('+list.filter(r=>(r.category||'Sans catégorie')===g).length+')</small></h2><ul class="list rewards">'+list.filter(r=>(r.category||'Sans catégorie')===g).map(item).join('')+'</ul></section>').join('');
}
function render(){
 document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.dataset.tab===tab));
 $('#points').innerHTML=pointsBar();
 if(!data){$('#main').innerHTML='<section class="card"><h2>Bienvenue 🌴</h2><p>Connecte-toi avec le même compte Google que To Do Quest. Tes points, habitudes, récompenses et ton agenda sont partagés.</p><p><button class="ghost" id="demo">Essayer avec des données de démo</button></p></section>';return;}
 const views={rp:rpView,pack:packView,today:todayView,todo:todoView,sport:sportView,agenda:agendaView,rewards:rewardsView};
 const meta=VIEW_META[tab]||VIEW_META.today;
 $('#main').style.setProperty('--acc',meta[2]);
 $('#main').innerHTML='<div class="banner"><span class="ic">'+meta[0]+'</span><h1>'+meta[1]+'</h1></div>'+(views[tab]||todayView)();
}

/* ---------- Événements ---------- */
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');
 const ed=e.target.closest('[data-edit-rp]');if(ed){editRp=ed.dataset.editRp;render();return;}
 const be=e.target.closest('[data-book-edit]');if(be){editBook=be.dataset.bookEdit;render();return;}
 const ae=e.target.closest('[data-appt-edit]');if(ae){e.preventDefault();e.stopPropagation();editAppt=ae.dataset.apptEdit;if(location.hash!=='#agenda')location.hash='#agenda';render();const fm=document.querySelector('form[data-form="updateAppointment"]');if(fm)fm.scrollIntoView({block:'center'});return;}
 const me=e.target.closest('[data-meta-edit]');if(me){editMeta=me.dataset.metaEdit;render();return;}
 if(b){const k=b.dataset.act,id=b.dataset.id;
  if(k==='rpStatus'||k==='rpReplied'){act({kind:k,id,status:b.dataset.status},k==='rpStatus'?'Statut mis à jour':'Réponse notée');return;}
  if(k==='rpDelete'){if(confirm('Supprimer ce sujet ?'))act({kind:k,id},'Sujet supprimé');return;}
  if(k==='deleteAppointment'&&editAppt===id)editAppt='';
  if(b.dataset.own){if(['packDelete','bookDelete'].includes(k)&&!confirm('Supprimer ?'))return;if(k==='packReset'&&!confirm('Décocher Aller et Retour pour tout ?'))return;act({kind:k,id,side:b.dataset.side,dir:b.dataset.dir},'',true);return;}
  if(k==='deleteNote'&&!confirm('Supprimer cette note ?'))return;
  if(k==='deleteTask'&&!confirm('Supprimer cette to-do ?'))return;
  if(k==='deleteAppointment'&&!confirm('Supprimer ce rendez-vous ?'))return;
  if(k==='claim'&&!confirm('Obtenir cette récompense ? Les points seront dépensés.'))return;
  const msg={toggleTask:'Enregistré',habit:'Habitude mise à jour',action:'Action enregistrée',undoAction:'Annulé',favorite:'Favorite mise à jour',claim:'Récompense gagnée 🎉 (dans l’Inventaire de To Do Quest)',toggleAppointment:'',deleteTask:'Supprimée',deleteAppointment:'Rendez-vous supprimé',deleteNote:'Note supprimée'}[k];
  act({kind:k,id},msg);return;}
 if(e.target.closest('[data-addcat]')){const known=(data.categories||[]).map(c=>c.name||c).filter(n=>!cats().includes(n));const n=String(prompt('Nom de la nouvelle catégorie'+(known.length?' (déjà dans To Do Quest : '+known.slice(0,10).join(', ')+')':'')+' :','')||'').trim().slice(0,60);if(!n)return;const list=[...new Set([...cats(),n])];localCategories=list;try{localStorage.setItem(CAT_KEY,JSON.stringify(list));}catch{}if(!ownError)act({kind:'categories',list},'Catégorie ajoutée',true);else{toast('Catégorie ajoutée sur cet appareil');render();}return;}
 const an=e.target.closest('[data-agnav]');if(an){const n=Number(an.dataset.agnav),cur=agendaMonth||M.today().slice(0,7);if(!n)agendaMonth='';else{const d=new Date(cur+'-15T12:00:00');d.setMonth(d.getMonth()+n);agendaMonth=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}render();return;}
 const ad=e.target.closest('[data-agday]');if(ad){agendaPick=ad.dataset.agday;render();const t=document.querySelector('form[data-form="addAppointment"] input[name=title]');if(t){t.focus();t.scrollIntoView({block:'center'});}return;}
 const md=e.target.closest('[data-meta-del]');if(md){if(confirm('Supprimer ?'))act({kind:'metaDelete',list:md.dataset.list,id:md.dataset.metaDel},'');return;}
 const mo=e.target.closest('[data-meta-old]');if(mo){const l=mo.dataset.list||'forums';const x=(RPS().rpMeta[l]||[]).find(f=>f.id===mo.dataset.metaOld);if(x)act({kind:'metaSave',list:l,...x,old:!x.old},x.old?'Remis en actif':'Rangé dans les anciens');return;}
 const pa=e.target.closest('[data-pp-add]');if(pa){ppAdd(pa.closest('.pp-pick'));return;}
 const pd=e.target.closest('[data-pp-del]');if(pd){pd.closest('.chip').remove();return;}
 const rv=e.target.closest('[data-rpview]');if(rv){rpViewName=rv.dataset.rpview;render();return;}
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
  case 'bookEdit':act({kind:'bookEdit',id:f.dataset.id,...v},'Livre modifié',true).then(()=>{editBook='';render();});break;
  case 'updateAppointment':act({kind:'updateAppointment',id:f.dataset.id,...v},'Rendez-vous modifié').then(()=>{editAppt='';render();});break;
  case 'packAdd':act({kind:'packAdd',...v},'',true);break;
  case 'metaSave':act({kind:'metaSave',list:f.dataset.list,id:f.dataset.id||undefined,...v,old:!!v.old},f.dataset.id?'Enregistré':'Ajouté').then(()=>{editMeta='';render();});break;
  case 'rpSave':{const id=f.dataset.id;const pp=new FormData(f).getAll('pp');const ps=f.querySelector('.pp-search');if(ps&&ps.value.trim())pp.push(ps.value.trim());delete v.partners;v.partners=[...new Set(pp.map(x=>{const k=metaFind('partners',x);return k?k.name:x;}))].join(', ');delete v.pp;act({kind:'rpSave',id,...v,event:!!v.event},id?'Sujet mis à jour':'Sujet ajouté').then(()=>{editRp='';render();});break;}
 }
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('pp-search')){e.preventDefault();ppAdd(e.target.closest('.pp-pick'));}});
document.addEventListener('change',e=>{if(e.target.classList&&e.target.classList.contains('pp-search')){ppAdd(e.target.closest('.pp-pick'));return;}const el=e.target.closest('[data-change]');if(el){const k=el.dataset.change;act({kind:k,id:el.dataset.id,name:el.value,page:el.value,status:el.value},k==='rpStatus'?'Statut mis à jour':'',k!=='rpStatus');}});
let packDrag='';
document.addEventListener('dragstart',e=>{const tr=e.target.closest&&e.target.closest('tr[data-pack-id]');if(tr){packDrag=tr.dataset.packId;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',packDrag);}catch{}}});
document.addEventListener('dragover',e=>{if(packDrag&&e.target.closest('tr[data-pack-id]'))e.preventDefault();});
document.addEventListener('drop',e=>{const tr=e.target.closest('tr[data-pack-id]');if(!packDrag||!tr)return;e.preventDefault();const id=packDrag;packDrag='';if(tr.dataset.packId!==id)act({kind:'packMove',id,beforeId:tr.dataset.packId},'',true);});
document.addEventListener('dragend',()=>{packDrag='';});
window.addEventListener('hashchange',()=>{tab=(location.hash||'#today').slice(1);render();});
window.addEventListener('online',()=>sync('Synchronisé'));window.addEventListener('offline',()=>sync('Hors connexion'));

function startDemo(){
 demo=true;const d=M.today();
 data={tasks:[{id:'t1',title:'Lire 30 pages',category:'Lecture',points:10,status:'todo',scope:'personal',subtasks:[],due:d}],categories:[],habits:[{id:'h1',title:'Boire de l’eau',frequency:'daily',basePoints:2,comboPoints:0.5,maxPoints:10,history:[],startDate:d}],
  goodBadActions:[{id:'a1',name:'Aider quelqu’un',kind:'good',base:3,step:1,maxPerUse:5,dailyCap:20}],goodBadEvents:[],sportSessions:[],sportPoints:{game:25,walk:30,mini:10},
  appointments:[{id:'r1',title:'Soirée JDR',start:M.dateAdd(d,1),status:'pending'}],appointmentCategories:[],rewards:[{id:'w1',name:'Nouveau livre',cost:100,saved:0,favorite:true},{id:'w2',name:'Jeu vidéo',cost:500,saved:0}],adjust:50,alters:[{id:'x1',name:'Yuki',color:'#0ea5e9'},{id:'x2',name:'Ankou',color:'#a855f7'}],alterDays:{'1':'x1','2':'x2','3':'x1','4':'x2','5':'x1','6':'x2','0':'x1'},gratitude:[],randomNotes:[],randomNoteTypes:['Idée de perso']};
 own=M.ownState({packing:[{id:'p1',name:'Chargeur',out:true,back:false},{id:'p2',name:'Dés',out:false,back:false}],rp:[{id:'r0',subject:'Le donjon',status:'a_repondre',partners:'Sam',character:'Ysolde',forum:'Forum A',lastReply:M.dateAdd(d,-4)},{id:'r3',subject:'Vieux sujet',status:'en_cours',partners:'Max',forum:'Forum B',lastReply:M.dateAdd(d,-40)},{id:'r1',subject:'Le bal masqué',status:'en_cours',url:'https://example.org',partners:'Léo',character:'Ysolde',forum:'Forum A',lastReply:M.dateAdd(d,-6),event:true,deadline:M.dateAdd(d,2)},{id:'r2',subject:'La taverne',partners:'Mia',character:'Brann',forum:'Forum B',lastReply:M.dateAdd(d,-2)}],books:[{id:'b1',title:'Dune',author:'F. Herbert',page:'120',done:false}]});
 data.rp=own.rp;data.rpMeta={characters:[{id:'c1',name:'Ysolde',color:'#db2777',avatar:''}],partners:[{id:'p1',name:'Léo',color:'#2563eb',avatar:''},{id:'p2',name:'Sam',color:'#16a34a',avatar:''}],forums:[{id:'f1',name:'Forum A',color:'#7c3aed',avatar:''}]};own={...own,rp:[],rpMeta:M.ownState({}).rpMeta};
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
   unsubOwn=ownRef.onSnapshot(snap=>{own=M.ownState(snap.exists?snap.data():{});ownError='';render();migrateRp();},err=>{ownError=err.code==='permission-denied'?'Valise, RP et livres indisponibles : ajoute la règle Firestore vacancesQuestUsers (voir LIRE-VACANCES.txt).':'Valise, RP et livres : erreur Firebase.';render();});sync('Chargement…');
   unsub=ref.onSnapshot(snap=>{
    if(!snap.exists){data=null;sync('Aucune donnée To Do Quest');render();return;}
    data=snap.data();sync(navigator.onLine?'Synchronisé':'Hors connexion');render();migrateRp();
   },err=>{data=null;sync(err.code==='permission-denied'?'Accès refusé':'Erreur Firebase');render();});
  });
 }catch(e){sync('Hors ligne : mode démo possible');}
}
init();
})();
