/* Pisrale Quest V1 — appli à part pour gérer le forum Pisrale.
   Données : Firestore pisraleQuestUsers/{uid}. Points : ajoutés au solde commun de To Do Quest
   (champ « adjust » de users/{uid}, par transaction, seulement la différence). */
(()=>{
'use strict';
const M=window.PisraleModel;
const {arr,num,r2,str,uid,today,dayDiff,dateAdd,monthOf,nextMonth,prevMonth,monthLabel,fr,frs}=M;
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>{u=String(u||'').trim();return /^https?:\/\//i.test(u)?u:'';};
const link=(u,label)=>safeUrl(u)?'<a class="lnk" href="'+esc(safeUrl(u))+'" target="_blank" rel="noopener noreferrer" data-stop="1">'+esc(label||'↗')+'</a>':'';
const D=o=>Object.entries(o||{}).map(([k,v])=>'data-'+k+'="'+esc(v)+'"').join(' ');
const B=(a,label,o,cls)=>'<button type="button" class="btn '+(cls||'')+'" data-a="'+a+'" '+D(o)+'>'+label+'</button>';
const ICO=(a,label,o,title)=>'<button type="button" class="ico" data-a="'+a+'" '+D(o)+' title="'+esc(title||'')+'">'+label+'</button>';
const chk=(a,on,o)=>'<span class="chk'+(on?' on':'')+'" data-a="'+a+'" '+D(o)+' role="checkbox" aria-checked="'+(on?'true':'false')+'" tabindex="0"></span>';
const PT=p=>p?'<span class="pt">'+r2(p)+' pts</span>':'';
const dlCls=d=>d<0?'late':d<=2?'soon':'';
const dueTag=(date,txt)=>date?'<span class="dl '+dlCls(dayDiff(today(),date))+'">'+esc(txt||frs(date))+'</span>':'';
const parseDM=v=>{const m=String(v||'').trim().match(/^(\d{1,2})[\/\-.](\d{1,2})/);return m?String(m[2]).padStart(2,'0')+'-'+String(m[1]).padStart(2,'0'):'';};
const fmtDM=v=>v?v.slice(3,5)+'/'+v.slice(0,2):'';
const PAGES=[['','',[['home','🏠','Accueil']]],['Le mois','',[['maj','🗓️','Maj du mois'],['tresors','💎','Trésors cachés'],['themes','🎭','Thèmes du mois']]],['Commandes','',[['payantes','💸','Payantes'],['forum','🎁','Du forum']]],['Le forum','',[['equipe','👥','Équipe'],['partenaires','🤝','Partenaires'],['design','🎨','Design']]],['Idées & agenda','',[['idees','💡','Idées & sondages'],['agenda','📅','Réunions & events']]],['Réglages','',[['bareme','⚙️','Barème & modèles']]]];
const COLORS={home:'#db2777',maj:'#be185d',tresors:'#7c3aed',themes:'#0891b2',payantes:'#16a34a',forum:'#0891b2',equipe:'#ea580c',partenaires:'#0f766e',design:'#9333ea',idees:'#ca8a04',agenda:'#db2777',bareme:'#475569'};

/* ---------- État ---------- */
let st=M.clean({});
const ui={page:'home',sel:{},paidTab:'en_cours',forumF:'all',forumArch:false,teamF:'all',teamLeft:false,month:'',tmonth:'',thmonth:'',year:'',design:'',designStep:''};
let auth=null,db=null,ownRef=null,userRef=null,user=null,demo=false,unsubs=[],saveTimer=null,saving=false,userDoc=null,dirtyWhileSaving=false;
const CACHE='pisrale-quest-v1-cache';
const out=()=>{const o={};for(const k of M.KEYS)o[k]=st[k];return o;};

/* ---------- Sauvegarde (avec les points vers le solde commun) ---------- */
function changed(msg){
 try{localStorage.setItem(CACHE,JSON.stringify(out()));}catch(e){}
 if(msg)toast(msg);
 render();
 if(demo||!ownRef)return;
 if(saving){dirtyWhileSaving=true;return;}
 clearTimeout(saveTimer);sync('Enregistrement…');
 saveTimer=setTimeout(save,700);
}
async function save(){
 saveTimer=null;saving=true;dirtyWhileSaving=false;
 try{
  await db.runTransaction(async tx=>{
   const total=M.pointsTotal(st),delta=r2(total-st.points.pushed);
   if(delta){const u=await tx.get(userRef);if(u.exists){tx.update(userRef,{adjust:r2(num(u.data().adjust)+delta)});}}
   const data=out();data.points={log:st.points.log,pushed:delta?total:st.points.pushed};
   tx.set(ownRef,{...data,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
   st.points.pushed=data.points.pushed;
  });
  sync('Synchronisé');
 }catch(e){console.error(e);sync(e.code==='permission-denied'?'Accès refusé : ajoute la règle Firestore (LIRE-PISRALE.txt)':'Erreur d’enregistrement');}
 saving=false;if(dirtyWhileSaving)changed();else render();
}
function sync(t){const s=$('#sync');if(s)s.textContent=t;}
let toastT;function toast(t){const el=$('#toast');if(!el)return;el.textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),2600);}
function give(k,label,pts){const p=M.award(st,k,label,pts);if(p)toast('+'+p+' pts · '+label);return p;}
function take(k){M.unaward(st,k);}
function balance(){if(demo)return 211+M.pointsTotal(st);if(!userDoc||!window.VacancesModel)return null;return r2(window.VacancesModel.balance(userDoc)+r2(M.pointsTotal(st)-st.points.pushed));}

/* ---------- Fenêtre (formulaires) ---------- */
let dlgSubmit=null,dlgDelete=null,dlgExtra={};
const F={
 text:(l,n,v,o={})=>'<label class="'+(o.full?'full':'')+'">'+esc(l)+'<input name="'+n+'" value="'+esc(v??'')+'" '+(o.ph?'placeholder="'+esc(o.ph)+'"':'')+(o.req?' required':'')+(o.list?' list="'+o.list+'"':'')+'></label>',
 date:(l,n,v,o={})=>'<label class="'+(o.full?'full':'')+'">'+esc(l)+'<input type="date" name="'+n+'" value="'+esc(v||'')+'"></label>',
 month:(l,n,v)=>'<label>'+esc(l)+'<input type="month" name="'+n+'" value="'+esc(v||'')+'"></label>',
 num:(l,n,v,o={})=>'<label>'+esc(l)+'<input type="number" step="'+(o.step||'0.5')+'" min="0" name="'+n+'" value="'+esc(v??0)+'"></label>',
 sel:(l,n,opts,v,o={})=>'<label class="'+(o.full?'full':'')+'">'+esc(l)+'<select name="'+n+'">'+opts.map(x=>x.group!==undefined?'<optgroup label="'+esc(x.group)+'">'+x.items.map(([a,b])=>'<option value="'+esc(a)+'"'+(a===v?' selected':'')+'>'+esc(b)+'</option>').join('')+'</optgroup>':'<option value="'+esc(x[0])+'"'+(x[0]===v?' selected':'')+'>'+esc(x[1])+'</option>').join('')+'</select></label>',
 area:(l,n,v,o={})=>'<label class="full">'+esc(l)+'<textarea name="'+n+'" rows="'+(o.rows||3)+'" '+(o.ph?'placeholder="'+esc(o.ph)+'"':'')+'>'+esc(v||'')+'</textarea></label>',
 chk:(l,n,v)=>'<label class="full" style="display:flex;align-items:center;color:#334155;font-size:13px"><input type="checkbox" name="'+n+'"'+(v?' checked':'')+'>'+esc(l)+'</label>',
 note:t=>'<p class="muted full" style="grid-column:1/-1;margin:0">'+t+'</p>'};
function dialog(title,color,fields,onSubmit,o={}){
 dlgSubmit=onSubmit;dlgDelete=o.onDelete||null;dlgExtra=o.extra||{};
 const ov=$('#overlay');
 ov.innerHTML='<form class="dlg" style="--c:'+color+'" id="dlgf"><h2>'+esc(title)+'</h2><div class="f" style="--n:'+(o.n||2)+'">'+fields+'</div><div class="acts">'+(o.onDelete?'<button type="button" class="del left" data-a="dlgdel">🗑 Supprimer</button>':'')+Object.entries(o.extra||{}).map(([k,v])=>'<button type="button" class="btn o2" data-a="dlgextra" data-k="'+esc(k)+'">'+esc(v.label)+'</button>').join('')+'<button type="button" class="btn ghost" data-a="dlgclose">Annuler</button><button type="submit" class="btn">'+esc(o.ok||'Enregistrer')+'</button></div></form>';
 ov.classList.add('on');const first=ov.querySelector('input:not([type=checkbox]),textarea,select');if(first)first.focus();
}
function closeDlg(){const ov=$('#overlay');ov.classList.remove('on');ov.innerHTML='';dlgSubmit=dlgDelete=null;dlgExtra={};}
function formData(form){const d={};for(const el of form.elements){if(!el.name)continue;d[el.name]=el.type==='checkbox'?el.checked:el.value;}return d;}
const typeOptions=()=>{const groups=[];for(const t of st.settings.types){let g=groups.find(x=>x.group===t.group);if(!g)groups.push(g={group:t.group,items:[]});g.items.push([t.id,t.name]);}return [['','— Type —'],...groups];};
const memberOptions=(withMe=true,empty='Personne pour l’instant')=>[['',empty],...(withMe?[['moi','Moi']]:[]),...st.team.filter(m=>!m.left).map(m=>[m.id,m.name])];
const memberName=id=>id==='moi'?'toi':(st.team.find(m=>m.id===id)||{}).name||'';
const typeName=id=>(M.typeOf(st,id)||{}).name||'';
const stepsFromText=(txt,pts)=>String(txt||'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const [n,d]=l.split('|').map(x=>x.trim());const dm=(d||'').match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);let due='';if(dm){const y=dm[3]||today().slice(0,4);due=y+'-'+dm[2].padStart(2,'0')+'-'+dm[1].padStart(2,'0');if(!dm[3]&&due<today())due=(+y+1)+due.slice(4);}return {id:uid(),name:n,due,pts,done:false,doneAt:'',tasks:[]};});

/* ---------- Rendu : coquille ---------- */
function badges(){
 const t=today(),m=monthOf(t),c=M.majCount(st.majs[m]);
 return {maj:st.majs[m]&&!st.majs[m].done?(c.total-c.done)||'':'',payantes:M.activePaid(st).length+'/'+st.settings.rhythms.maxPaid,forum:st.forum.filter(o=>o.status==='attente'||o.status==='en_cours').length||'',equipe:st.team.filter(x=>!x.left&&M.memberState(x).kind==='late').length||''};
}
function render(){
 const main=$('#main');if(!main)return;
 const bal=balance();$('#bal').innerHTML=bal===null?'':'Solde commun <strong>'+bal+'</strong> pts';
 if(!user&&!demo){main.innerHTML='<div class="hello card"><h1>🌸 Pisrale Quest</h1><p>Le tableau de bord de Pisrale : maj du mois, trésors, commandes, équipe, partenaires, design, idées et agenda.</p><p>Connecte-toi avec Google (le même compte que To Do Quest).</p><p><button class="btn o2" id="demo" type="button">Essayer en démo</button></p></div>';return;}
 const b=badges();const ib=$('#imp');if(ib)ib.hidden=false;
 const side=PAGES.map(([g,,items])=>(g?'<div class="g">'+g+'</div>':'')+items.map(([id,ic,lb])=>'<a class="'+(ui.page===id?'on':'')+'" href="#'+id+'">'+ic+' '+lb+(b[id]?'<small>'+b[id]+'</small>':'')+'</a>').join('')).join('');
 const ae=document.activeElement;let fk=null;if(ae&&ae.dataset&&ae.dataset.ch&&main.contains(ae)){fk={sel:'[data-ch="'+ae.dataset.ch+'"]'+['s','m','k','o','t','f','i'].filter(k=>ae.dataset[k]!==undefined).map(k=>'[data-'+k+'="'+CSS.escape(ae.dataset[k])+'"]').join(''),a:ae.selectionStart,b:ae.selectionEnd};}
 const P=PAGE[ui.page]||PAGE.home;const p=P();
 main.innerHTML='<div class="shell"><nav class="side">'+side+'</nav><div class="main" style="--c:'+COLORS[ui.page]+'"><div class="pban" style="--c:'+COLORS[ui.page]+'"><span class="bi">'+p.icon+'</span><div><h1>'+esc(p.title)+'</h1><p>'+p.sub+'</p></div><div class="b">'+(p.btns||'')+'</div></div>'+p.body+'</div></div>';
 if(fk){const el=main.querySelector(fk.sel);if(el){el.focus();try{if(fk.a!=null)el.setSelectionRange(fk.a,fk.b);}catch(e){}}}
}
const ban=(a,label,o)=>'<button type="button" data-a="'+a+'" '+D(o)+'>'+label+'</button>';
const PAGE={};

/* ---------- Accueil ---------- */
PAGE.home=()=>{
 const t=today(),m=monthOf(t);
 const paid=st.paid.filter(o=>o.status==='en_cours'||o.status==='attente').sort((a,b)=>(a.status==='attente')-(b.status==='attente')||(a.due||'9').localeCompare(b.due||'9'));
 const paidRows=paid.map(o=>{const s=M.currentStep(o);return '<tr data-go="payantes:'+o.id+'"><td><b>'+esc(o.name)+'</b>'+(o.client?' <span class="muted">('+esc(o.client)+')</span>':'')+'</td><td>'+(o.due?dueTag(o.due,fr(o.due)):'—')+'</td><td>'+(o.status==='attente'?'<span class="muted">en attente</span>':s?esc(s.name):'<span class="okk">toutes faites</span>')+'</td><td>'+(s&&s.due?dueTag(s.due,frs(s.due)+' · '+M.whenLabel(dayDiff(t,s.due))):'—')+'</td><td style="text-align:right">'+(s&&o.status==='en_cours'?B('stepdone','Étape faite',{o:o.id,s:s.id,k:'paid'},'o2 sm'):'')+'</td></tr>';}).join('');
 const rel=st.forum.filter(o=>(o.status==='attente'||o.status==='en_cours')&&o.relance).sort((a,b)=>a.relance.localeCompare(b.relance));
 const relRows=rel.map(o=>'<tr data-go="forum:'+o.id+'"><td><b>'+esc(o.title)+'</b></td><td>'+esc((M.FORUM_STATUS.find(x=>x[0]===o.status)||[])[1]||'')+'</td><td>'+esc(memberName(o.creator)||'—')+'</td><td>'+dueTag(o.relance,M.whenLabel(dayDiff(t,o.relance)))+'</td><td>'+esc(M.whoLabel(st,o))+'</td><td style="text-align:right">'+B('relforum','Relancé',{o:o.id},'o2 sm')+'</td></tr>').join('');
 const up=M.upcoming(st,t);
 const c=M.majCount(st.majs[m]);const dp=st.design.find(p=>!p.archived);const dps=dp?dp.steps:[];
 return {icon:'🏠',title:'Accueil',sub:'Ce qui presse, où tu en es, et la prochaine petite chose à faire. Tout se clique.',btns:ban('addnews','＋ Nouveauté')+ban('addpaid','＋ Payante')+ban('addforum','＋ Commande du forum'),
 body:'<div class="card" style="border:2px solid #16a34a"><h3>💸 Commandes payantes · '+M.activePaid(st).length+' / '+st.settings.rhythms.maxPaid+'</h3>'+(paid.length?'<table class="pay"><tr><th>Projet</th><th>Date limite</th><th>Étape actuelle</th><th>Fin de l’étape</th><th></th></tr>'+paidRows+'</table>':'<p class="empty">Aucune commande payante en cours.</p>')+'</div>'
 +'<div class="card" style="border:2px solid #0891b2;margin-top:14px"><h3>🎁 Commandes du forum · relances</h3>'+(rel.length?'<table class="pay"><tr><th>Commande</th><th>Statut</th><th>Créateur</th><th>Relance</th><th>Qui relancer</th><th></th></tr>'+relRows+'</table>':'<p class="empty">Aucune relance prévue.</p>')+'</div>'
 +'<div class="g2" style="margin-top:14px"><div class="up"><h3>📣 À ne pas rater</h3>'+(up.length?up.map(x=>'<div class="ur '+(x.d<0?'late':x.d===0?'today':'')+'" data-go="'+esc(x.go)+'">'+x.icon+' <span>'+esc(x.text)+'</span><b>'+M.whenLabel(x.d)+'</b></div>').join(''):'<p class="empty">Rien qui presse 🎉</p>')+'</div>'
 +'<div><div class="g2" style="gap:10px"><div class="stat" data-go="forum"><small>Commandes du forum ouvertes</small><strong>'+st.forum.filter(o=>o.status==='attente'||o.status==='en_cours').length+'</strong><small>'+st.forum.filter(o=>o.status==='attente'&&!o.creator).length+' sans créateur</small></div>'
 +'<div class="stat" data-go="maj"><small>Maj de '+monthLabel(m)+'</small><strong>'+(st.majs[m]?c.done+' / '+c.total:'à créer')+'</strong>'+(st.majs[m]?'<div class="bar"><i style="width:'+(c.total?Math.round(c.done/c.total*100):0)+'%"></i></div>':'')+'</div>'
 +'<div class="stat" data-go="design"><small>Design</small><strong>'+(dp?dps.filter(s=>s.done).length+' / '+dps.length:'—')+'</strong><small>'+(dp&&M.currentStep(dp)?'étape : '+esc(M.currentStep(dp).name):'')+'</small></div>'
 +'<div class="stat" data-go="bareme"><small>Gagné en '+monthLabel(m)+' avec Pisrale</small><strong>+'+M.monthPoints(st,m)+' pts</strong></div></div></div></div>'};
};

/* ---------- Maj du mois ---------- */
PAGE.maj=()=>{
 const t=today(),cur=monthOf(t);const m=ui.month||cur;
 const months=[...new Set([...Object.keys(st.majs),cur])].sort().slice(-5);
 const tabs='<div class="sub">'+months.map(x=>{const mj=st.majs[x],c=M.majCount(mj);return '<button type="button" class="'+(x===m?'on':'')+'" data-a="majmonth" data-m="'+x+'">'+monthLabel(x,true)+(mj?(mj.done?' ✓':' · '+c.done+'/'+c.total):'')+'</button>';}).join('')+'<button type="button" data-a="majmonth" data-m="'+nextMonth(months[months.length-1])+'">＋ '+monthLabel(nextMonth(months[months.length-1]),true)+'</button></div>';
 const maj=st.majs[m];
 if(!maj)return {icon:'🗓️',title:'Maj du mois',sub:'Ton modèle de maj liste, recréé chaque mois.',body:tabs+'<div class="card"><p>Pas encore de maj pour '+monthLabel(m)+'.</p>'+B('majcreate','Créer la maj de '+monthLabel(m),{m})+'</div>'};
 const c=M.majCount(maj);
 const secs=maj.sections.map(s=>{
  if(s.news)return '<div class="card" style="margin-bottom:12px"><h3>📰 '+esc(s.name)+'</h3>'+maj.news.map(n=>'<div class="row">• '+esc(n.text)+'<span class="r"><span class="muted">'+(n.date?'notée le '+frs(n.date):'')+'</span>'+ICO('newsedit','✏️',{m,n:n.id},'Modifier')+ICO('newsdel','🗑',{m,n:n.id},'Supprimer')+'</span></div>').join('')+'<form class="addline" data-f="news" data-m="'+m+'"><input name="t" placeholder="＋ Nouveauté (Entrée)"></form><p class="muted">Les arrivées dans l’équipe et les idées faites peuvent arriver ici toutes seules.</p></div>';
  return '<div class="card" style="margin-bottom:12px"><h3>'+(s.id==='poster'?'📮 ':s.id==='faire'?'🛠️ ':'📌 ')+esc(s.name)+'</h3>'+s.items.map((i,ix)=>'<div class="row">'+chk('majchk',i.done,{m,s:s.id,i:i.id})+(i.done?'<s>'+esc(i.text)+'</s>':esc(i.text))+(i.link?' '+link(i.link,'🔗'):'')+'<span class="r">'+(i.kind==='tresors'?'<span class="'+(M.tresorLines(st,m).length>=st.settings.sections.length?'okk':'warn')+'">'+M.tresorLines(st,m).length+'/'+st.settings.sections.length+'</span><a class="btn o2 sm" href="#tresors">Trésors →</a>':'')+(i.kind==='themes'?'<a class="btn o2 sm" href="#themes">Thèmes →</a>':'')+ICO('majitem','✏️',{m,s:s.id,i:i.id},'Modifier')+(ix?ICO('majmove','↑',{m,s:s.id,i:i.id,d:-1},'Monter'):'')+(ix<s.items.length-1?ICO('majmove','↓',{m,s:s.id,i:i.id,d:1},'Descendre'):'')+ICO('majdel','🗑',{m,s:s.id,i:i.id},'Retirer')+'</span></div>').join('')+'<div class="row" style="border:0">'+B('majadd','＋ Ajouter une case',{m,s:s.id},'o2 sm')+'</div></div>';
 }).join('');
 const trs=st.tresors[m]||{},th=st.themes[m]||{};
 const right='<div class="card" style="margin-bottom:12px"><h3>📋 Message à copier '+B('copy','📋 Copier',{m},'sm')+'</h3><div class="msg" id="majmsg">'+esc(M.majMessage(st,m))+'</div><p class="muted">Les cases cochées sont en [strike]. Tu colles dans ton sujet maj liste comme d’habitude.</p></div>'
 +'<div class="card" style="margin-bottom:12px"><h3>💎 Trésors cachés (relié)</h3>'+st.settings.sections.map(s=>'<div class="row"><b>'+esc(s.name)+'</b><span class="r">'+(trs[s.id]?esc(trs[s.id].cat)+' · '+(trs[s.id].title?esc(trs[s.id].title):'<span class="muted">sujet à écrire</span>'):'<span class="muted">—</span>')+'</span></div>').join('')+'<a class="btn o2 sm" href="#tresors" style="margin-top:6px">Ouvrir les trésors →</a></div>'
 +'<div class="card"><h3>🎭 Thèmes du mois (relié)</h3>'+[['insp','Inspiration'],['reel','Réel'],['illu','Illustré'],['code','Code']].map(([k,l])=>'<div class="row"><b>'+l+'</b><span class="r">'+(th[k]?esc(th[k]):'<span class="muted">—</span>')+'</span></div>').join('')+'</div>';
 return {icon:'🗓️',title:'Maj du mois',sub:'Ton modèle de maj liste, recréé chaque mois. Coche au fil de l’eau, copie le message à la fin. '+st.settings.points.majItem+' pt par case, '+st.settings.points.majDone+' pts quand c’est fini.',
  btns:ban('copy','📋 Copier le message',{m})+ban('majsection','＋ Section',{m})+(maj.done?ban('majdone','↩︎ Rouvrir',{m}):ban('majdone','✅ Maj finie',{m})),
  body:tabs+'<div class="g2"><div>'+secs+'<p class="muted">✏️ sur une case : la renommer, lui mettre un lien, et choisir si ça change aussi le modèle. Le modèle complet se modifie dans <a href="#bareme" class="lnk">Barème & modèles</a>.</p></div><div>'+right+'</div></div>'+(c.total&&c.done===c.total&&!maj.done?'<div class="note">Tout est coché : clique « ✅ Maj finie » pour les '+st.settings.points.majDone+' pts.</div>':'')};
};

/* ---------- Trésors cachés ---------- */
function tresorTarget(){const cur=monthOf(today());return ui.tmonth||cur;}
PAGE.tresors=()=>{
 const m=tresorTarget(),cur=monthOf(today());const e=st.tresors[m]||{};
 const months=[...new Set([...Object.keys(st.tresors),cur,m])].sort();
 const tabs='<div class="sub">'+months.slice(-6).map(x=>'<button type="button" class="'+(x===m?'on':'')+'" data-a="tmonth" data-m="'+x+'">'+monthLabel(x,true)+(Object.keys(st.tresors[x]||{}).length>=st.settings.sections.length?' ✓':'')+'</button>').join('')+'</div>';
 const rows=st.settings.sections.map(s=>{const cs=M.cycleState(st,s,m);const x=e[s.id]||{};const rep=x.title?M.repeatedTitle(st,s.id,x.title,m):'';
  return '<div class="tr" style="grid-template-columns:120px 170px 1fr 1fr"><b>'+esc(s.name)+'</b><select class="inl" data-ch="tcat" data-s="'+s.id+'" data-m="'+m+'"><option value="">—</option>'+s.cats.map(c=>'<option'+(c===x.cat?' selected':'')+' value="'+esc(c)+'">'+esc(c)+(c===cs.proposal?' ★ proposé':cs.used.has(c)?' (déjà fait ce tour)':'')+'</option>').join('')+(x.cat&&!s.cats.includes(x.cat)?'<option selected>'+esc(x.cat)+'</option>':'')+'</select><input class="inl" placeholder="Sujet" data-ch="ttitle" data-s="'+s.id+'" data-m="'+m+'" value="'+esc(x.title||'')+'"><input class="inl" placeholder="Lien https://…" data-ch="tlink" data-s="'+s.id+'" data-m="'+m+'" value="'+esc(x.link||'')+'">'+(rep?'<span class="warn" style="grid-column:2/-1">⚠ ce sujet a déjà servi en '+monthLabel(rep)+'</span>':'')+'</div>';}).join('');
 const cyc=st.settings.sections.map(s=>{const cs=M.cycleState(st,s,m);const chosen=(e[s.id]||{}).cat;
  return '<div class="cyc"><b>'+esc(s.name)+(s.ordered?' <span class="muted">(dans l’ordre)</span>':'')+'</b><div class="c">'+s.cats.map(c=>'<span class="'+(c===chosen?'p':cs.used.has(c)?'u':'')+'" data-a="tpick" data-s="'+s.id+'" data-m="'+m+'" data-c="'+esc(c)+'" title="'+(cs.used.has(c)?'Déjà fait ce tour':'Choisir pour '+monthLabel(m))+'">'+esc(c)+(cs.used.has(c)?' <small>✓ '+monthLabel(cs.used.get(c),true)+'</small>':'')+(c===cs.proposal&&c!==chosen?' ★':'')+'</span>').join('')+'</div><span class="muted">tour en cours : '+cs.used.size+' / '+s.cats.length+'</span></div>';}).join('');
 const hist=Object.keys(st.tresors).sort().reverse();
 const lines=M.tresorLines(st,m);
 return {icon:'💎',title:'Trésors cachés',sub:'Chaque section fait le tour de TOUTES ses catégories avant d’en reprendre une. ★ = proposé. Tu choisis le sujet.',
  btns:ban('tnew','🗓️ Nouveau mois')+ban('copytres','📋 Copier pour la maj liste',{m})+ban('tcycles','✏️ Modifier les tours'),
  body:tabs+'<div class="g2"><div class="card"><h3>'+monthLabel(m)+'</h3>'+rows+'</div><div class="card"><h3>📋 Bloc pour la maj liste</h3><div class="msg">'+esc(['* Modifier les trésors cachés',...lines].join('\n'))+'</div><p class="muted">Il s’ajoute aussi tout seul dans le message de la Maj du mois.</p></div></div>'
  +'<div class="card" style="margin-top:14px"><h3>🔁 Où en est le tour de chaque section</h3><p class="muted" style="margin:0 0 4px">Gris = déjà fait pendant ce tour. Blanc = pas encore. Violet = choisi pour '+monthLabel(m)+'. ★ = proposé (pas encore fait dans ce tour, le plus ancien). Clic sur une catégorie = la choisir. Quand toutes sont grises, le tour recommence.</p>'+cyc+'</div>'
  +'<div class="lab">Historique · clic sur une case pour la modifier '+B('thist','＋ Mois passé',{},'o2 sm')+'</div><div style="overflow-x:auto"><table class="hist"><tr><th>Mois</th>'+st.settings.sections.map(s=>'<th>'+esc(s.name)+'</th>').join('')+'</tr>'+hist.map(x=>'<tr><td><b>'+monthLabel(x,true)+'</b></td>'+st.settings.sections.map(s=>{const v=st.tresors[x][s.id];return '<td data-a="tcell" data-m="'+x+'" data-s="'+s.id+'" style="cursor:pointer">'+(v?esc(v.cat)+(v.title?' <span class="muted">'+esc(v.title)+'</span>':''):'<span class="muted">＋</span>')+'</td>';}).join('')+'</tr>').join('')+'</table></div>'};
};

/* ---------- Thèmes ---------- */
const TH=[['insp','✨ Inspiration globale'],['reel','📷 Réel'],['illu','🎨 Illustré'],['code','💻 Code']];
PAGE.themes=()=>{
 const t=today(),cur=monthOf(t);const def=dayDiff(t,nextMonth(cur)+'-01')<=10?nextMonth(cur):cur;const m=ui.thmonth||def;
 const months=[...new Set([...Object.keys(st.themes),cur,nextMonth(cur),m])].sort();
 const th=st.themes[m]||{};
 const tabs='<div class="sub">'+months.slice(-6).map(x=>'<button type="button" class="'+(x===m?'on':'')+'" data-a="thmonth" data-m="'+x+'">'+monthLabel(x,true)+'</button>').join('')+'</div>';
 const slots=TH.map(([k,l])=>{const sug=k==='insp'?'':M.themeSuggest(st,k,m);const ideas=st.themeIdeas.filter(i=>i.kind===k&&!i.usedIn);
  return '<div class="stat" style="background:#ecfeff"><small>'+l+'</small><input class="inl" style="width:100%;margin-top:4px" data-ch="theme" data-k="'+k+'" data-m="'+m+'" value="'+esc(th[k]||'')+'" placeholder="'+(sug?'proposé : '+esc(sug):'à choisir')+'">'+(sug&&!th[k]?'<div style="margin-top:6px">'+B('thuse','Prendre « '+esc(sug)+' »',{k,m,v:sug},'o2 sm')+'</div>':'')+(ideas.length&&!th[k]?'<div class="mini" style="margin-top:6px">'+ideas.map(i=>'<span data-a="thidea" data-i="'+i.id+'" data-m="'+m+'" style="cursor:pointer" title="Utiliser cette idée">'+esc(i.text)+'</span>').join('')+'</div>':'')+'</div>';}).join('');
 const res=TH.map(([k,l])=>'<div class="lab">'+l+'</div><div class="mini">'+st.themeIdeas.filter(i=>i.kind===k).map(i=>'<span data-a="thideaedit" data-i="'+i.id+'" style="cursor:pointer;'+(i.usedIn?'opacity:.5':'')+'" title="'+esc(i.note||'Modifier')+'">'+esc(i.text)+(i.usedIn?' · '+monthLabel(i.usedIn,true):'')+'</span>').join('')+'<span data-a="thideaadd" data-k="'+k+'" style="cursor:pointer;border-style:dashed">＋</span></div>').join('');
 const hist=Object.keys(st.themes).sort().reverse().filter(x=>x!==m);
 return {icon:'🎭',title:'Thèmes du mois',sub:'4 thèmes chaque mois : 1 inspiration globale + 3 catégories peu faites (réel, illustré, code).',btns:ban('thideaadd','＋ Idée de thème',{k:'insp'}),
  body:tabs+'<div class="card"><h3>'+monthLabel(m)+'</h3><div class="g4" style="gap:10px">'+slots+'</div><p class="muted" style="margin:8px 0 0">Pour Réel / Illustré / Code, l’appli propose la catégorie du menu la moins souvent mise en thème. Un clic sur une idée de la réserve remplit la case.</p></div>'
  +'<div class="g2" style="margin-top:12px"><div class="card"><h3>📦 Réserve d’idées</h3>'+res+'<p class="muted">Une idée utilisée garde le mois et passe en grisé. Clic = modifier.</p></div><div class="card"><h3>Historique</h3>'+(hist.length?hist.map(x=>'<div class="row"><b>'+monthLabel(x,true)+'</b><span class="r">'+TH.map(([k])=>esc(st.themes[x][k]||'—')).join(' · ')+'</span></div>').join(''):'<p class="empty">Rien encore.</p>')+'</div></div>'};
};

/* ---------- Étapes (payantes, forum, design) ---------- */
function stepsHtml(list,ctx){
 const cur=list.find(s=>!s.done);
 return list.map((s,ix)=>'<div class="st2 '+(s.done?'done':s===cur?'cur':'')+'">'+chk('stepchk',s.done,{...ctx,s:s.id})+'<b>'+esc(s.name)+'</b><span class="r">'+(s.done?'fini '+frs(s.doneAt):s.due?dueTag(s.due,'fin '+frs(s.due)):'')+' '+PT(s.pts)+(s.tasks&&s.tasks.length?' <span class="muted">'+s.tasks.filter(x=>x.done).length+'/'+s.tasks.length+' tâches</span>':'')+(s===cur?' '+B('stepdone','Faite',{...ctx,s:s.id},'sm'):'')+ICO('stepedit','✏️',{...ctx,s:s.id},'Modifier')+(ix?ICO('stepmove','↑',{...ctx,s:s.id,d:-1},'Monter'):'')+'</span></div>').join('')||'<p class="empty">Pas encore d’étape.</p>';
}
function stepOwner(ds){if(ds.k==='paid')return st.paid.find(o=>o.id===ds.o);if(ds.k==='forum')return st.forum.find(o=>o.id===ds.o);if(ds.k==='design')return st.design.find(p=>p.id===ds.o);return null;}
const stepKey=(ds,s)=>'step:'+ds.k+':'+ds.o+':'+s.id;
function setStep(ds,done){const o=stepOwner(ds);if(!o)return;const s=o.steps.find(x=>x.id===ds.s);if(!s)return;
 s.done=done;s.doneAt=done?today():'';const label=(o.name||o.title)+' : '+s.name;
 if(done)give(stepKey(ds,s),label,s.pts);else take(stepKey(ds,s));
 changed();}

/* ---------- Commandes payantes ---------- */
PAGE.payantes=()=>{
 const tab=ui.paidTab;const list=st.paid.filter(o=>o.status===tab);
 let sel=st.paid.find(o=>o.id===ui.sel.payantes);if(!sel||sel.status!==tab)sel=list[0]||null;
 const tabs='<div class="sub">'+[M.PAID_STATUS[1],M.PAID_STATUS[0],M.PAID_STATUS[2],M.PAID_STATUS[3]].map(([k,l])=>'<button type="button" class="'+(k===tab?'on':'')+'" data-a="paidtab" data-t="'+k+'">'+l+' · '+st.paid.filter(o=>o.status===k).length+'</button>').join('')+'</div>';
 const left=list.map(o=>{const s=M.currentStep(o),nd=M.newsDue(o);return '<div class="sel'+(sel&&o.id===sel.id?' on':'')+'" data-a="paidsel" data-o="'+o.id+'"><b>'+esc(o.name)+'</b>'+esc([o.client,o.price].filter(Boolean).join(' · '))+(o.due?' · fin '+frs(o.due):'')+(s?'<div style="margin-top:3px">'+esc(s.name)+(s.due?' → '+dueTag(s.due,frs(s.due)):'')+'</div>':'')+(nd&&dayDiff(today(),nd)<=0?' <span class="dl late">news !</span>':'')+'<div class="steps" style="margin-top:5px">'+o.steps.map(x=>'<i class="'+(x.done?'on':'')+'"></i>').join('')+'</div></div>';}).join('')||'<p class="empty">Rien ici.</p>';
 let right='<div class="card"><p class="empty">Choisis une commande à gauche, ou crée-en une.</p></div>';
 if(sel){const o=sel,ty=M.typeOf(st,o.typeId),nd=M.newsDue(o),total=o.steps.reduce((s,x)=>s+x.pts,0)+o.donePts;
  right='<div class="card"><h3 style="font-size:18px;display:flex;gap:8px;align-items:center">'+esc(o.name)+(o.client?' · '+esc(o.client):'')+' <span class="pt">'+r2(total)+' pts au total</span><span style="margin-left:auto">'+B('paidedit','✏️ Modifier',{o:o.id},'o2 sm')+'</span></h3>'
  +'<div class="g3" style="gap:8px"><div class="stat" style="background:#f0fdf4"><small>Type · prix</small><b>'+esc(ty?ty.name:'—')+'</b><br>'+esc(o.price||'')+' '+link(o.contact,'✉️ contact')+'</div><div class="stat" style="background:#f0fdf4"><small>Paiement</small><div class="row" style="border:0;padding:2px 0">'+chk('paidpay',o.depositPaid,{o:o.id,f:'depositPaid'})+'acompte '+esc(o.deposit||'')+'</div><div class="row" style="border:0;padding:2px 0">'+chk('paidpay',o.balancePaid,{o:o.id,f:'balancePaid'})+'solde reçu</div></div><div class="stat" style="background:'+(o.due&&dayDiff(today(),o.due)<0?'#fef2f2':'#f0fdf4')+'"><small>Date limite</small><b>'+(o.due?fr(o.due):'—')+'</b><br>'+(o.due?dueTag(o.due,M.whenLabel(dayDiff(today(),o.due))):'')+'</div></div>'
  +'<div class="lab">Étapes</div>'+stepsHtml(o.steps,{k:'paid',o:o.id})+'<div style="margin-top:6px">'+B('stepadd','＋ Étape',{k:'paid',o:o.id},'o2 sm')+'</div>'
  +'<div class="lab">📨 News au client</div><div class="row">'+(o.newsDays?'tous les '+o.newsDays+' jours':'pas de rythme')+'<span class="r">'+(nd?dueTag(nd,dayDiff(today(),nd)<=0?'à envoyer':'prochaine le '+frs(nd)):'')+(o.status==='en_cours'?B('news','News envoyée',{o:o.id},'sm'):'')+'</span></div>'+(o.news.length?'<div class="row muted">Envoyées : '+o.news.slice(-6).reverse().map(frs).join(' · ')+'</div>':'')
  +'<div class="lab">📝 Notes</div><textarea class="inl" style="width:100%;min-height:80px" data-ch="paidnotes" data-o="'+o.id+'">'+esc(o.notes)+'</textarea>'
  +'<div class="row" style="border:0;margin-top:8px">'+(o.status!=='livree'?B('paidstatus','📦 Livrée (+'+r2(o.donePts)+' pts)',{o:o.id,t:'livree'}):B('paidstatus','↩︎ Remettre en cours',{o:o.id,t:'en_cours'},'o2'))+(o.status==='attente'?B('paidstatus','▶ Commencer',{o:o.id,t:'en_cours'},'o2'):'')+(o.status!=='archivee'?B('paidstatus','🗄️ Archiver',{o:o.id,t:'archivee'},'ghost'):'')+'</div></div>';}
 return {icon:'💸',title:'Commandes payantes',sub:'Par mail, toi seule. Maximum '+st.settings.rhythms.maxPaid+' en même temps. Tes étapes concrètes, chacune avec sa date de fin et ses points.',btns:ban('addpaid','＋ Commande payante'),
  body:'<div class="list2"><div>'+tabs+left+'<div class="stat" style="margin-top:10px"><small>Places</small><strong>'+M.activePaid(st).length+' / '+st.settings.rhythms.maxPaid+'</strong><div class="bar"><i style="width:'+Math.min(100,M.activePaid(st).length/st.settings.rhythms.maxPaid*100)+'%"></i></div></div></div><div>'+right+'</div></div>'};
};
function paidDialog(o){
 const isNew=!o;o=o||{name:'',client:'',contact:'',typeId:'',price:'',deposit:'',due:'',newsDays:st.settings.rhythms.newsDays,status:'en_cours',notes:''};
 dialog(isNew?'＋ Nouvelle commande payante':'Modifier « '+o.name+' »','#16a34a',F.text('Nom du projet','name',o.name,{req:1})+F.text('Client','client',o.client)+F.text('Lien du mail / contact','contact',o.contact)+F.sel('Type (pré-remplit les points)','typeId',typeOptions(),o.typeId)+F.text('Prix','price',o.price,{ph:'40 €'})+F.text('Acompte','deposit',o.deposit,{ph:'20 €'})+F.date('Date limite','due',o.due)+F.num('News au client tous les … jours (0 = jamais)','newsDays',o.newsDays,{step:1})+F.sel('Statut','status',M.PAID_STATUS,o.status)
  +(isNew?F.area('Étapes (une par ligne, date facultative après | : « QEEL HTML | 08/01 »)','steps',st.settings.templates.paid.join('\n'),{rows:5}):F.num('Points à la livraison','donePts',o.donePts))+F.area('Notes','notes',o.notes),
 d=>{if(!d.name.trim())return false;const ty=M.typeOf(st,d.typeId);
  if(isNew){if(d.status==='en_cours'&&M.activePaid(st).length>=st.settings.rhythms.maxPaid&&!confirm('Tu as déjà '+M.activePaid(st).length+' payantes en cours (max '+st.settings.rhythms.maxPaid+'). La créer quand même ?'))return false;
   const n={id:uid(),name:d.name.trim(),client:d.client,contact:d.contact,typeId:d.typeId,price:d.price,deposit:d.deposit,depositPaid:false,balancePaid:false,due:d.due,status:d.status,newsDays:num(d.newsDays),news:[],notes:d.notes,steps:stepsFromText(d.steps,ty?ty.step:0),donePts:ty?ty.done:0,createdAt:today(),deliveredAt:''};
   st.paid.unshift(n);ui.paidTab=n.status;ui.sel.payantes=n.id;changed('Commande créée');}
  else{const prev=o.typeId;Object.assign(o,{name:d.name.trim(),client:d.client,contact:d.contact,typeId:d.typeId,price:d.price,deposit:d.deposit,due:d.due,newsDays:num(d.newsDays),notes:d.notes,donePts:num(d.donePts)});
   if(d.typeId!==prev&&ty&&confirm('Mettre les points du type « '+ty.name+' » sur les étapes pas encore faites ?')){o.steps.filter(s=>!s.done).forEach(s=>s.pts=ty.step);o.donePts=ty.done;}
   if(d.status!==o.status)setPaidStatus(o,d.status);changed('Enregistré');}
 },{n:3,onDelete:isNew?null:()=>{if(!confirm('Supprimer « '+o.name+' » ? Les points déjà gagnés restent.'))return false;st.paid=st.paid.filter(x=>x!==o);changed('Supprimée');}});
}
function setPaidStatus(o,s){
 if(s==='livree'&&o.status!=='livree'){o.deliveredAt=today();give('paiddone:'+o.id,o.name+' livrée',o.donePts);}
 if(s!=='livree'&&s!=='archivee'&&o.status==='livree'){take('paiddone:'+o.id);o.deliveredAt='';}
 o.status=s;
}

/* ---------- Commandes du forum ---------- */
function forumVisible(){
 let l=st.forum.slice();const f=ui.forumF;
 if(f==='nocreator')l=l.filter(o=>!o.creator&&o.status!=='terminee'&&o.status!=='archivee');
 else if(f==='relance')l=l.filter(o=>o.relance&&dayDiff(today(),o.relance)<=0&&(o.status==='attente'||o.status==='en_cours'));
 else if(f==='late')l=l.filter(o=>o.due&&dayDiff(today(),o.due)<0&&(o.status==='attente'||o.status==='en_cours'));
 else if(f.startsWith('g:'))l=l.filter(o=>(M.typeOf(st,o.typeId)||{}).group===f.slice(2));
 else if(f.startsWith('c:'))l=l.filter(o=>o.creator===f.slice(2));
 return l;
}
PAGE.forum=()=>{
 const l=forumVisible();const groups=[...new Set(st.settings.types.map(t=>t.group))];
 const chip=(k,lb)=>'<button type="button" class="'+(ui.forumF===k?'on':'')+'" data-a="forumf" data-f="'+esc(k)+'">'+lb+'</button>';
 const filt='<div class="sub">'+chip('all','Toutes')+chip('nocreator','Sans créateur')+chip('relance','À relancer')+chip('late','En retard')+groups.map(g=>chip('g:'+g,esc(g))).join('')+'<select class="inl" data-ch="forumcreator"><option value="">Par créateur ▾</option>'+memberOptions(true,'').slice(1).map(([a,b])=>'<option value="'+esc(a)+'"'+(ui.forumF==='c:'+a?' selected':'')+'>'+esc(b)+'</option>').join('')+'</select></div>';
 const card=o=>{const ty=M.typeOf(st,o.typeId),late=o.due&&dayDiff(today(),o.due)<0&&o.status!=='terminee'&&o.status!=='archivee';
  return '<div class="o" draggable="true" data-drag="'+o.id+'" data-a="forumedit" data-o="'+o.id+'" style="--c:'+(late?'#dc2626':o.status==='terminee'||o.status==='archivee'?'#94a3b8':'#0891b2')+'"><b>'+esc(o.title)+'</b>'+link(o.link,'sujet ↗')+'<div class="m">'+(ty?'<span class="t" style="--c:'+(ty.group.startsWith('Graph')?'#7c3aed':'#2563eb')+'">'+esc(ty.name)+'</span>':'')+(o.creator?esc(memberName(o.creator)):'<span class="muted">personne dessus</span>')+(o.due?' '+dueTag(o.due,(late?'dépassé ':'')+frs(o.due)):'')+(o.creator==='moi'&&o.pts?' '+PT(o.pts):'')+'</div>'
  +(o.relance&&(o.status==='attente'||o.status==='en_cours')?'<div class="m">🔔 '+dueTag(o.relance,M.whenLabel(dayDiff(today(),o.relance)))+' relancer '+esc(M.whoLabel(st,o))+' '+B('relforum','Relancé',{o:o.id},'sm')+'</div>':'')
  +(o.status==='attente'||o.status==='en_cours'?'<div class="m">'+B('forumset','✅ Terminée',{o:o.id,t:'terminee'},'o2 sm')+'</div>':'')+(o.steps.length?'<div style="margin-top:5px">'+o.steps.map(s=>'<div class="row" style="padding:2px 0;border:0;font-size:12.5px">'+chk('stepchk',s.done,{k:'forum',o:o.id,s:s.id})+esc(s.name)+'</div>').join('')+'</div>':'')+'</div>';};
 const v=ui.forumV||'cours',cnt=k=>l.filter(o=>o.status===k).length;
 const vt='<div class="sub">'+[['cours','🛠️ En cours · '+(cnt('attente')+cnt('en_cours'))],['terminee','✅ Terminées · '+cnt('terminee')],['archivee','🗄️ Archivées · '+cnt('archivee')]].map(([k,lb])=>'<button type="button" class="'+(v===k?'on':'')+'" data-a="forumv" data-f="'+k+'">'+lb+'</button>').join('')+'</div>';
 const srt=x=>x.sort((a,b)=>(a.relance||a.due||'9').localeCompare(b.relance||b.due||'9'));
 const cols=v==='cours'?'<div class="kan" style="grid-template-columns:repeat(2,minmax(0,1fr))">'+M.FORUM_STATUS.slice(0,2).map(([k,lb])=>{const items=l.filter(o=>o.status===k);
  return '<div class="col" data-drop="'+k+'"><h4>'+lb+' <small>'+items.length+'</small></h4>'+srt(items).map(card).join('')+'</div>';}).join('')+'</div>'
  :(()=>{const items=l.filter(o=>o.status===v).sort((a,b)=>(b.doneAt||b.createdAt||'').localeCompare(a.doneAt||a.createdAt||''));
  return '<div class="card">'+(items.map(o=>{const ty=M.typeOf(st,o.typeId);return '<div class="row" data-a="forumedit" data-o="'+o.id+'" style="cursor:pointer'+(v==='archivee'?';opacity:.75':'')+'"><b>'+esc(o.title)+'</b>'+(ty?' <span class="muted">'+esc(ty.name)+'</span>':'')+' '+link(o.link,'sujet ↗')+'<span class="r">'+(o.creator?esc(memberName(o.creator)):'')+(o.doneAt?' · '+frs(o.doneAt):'')+(v==='terminee'?B('forumset','🗄️ Archiver',{o:o.id,t:'archivee'},'ghost sm'):B('forumset','↩︎ Remettre en cours',{o:o.id,t:'en_cours'},'ghost sm'))+'</span></div>';}).join('')||'<p class="empty">Rien ici.</p>')+'</div>';})();
 return {icon:'🎁',title:'Commandes du forum',sub:'Les commandes gratuites postées en sujet. Une date de relance par commande : te relancer, relancer le créateur ou la personne qui demande. Glisse une carte pour changer son statut.',btns:ban('addforum','＋ Commande du forum'),
  body:vt+filt+cols+'<p class="muted">Le bouton ✅ d’une carte la passe en Terminée. Quand tu termines une commande toi-même (créateur = moi), tu gagnes ses points. « Relancé » propose la relance suivante '+st.settings.rhythms.relanceDays+' jours plus tard.</p>'};
};
function forumDialog(o){
 const isNew=!o;o=o||{title:'',link:'',requester:'',typeId:'',creator:'',status:'attente',due:'',relance:dateAdd(today(),7),who:'',whoNote:'',pts:0,notes:'',steps:[]};
 dialog(isNew?'＋ Nouvelle commande du forum':'Commande « '+o.title+' »','#0891b2',F.text('Titre','title',o.title,{req:1})+F.text('Lien du sujet','link',o.link,{ph:'https://pisrale.forumactif.com/t…'})+F.text('Demandée par','requester',o.requester)
  +F.sel('Type (menu du formulaire, modifiable dans Barème)','typeId',typeOptions(),o.typeId)+F.sel('Créateur (ta page Équipe)','creator',memberOptions(),o.creator)+F.sel('Statut','status',M.FORUM_STATUS,o.status)
  +F.date('Délai','due',o.due)+F.date('🔔 Relance le','relance',o.relance)+F.sel('Qui relancer','who',[['','Automatique (selon le statut)'],...M.WHO],o.who)
  +F.text('Note de relance','whoNote',o.whoNote,{ph:'ce qu’il faut demander'})+F.num('Points si c’est toi qui la fais','pts',o.pts)+F.area('Étapes si c’est toi (une par ligne)','steps',o.steps.map(s=>s.name).join('\n'),{rows:2})+F.area('Notes','notes',o.notes,{rows:2})
  +F.note('Qui relancer, en automatique : sans créateur → l’équipe ; attente d’infos → la personne qui demande ; en cours par un autre → le créateur ; en cours par toi → toi.'),
 d=>{if(!d.title.trim())return false;const ty=M.typeOf(st,d.typeId);
  const steps=d.steps.split('\n').map(x=>x.trim()).filter(Boolean).map(n=>o.steps.find(s=>s.name===n)||{id:uid(),name:n,due:'',pts:ty?ty.step:0,done:false,doneAt:'',tasks:[]});
  const v={title:d.title.trim(),link:d.link,requester:d.requester,typeId:d.typeId,creator:d.creator,due:d.due,relance:d.relance,who:d.who,whoNote:d.whoNote,pts:num(d.pts)||(d.creator==='moi'&&ty&&!o.pts?ty.forum:num(d.pts)),notes:d.notes,steps};
  if(isNew){const n={id:uid(),status:d.status,createdAt:today(),doneAt:'',...v};st.forum.unshift(n);setForumStatus(n,d.status,true);changed('Commande ajoutée');}
  else{Object.assign(o,v);setForumStatus(o,d.status);changed('Enregistré');}
 },{n:3,onDelete:isNew?null:()=>{if(!confirm('Supprimer « '+o.title+' » ?'))return false;st.forum=st.forum.filter(x=>x!==o);changed('Supprimée');}});
}
function setForumStatus(o,s,force){
 if(o.status===s&&!force)return;const was=o.status;o.status=s;
 if(s==='terminee'){o.doneAt=o.doneAt||today();if(o.creator==='moi')give('forum:'+o.id,o.title+' terminée',o.pts);o.relance='';}
 else if(was==='terminee'&&s!=='archivee'){o.doneAt='';take('forum:'+o.id);}
 if(s==='archivee')o.relance='';
}

/* ---------- Équipe ---------- */
PAGE.equipe=()=>{
 const t=today();let list=st.team.filter(m=>ui.teamLeft?m.left:!m.left);
 if(ui.teamF==='late')list=list.filter(m=>['late','soon'].includes(M.memberState(m,t).kind));
 else if(ui.teamF!=='all')list=list.filter(m=>m.role===ui.teamF);
 const roles=[...new Set(st.team.filter(m=>!m.left).map(m=>m.role).filter(Boolean))];
 const chip=(k,lb)=>'<button type="button" class="'+(ui.teamF===k&&!ui.teamLeft?'on':'')+'" data-a="teamf" data-f="'+esc(k)+'">'+lb+'</button>';
 const rows=list.map(m=>{const s=M.memberState(m,t),b=m.birthday;return '<tr data-a="teamsel" data-m="'+m.id+'"><td><b>'+esc(m.name)+'</b></td><td>'+esc(m.role)+'</td><td>'+fr(m.joined)+'</td><td>'+(b?fmtDM(b):'')+'</td><td>'+M.memberPosts(m)+'</td><td>'+fr(M.memberLast(m))+'</td><td><span class="st '+(s.kind==='ok'?'':s.kind)+'">'+esc(s.label)+'</span></td><td style="white-space:nowrap">'+B('postadd','＋ Post',{m:m.id},'o2 sm')+' '+B('relmember','Relancé',{m:m.id},'o2 sm')+'</td></tr>';}).join('');
 const sel=st.team.find(m=>m.id===ui.sel.equipe);
 let fiche='';
 if(sel){const m=sel,s=M.memberState(m,t),dl=M.memberDeadline(m);
  fiche='<div class="card" style="margin-top:12px" id="fiche"><h3 style="font-size:18px;display:flex;gap:8px;align-items:center">'+esc(m.name)+(m.role?' <span class="t" style="--c:#ea580c">'+esc(m.role)+'</span>':'')+'<span style="margin-left:auto">'+B('memberedit','✏️ Modifier',{m:m.id},'o2 sm')+'</span></h3>'
  +'<div class="g4" style="gap:8px"><div class="stat" style="background:#fff7ed"><small>Inscription</small><b>'+(fr(m.joined)||'—')+'</b></div><div class="stat" style="background:#fff7ed"><small>🎂 Anniversaire</small><b>'+(m.birthday?fmtDM(m.birthday):'—')+'</b></div><div class="stat" style="background:#fff7ed"><small>Créations postées</small><b>'+M.memberPosts(m)+'</b> · dernier '+(fr(M.memberLast(m))||'—')+'</div><div class="stat" style="background:'+(s.kind==='late'?'#fef2f2':'#fff7ed')+'"><small>Prochain délai</small><b>'+(dl?fr(dl.date):'—')+'</b><br><small>'+esc(dl?dl.rule:m.noRule?'pas de règle d’activité':'date d’inscription manquante')+'</small></div></div>'
  +'<div class="g2" style="margin-top:10px"><div><div class="lab">📮 Posts notés '+B('postadd','＋ Post',{m:m.id},'o2 sm')+'</div>'+(m.posts.length?m.posts.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(p=>'<div class="row">'+fr(p.date)+(p.what?' · '+esc(p.what):'')+' '+link(p.link)+'<span class="r">'+ICO('postedit','✏️',{m:m.id,p:p.id})+ICO('postdel','🗑',{m:m.id,p:p.id})+'</span></div>').join(''):'<p class="empty">Aucun post noté'+(m.basePosts?' (compteur de départ : '+m.basePosts+')':'')+'.</p>')
  +'<div class="lab">🔔 Relances '+B('relmember','Relancé·e sur Discord',{m:m.id},'o2 sm')+'</div>'+(m.relances.length?m.relances.slice().reverse().map(r=>'<div class="row">'+fr(r)+'<span class="r">'+ICO('reldel','🗑',{m:m.id,r})+'</span></div>').join(''):'<p class="empty">Aucune relance.</p>')+'</div>'
  +'<div><div class="lab">🌱 Arrivée</div>'+m.arrival.map(c=>'<div class="row">'+chk('arrchk',c.done,{m:m.id,c:c.id})+esc(c.text)+'</div>').join('')+'<form class="addline" data-f="arrival" data-m="'+m.id+'"><input name="t" placeholder="＋ case (Entrée)"></form>'
  +'<div class="lab">📝 Remarques</div><textarea class="inl" style="width:100%;min-height:90px" data-ch="membernotes" data-m="'+m.id+'">'+esc(m.notes)+'</textarea></div></div></div>';}
 return {icon:'👥',title:'Équipe',sub:'Rôles, anniversaires, inscription et activité avec ta règle : 0 post → 6 mois, puis 1 post tous les 3 mois jusqu’à 5, puis tous les 18 mois. Clic sur un nom = sa fiche.',btns:ban('memberadd','＋ Membre'),
  body:'<div class="sub">'+chip('all','Tous · '+st.team.filter(m=>!m.left).length)+chip('late','À relancer · '+st.team.filter(m=>!m.left&&['late','soon'].includes(M.memberState(m,t).kind)).length)+roles.map(r=>chip(r,esc(r))).join('')+'<button type="button" class="'+(ui.teamLeft?'on':'')+'" data-a="teamleft">Parti·es · '+st.team.filter(m=>m.left).length+'</button></div>'
  +'<div class="card">'+(list.length?'<table class="tm"><tr><th>Membre</th><th>Rôle</th><th>Inscrit·e</th><th>🎂</th><th>Posts</th><th>Dernier post</th><th>Prochain délai</th><th></th></tr>'+rows+'</table>':'<p class="empty">Personne ici. « ＋ Membre » pour ajouter ton équipe.</p>')+'</div>'+fiche};
};
function memberDialog(m){
 const isNew=!m;m=m||{name:'',role:'',joined:today(),birthday:'',basePosts:0,lastPost:'',notes:'',left:false,noRule:false};
 dialog(isNew?'＋ Nouveau membre':'Modifier '+m.name,'#ea580c',F.text('Pseudo','name',m.name,{req:1})+F.text('Rôle','role',m.role,{list:'roles'})+'<datalist id="roles">'+M.ROLES.map(r=>'<option value="'+esc(r)+'">').join('')+'</datalist>'+F.date('Date d’inscription','joined',m.joined)+F.text('Anniversaire (JJ/MM)','birthday',fmtDM(m.birthday),{ph:'08/03'})
  +F.num('Créations déjà postées avant (compteur de départ)','basePosts',m.basePosts,{step:1})+F.date('Date du dernier post (si pas de post noté)','lastPost',m.lastPost)+F.area('Remarques','notes',m.notes)+F.chk('Pas de règle d’activité (fondatrice, modo…)','noRule',m.noRule)+(isNew?F.chk('Ajouter « Arrivée de … » aux nouveautés de la maj du mois','news',true):F.chk('Parti·e de l’équipe','left',m.left)),
 d=>{if(!d.name.trim())return false;const v={name:d.name.trim(),role:d.role.trim(),joined:d.joined,birthday:parseDM(d.birthday),basePosts:Math.floor(num(d.basePosts)),lastPost:d.lastPost,notes:d.notes,noRule:!!d.noRule};
  if(isNew){const n={id:uid(),...v,posts:[],relances:[],arrival:st.settings.templates.arrival.map(x=>({id:uid(),text:x,done:false})),left:false};st.team.push(n);ui.sel.equipe=n.id;
   if(d.news){const mj=M.majFor(st,monthOf(today()),true);mj.news.push({id:uid(),text:'Arrivée de '+n.name,date:today()});}changed('Membre ajouté');}
  else{Object.assign(m,v,{left:!!d.left});changed('Enregistré');}
 },{n:2,onDelete:isNew?null:()=>{if(!confirm('Supprimer '+m.name+' ? (Pour garder une trace, coche plutôt « Parti·e »)'))return false;st.team=st.team.filter(x=>x!==m);changed('Supprimé');}});
}
function postDialog(m,p){
 const isNew=!p;p=p||{date:today(),link:'',what:''};
 dialog((isNew?'📮 Noter un post de ':'Post de ')+m.name,'#ea580c',F.date('Date du post','date',p.date)+F.text('Quoi','what',p.what,{ph:'Avatars SF-FF'})+F.text('Lien (facultatif)','link',p.link,{full:1}),
 d=>{if(!d.date)return false;if(isNew){m.posts.push({id:uid(),date:d.date,link:d.link,what:d.what});if(st.settings.points.post)give('post:'+m.id+':'+d.date,'Post de '+m.name,st.settings.points.post);}else Object.assign(p,{date:d.date,link:d.link,what:d.what});changed('Post noté');});
}

/* ---------- Partenaires ---------- */
const everyLabel=e=>(M.EVERY.find(x=>x[0]===e)||[])[1]||'';
PAGE.partenaires=()=>{
 const P=st.partners,t=today();
 const rem=P.reminders.slice().sort((a,b)=>a.next.localeCompare(b.next)).map(r=>'<div class="row">'+esc(r.text)+'<span class="r">'+dueTag(r.next,everyLabel(r.every)+' · '+M.whenLabel(dayDiff(t,r.next)))+B('remdone','Fait',{r:r.id},'sm')+ICO('remedit','✏️',{r:r.id})+'</span></div>').join('')||'<p class="empty">Aucun rappel.</p>';
 const pl=(P.planned||[]).filter(x=>!x.done).sort((a,b)=>a.date.localeCompare(b.date)),pld=(P.planned||[]).filter(x=>x.done).sort((a,b)=>b.done.localeCompare(a.done));
 const plan=(pl.map(x=>'<div class="row">➕ Ajoute un parto'+(x.name?' : <b>'+esc(x.name)+'</b>':'')+'<span class="r">'+dueTag(x.date,frs(x.date)+' · '+M.whenLabel(dayDiff(t,x.date)))+B('pldone','Ajouté ✓',{s:x.id},'sm')+ICO('pledit','✏️',{s:x.id})+'</span></div>').join('')||'<p class="empty">Aucun ajout prévu.</p>')
  +(pld.length?'<details style="margin-top:8px"><summary class="muted">Déjà ajoutés · '+pld.length+'</summary>'+pld.map(x=>'<div class="row" style="opacity:.7">'+(x.name?esc(x.name):'Parto')+'<span class="r"><span class="okk">ajouté le '+frs(x.done)+'</span>'+ICO('plback','↩︎',{s:x.id},'Pas encore ajouté')+ICO('pldel','🗑',{s:x.id})+'</span></div>').join('')+'</details>':'');
 const open=P.suggestions.filter(s=>!s.added&&!s.refused),done=P.suggestions.filter(s=>s.added||s.refused);
 const sug=open.map(s=>'<div class="row"><b>'+esc(s.name)+'</b> '+link(s.link,(safeUrl(s.link)||'').replace(/^https?:\/\//,'').slice(0,40)+' ↗')+(s.note?' <span class="muted">'+esc(s.note)+'</span>':'')+'<span class="r">'+B('sugadd','Ajouté ✓',{s:s.id},'o2 sm')+B('sugno','Pas pour nous',{s:s.id},'ghost sm')+ICO('sugedit','✏️',{s:s.id})+ICO('sugdel','🗑',{s:s.id})+'</span></div>').join('')||'<p class="empty">Aucune suggestion en attente.</p>';
 return {icon:'🤝',title:'Partenaires',sub:'La liste est dans Notion : ici, tes rappels pour la tenir à jour et les suggestions à ajouter. Les rappels du jour s’affichent sur l’Accueil.',btns:ban('pladd','＋ Ajout de parto')+ban('remadd','＋ Rappel')+ban('sugadd2','＋ Suggestion')+(safeUrl(P.notion)?'<a href="'+esc(P.notion)+'" target="_blank" rel="noopener noreferrer"><button type="button">Notion ↗</button></a>':'')+ban('notion','🔗 Lien Notion'),
  body:'<div class="card"><h3>📅 Partos à ajouter</h3>'+plan+'<p class="muted">Chaque ajout prévu s’affiche dans « À ne pas rater » à sa date. « Ajouté » donne '+st.settings.points.partner+' pts.</p></div><div class="g2"><div class="card"><h3>🔁 Rappels</h3>'+rem+'<p class="muted">« Fait » donne '+st.settings.points.partner+' pts et reprogramme le rappel'+'.</p></div>'
  +'<div class="card"><h3>💡 Suggestions pas encore ajoutées</h3>'+sug+(done.length?'<details style="margin-top:8px"><summary class="muted">Déjà traitées · '+done.length+'</summary>'+done.map(s=>'<div class="row" style="opacity:.7">'+esc(s.name)+' '+link(s.link)+'<span class="r">'+(s.added?'<span class="okk">ajouté le '+frs(s.added)+'</span>':'<span class="muted">pas pour nous</span>')+ICO('sugback','↩︎',{s:s.id},'Remettre en attente')+ICO('sugdel','🗑',{s:s.id})+'</span></div>').join('')+'</details>':'')+'</div></div>'};
};
function remDialog(r){const isNew=!r;r=r||{text:'',every:'m1',next:today(),pause:true};
 dialog(isNew?'＋ Nouveau rappel':'Rappel','#0f766e',F.text('Quoi','text',r.text,{req:1,full:1})+F.sel('Tous les','every',M.EVERY,r.every)+F.date('Prochaine fois','next',r.next),
 d=>{if(!d.text.trim())return false;const v={text:d.text.trim(),every:d.every,next:d.next||today(),pause:!!d.pause};if(isNew)st.partners.reminders.push({id:uid(),log:[],...v});else Object.assign(r,v);changed('Rappel enregistré');},
 {onDelete:isNew?null:()=>{st.partners.reminders=st.partners.reminders.filter(x=>x!==r);changed('Rappel supprimé');}});}
function planDialog(x){const isNew=!x;x=x||{date:today(),name:''};
 dialog(isNew?'＋ Ajout de parto':'Ajout de parto','#0f766e',F.date('À ajouter le','date',x.date)+F.text('Quel forum (facultatif)','name',x.name),
 d=>{const v={date:d.date||today(),name:d.name.trim()};if(isNew)st.partners.planned.push({id:uid(),done:'',...v});else Object.assign(x,v);changed('Enregistré');},
 {onDelete:isNew?null:()=>{st.partners.planned=st.partners.planned.filter(y=>y!==x);changed('Supprimé');}});}
function sugDialog(s){const isNew=!s;s=s||{name:'',link:'',note:''};
 dialog(isNew?'＋ Suggestion de partenaire':'Suggestion','#0f766e',F.text('Nom du forum','name',s.name,{req:1})+F.text('Lien','link',s.link)+F.text('Note','note',s.note,{full:1}),
 d=>{if(!d.name.trim())return false;const v={name:d.name.trim(),link:d.link,note:d.note};if(isNew)st.partners.suggestions.push({id:uid(),added:'',refused:false,...v});else Object.assign(s,v);changed('Enregistré');});}

/* ---------- Design ---------- */
PAGE.design=()=>{
 const projs=st.design.filter(p=>!p.archived);let p=st.design.find(x=>x.id===ui.design)||projs[0]||null;
 const tabs='<div class="sub">'+st.design.map(x=>'<button type="button" class="'+(p&&x.id===p.id?'on':'')+'" data-a="dproj" data-o="'+x.id+'">'+esc(x.name)+(x.archived?' 🗄️':'')+'</button>').join('')+'<button type="button" data-a="dprojadd">＋ Projet</button></div>';
 if(!p)return {icon:'🎨',title:'Design',sub:'Ton changement de design, découpé en étapes que TU écris. Chaque étape peut avoir ses petites tâches.',btns:ban('dprojadd','＋ Projet'),body:tabs+'<div class="card"><p class="empty">Crée ton projet (« Nouveau design 2027 »), puis ses étapes.</p></div>'};
 const done=p.steps.filter(s=>s.done).length;let s=p.steps.find(x=>x.id===ui.designStep)||M.currentStep(p)||p.steps[0]||null;
 const stepList=p.steps.map((x,ix)=>'<div class="st2 '+(x.done?'done':'')+(s&&x.id===s.id?' cur':'')+'" data-a="dstep" data-s="'+x.id+'" style="cursor:pointer">'+chk('stepchk',x.done,{k:'design',o:p.id,s:x.id})+'<b>'+esc(x.name)+'</b><span class="r">'+(x.done?'fini '+frs(x.doneAt):x.due?dueTag(x.due,'fin '+frs(x.due)):'')+' '+PT(x.pts)+(x.tasks.length?' <span class="muted">'+x.tasks.filter(y=>y.done).length+'/'+x.tasks.length+'</span>':'')+ICO('stepedit','✏️',{k:'design',o:p.id,s:x.id})+(ix?ICO('stepmove','↑',{k:'design',o:p.id,s:x.id,d:-1}):'')+'</span></div>').join('')||'<p class="empty">Pas encore d’étape.</p>';
 let tasks='<div class="card"><p class="empty">Ajoute une étape à gauche.</p></div>';
 if(s){const all=s.tasks.length&&s.tasks.every(x=>x.done);
  tasks='<div class="card"><h3>✅ Petites tâches de « '+esc(s.name)+' »</h3>'+s.tasks.map(x=>'<div class="row">'+chk('dtask',x.done,{s:s.id,t:x.id})+(x.done?'<s>'+esc(x.text)+'</s>':esc(x.text))+'<span class="r">'+ICO('dtaskdel','🗑',{s:s.id,t:x.id})+'</span></div>').join('')+'<form class="addline" data-f="dtask" data-s="'+s.id+'"><input name="t" placeholder="＋ petite tâche (Entrée)"></form>'
  +(all&&!s.done?'<div class="note">Tout est coché ! '+B('stepdone','Passer l’étape en faite (+'+r2(s.pts)+' pts)',{k:'design',o:p.id,s:s.id},'sm')+'</div>':'')+'<p class="muted">Clic sur une étape à gauche = ses petites tâches ici. Quand tout est coché, l’appli propose de valider l’étape.</p></div>';}
 return {icon:'🎨',title:'Design',sub:'Ton changement de design, découpé en étapes que TU écris. Chaque étape peut avoir ses petites tâches.',btns:ban('stepadd','＋ Étape',{k:'design',o:p.id})+ban('dprojedit','✏️ Projet',{o:p.id}),
  body:tabs+'<div class="g2"><div class="card"><h3 style="font-size:18px">'+esc(p.name)+' · '+done+' / '+p.steps.length+'</h3><div class="bar" style="height:8px;background:#f3e8ff;border-radius:9px;margin-bottom:8px"><i style="display:block;height:100%;width:'+(p.steps.length?Math.round(done/p.steps.length*100):0)+'%;background:#9333ea;border-radius:9px"></i></div>'+stepList+'</div>'+tasks+'</div>'};
};

/* ---------- Idées & sondages ---------- */
PAGE.idees=()=>{
 const cols=M.IDEA_COLS.map(([k,lb])=>{const l=st.ideas.filter(i=>i.col===k);
  return '<div class="col" data-drop="'+k+'"><h4>'+lb+' <small>'+l.length+'</small></h4>'+l.map(i=>'<div class="idea" draggable="true" data-drag="'+i.id+'" data-a="ideaedit" data-i="'+i.id+'" style="'+(k==='faite'?'opacity:.7':'')+'"><b>'+esc(i.title)+'</b><small>'+esc([i.by,i.createdAt&&frs(i.createdAt)].filter(Boolean).join(' · '))+'</small>'+(i.details?'<small>'+esc(i.details.slice(0,90))+(i.details.length>90?'…':'')+'</small>':'')+(k==='sonder'?(i.pollAt?'<small>sondage lancé le '+frs(i.pollAt)+(dayDiff(i.pollAt,today())>=7?' · <span class="dl soon">à clôturer</span>':'')+'</small>':'<div style="margin-top:4px">'+B('poll','Lancé sur Discord',{i:i.id},'sm')+'</div>'):'')+(k==='faite'&&i.doneAt?'<small>faite le '+frs(i.doneAt)+'</small>':'')+'</div>').join('')+'<button type="button" class="btn ghost sm" data-a="ideaadd" data-c="'+k+'">＋ idée</button></div>';}).join('');
 return {icon:'💡',title:'Idées & sondages',sub:'Ta to-do d’idées. Une idée peut devenir un sondage, un sujet de réunion modo, un event ou une étape de design. Glisse une idée pour changer de colonne.',btns:ban('ideaadd','＋ Idée',{c:'idee'}),body:'<div class="kan">'+cols+'</div>'};
};
function ideaDialog(i,col){const isNew=!i;i=i||{title:'',details:'',link:'',col:col||'idee',by:''};
 dialog(isNew?'💡 Nouvelle idée':'Idée','#ca8a04',F.text('Titre','title',i.title,{req:1})+F.text('De qui','by',i.by,{ph:'toi, Ghani…'})+F.area('Détails','details',i.details)+F.text('Lien (facultatif)','link',i.link)+F.sel('Colonne','col',M.IDEA_COLS,i.col)+(isNew?'':F.chk('Ajouter aux nouveautés de la maj quand elle passe en « Faites »','news',false)),
 d=>{if(!d.title.trim())return false;const v={title:d.title.trim(),details:d.details,link:d.link,by:d.by};
  if(isNew){const n={id:uid(),...v,col:'idee',createdAt:today(),pollAt:'',doneAt:''};st.ideas.push(n);setIdeaCol(n,d.col);changed('Idée ajoutée');}
  else{Object.assign(i,v);setIdeaCol(i,d.col,d.news);changed('Enregistré');}
 },{onDelete:isNew?null:()=>{st.ideas=st.ideas.filter(x=>x!==i);changed('Idée supprimée');},extra:isNew?{}:{event:{label:'🎉 En faire un event',run:()=>{closeDlg();eventDialog(null,'event',{name:i.title,desc:i.details,links:i.link});}},design:{label:'🎨 En faire une étape de design',run:()=>{const p=st.design.find(x=>!x.archived);if(!p){toast('Crée d’abord un projet dans Design');return;}p.steps.push({id:uid(),name:i.title,due:'',pts:st.settings.points.designStep,done:false,doneAt:'',tasks:[]});closeDlg();changed('Étape ajoutée au design « '+p.name+' »');}}}});}
function setIdeaCol(i,c,news){if(i.col===c)return;i.col=c;if(c==='faite'){i.doneAt=today();if(news){const mj=M.majFor(st,monthOf(today()),true);mj.news.push({id:uid(),text:i.title,date:today()});}}else i.doneAt='';}

/* ---------- Réunions & events ---------- */
PAGE.agenda=()=>{
 const t=today(),y=ui.year||t.slice(0,4);const R=st.settings.rhythms;
 const items=st.agenda.filter(e=>e.from&&e.from.startsWith(y+'-')).sort((a,b)=>a.from.localeCompare(b.from));
 const missing=M.meetingsMissing(st,y);
 const grid=Array.from({length:12},(_,i)=>{const mm=String(i+1).padStart(2,'0'),mk=y+'-'+mm;const pause=st.settings.summerOff&&(R.pause||[]).includes(i+1);
  const evs=items.filter(e=>e.from.slice(5,7)===mm).map(e=>'<i style="--c:'+(e.kind==='reunion'?'#7c3aed':'#ea580c')+'" data-a="agsel" data-e="'+e.id+'">'+(e.done?'✓ ':'')+esc(e.name)+'</i>').join('');
  const future=mk>=monthOf(t);const meet=future&&missing.includes(i+1)?'<i class="ghost" data-a="agadd" data-kind="reunion" data-d="'+mk+'-15">＋ Réu modo T'+(Math.floor(i/3)+1)+'</i>':'';
  const th=pause?'<i style="--c:#94a3b8">Pause estivale</i>':st.themes[mk]?'<i style="--c:#0891b2" data-a="go" data-p="themes">✓ Thèmes</i>':!future?'':'<i class="ghost" data-a="gothemes" data-m="'+mk+'">Thèmes à choisir</i>';
  return '<div class="'+(mk===monthOf(t)?'now':'')+'"><b>'+M.MONTHS_S[i]+'</b>'+evs+meet+th+'</div>';}).join('');
 const nEv=items.filter(e=>e.kind==='event').length,nRe=items.filter(e=>e.kind==='reunion').length;
 const cards=items.map(e=>'<div class="card" id="ag-'+e.id+'" style="'+(ui.sel.agenda===e.id?'outline:2.5px solid #db2777':'')+'"><h3>'+(e.kind==='reunion'?'👥 ':'🎉 ')+esc(e.name)+' <span class="dl">'+frs(e.from)+(e.to&&e.to!==e.from?' → '+frs(e.to):'')+'</span></h3>'+(e.desc?'<div style="white-space:pre-wrap;font-size:13px;background:#fdf2f8;border-radius:10px;padding:8px 10px;margin-bottom:6px">'+esc(e.desc)+'</div>':'')
  +e.links.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>'<div class="row">🔗 '+(safeUrl(l)?link(l,l.replace(/^https?:\/\//,'').slice(0,50)+' ↗'):esc(l))+'</div>').join('')
  +e.checklist.map(c=>'<div class="row">'+chk('agchk',c.done,{e:e.id,c:c.id})+(c.done?'<s>'+esc(c.text)+'</s>':esc(c.text))+'<span class="r">'+ICO('agchkdel','🗑',{e:e.id,c:c.id})+'</span></div>').join('')+'<form class="addline" data-f="agchk" data-e="'+e.id+'"><input name="t" placeholder="＋ case (Entrée)"></form>'
  +'<div class="row" style="border:0;margin-top:6px">'+(e.done?B('agdone','↩︎ Pas terminé',{e:e.id},'o2 sm'):B('agdone','✅ Terminé'+(e.pts?' (+'+e.pts+' pts)':''),{e:e.id},'sm'))+B('agedit','✏️ Modifier',{e:e.id},'o2 sm')+'</div></div>').join('');
 return {icon:'📅',title:'Réunions & events',sub:'Toute l’année de Pisrale : réunion modo chaque trimestre, '+R.eventsPerYear+' events par an, thèmes chaque mois. Clic sur un bloc = sa fiche.',btns:ban('agadd','＋ Event',{kind:'event'})+ban('agadd','＋ Réunion',{kind:'reunion'}),
  body:'<div class="sub"><button type="button" data-a="year" data-y="'+(+y-1)+'">◀ '+(+y-1)+'</button><button type="button" class="on">'+y+'</button><button type="button" data-a="year" data-y="'+(+y+1)+'">'+(+y+1)+' ▶</button></div><div class="yr">'+grid+'</div>'
  +'<div class="g4" style="margin-top:10px"><div class="stat"><small>Events '+y+'</small><strong>'+nEv+' / '+R.eventsPerYear+'</strong></div><div class="stat"><small>Réunions modo</small><strong>'+nRe+' / '+(R.modoMonths||[]).length+'</strong></div><div class="stat"><small>Thèmes choisis</small><strong>'+Object.keys(st.themes).filter(k=>k.startsWith(y)).length+'</strong></div><div class="stat"><small>Sondages lancés</small><strong>'+st.ideas.filter(i=>i.pollAt&&i.pollAt.startsWith(y)).length+'</strong></div></div>'
  +'<div class="g3" style="margin-top:12px">'+(cards||'<div class="card"><p class="empty">Rien de prévu en '+y+'. « ＋ Event » ou clic sur « ＋ Réu modo » dans le calendrier.</p></div>')+'</div>'};
};
function eventDialog(e,kind,pre){const isNew=!e;kind=e?e.kind:kind||'event';e=e||{name:kind==='reunion'?'Réunion modo':'',from:'',to:'',desc:'',links:'',pts:kind==='reunion'?st.settings.points.meeting:st.settings.points.event,...(pre||{})};
 dialog(isNew?(kind==='reunion'?'＋ Réunion modo':'＋ Nouvel event'):e.name,'#db2777',F.text('Nom','name',e.name,{req:1})+F.num('Points quand c’est terminé','pts',e.pts)+F.date('Du','from',e.from)+F.date('Au','to',e.to)+F.area('Description','desc',e.desc,{rows:4,ph:'Ce que c’est, les règles, les lots…'})+F.area('Liens (un par ligne : sujet, Discord…)','links',e.links,{rows:2})+(isNew?F.area('Checklist (une case par ligne)','checklist',(kind==='reunion'?st.settings.templates.meeting:st.settings.templates.event).join('\n'),{rows:4}):''),
 d=>{if(!d.name.trim()||!d.from){toast('Il faut un nom et une date');return false;}const v={name:d.name.trim(),from:d.from,to:d.to,desc:d.desc,links:d.links,pts:num(d.pts)};
  if(isNew){const n={id:uid(),kind,...v,checklist:String(d.checklist||'').split('\n').map(x=>x.trim()).filter(Boolean).map(x=>({id:uid(),text:x,done:false})),done:false};st.agenda.push(n);ui.sel.agenda=n.id;ui.year=n.from.slice(0,4);changed('Ajouté à l’agenda');}
  else{Object.assign(e,v);changed('Enregistré');}
 },{onDelete:isNew?null:()=>{if(!confirm('Supprimer « '+e.name+' » ?'))return false;st.agenda=st.agenda.filter(x=>x!==e);take('ag:'+e.id);changed('Supprimé');}});}

/* ---------- Barème & modèles ---------- */
const PT_LABELS=[['majItem','Case de la maj cochée'],['majDone','Maj du mois finie'],['tresors','Trésors du mois remplis'],['themes','Thèmes du mois choisis'],['news','News client envoyée'],['relance','Relance (membre ou commande)'],['post','Post d’un membre noté'],['designStep','Étape de design (par défaut)'],['partner','Rappel partenaires fait'],['suggestion','Partenaire ajouté'],['poll','Sondage lancé'],['meeting','Réunion modo (par défaut)'],['event','Event (par défaut)']];
PAGE.bareme=()=>{
 const S=st.settings,R=S.rhythms;
 const types=S.types.map(t=>'<tr><td><input class="inl" style="width:110px" data-ch="tyset" data-t="'+t.id+'" data-f="group" value="'+esc(t.group)+'"></td><td><input class="inl" style="width:100%" data-ch="tyset" data-t="'+t.id+'" data-f="name" value="'+esc(t.name)+'"></td>'+['step','done','forum'].map(f=>'<td><input class="inl" type="number" min="0" step="0.5" style="width:60px" data-ch="tyset" data-t="'+t.id+'" data-f="'+f+'" value="'+t[f]+'"></td>').join('')+'<td>'+ICO('tydel','🗑',{t:t.id})+'</td></tr>').join('');
 const tpl=st.majTemplate.map((s,si)=>'<div class="lab">'+esc(s.name)+(s.news?' (nouveautés du mois)':'')+' '+ICO('tsecedit','✏️',{s:s.id})+(si?ICO('tsecmove','↑',{s:s.id,d:-1}):'')+'</div>'+(s.news?'':s.items.map((i,ix)=>'<div class="ed"><input class="inl" style="flex:1;border-color:#e2e8f0" data-ch="tplitem" data-s="'+s.id+'" data-i="'+i.id+'" value="'+esc(i.text)+'">'+(i.kind?'<span class="muted">('+i.kind+')</span>':'')+(ix?ICO('tplmove','↑',{s:s.id,i:i.id,d:-1}):'')+(ix<s.items.length-1?ICO('tplmove','↓',{s:s.id,i:i.id,d:1}):'')+ICO('tpldel','🗑',{s:s.id,i:i.id})+'</div>').join('')+'<form class="addline" data-f="tplitem" data-s="'+s.id+'"><input name="t" placeholder="＋ case (Entrée)"></form>')).join('');
 const tplArea=(k,l)=>'<label style="display:block;font-size:12.5px;color:#64748b;margin-top:8px">'+l+'<textarea class="inl" style="width:100%;min-height:70px" data-ch="tplother" data-k="'+k+'">'+esc(S.templates[k].join('\n'))+'</textarea></label>';
 const log=st.points.log.slice().reverse().slice(0,80);
 return {icon:'⚙️',title:'Barème & modèles',sub:'Clic sur un nombre ou un nom, tu tapes, c’est enregistré. Les points ici sont PROPOSÉS : chaque commande et chaque étape garde les siens, modifiables sur sa fiche.',btns:ban('import','📥 Importer un fichier')+ban('export','💾 Sauvegarder en fichier'),
  body:'<div class="card"><h3>⭐ Types de commandes (menu du formulaire) et points proposés</h3><div style="overflow-x:auto"><table class="pay"><tr><th>Groupe</th><th>Type</th><th>Par étape (payante)</th><th>Livraison payante</th><th>Gratuite finie</th><th></th></tr>'+types+'</table></div><div style="margin-top:8px">'+B('tyadd','＋ Type de commande',{},'o2 sm')+'</div></div>'
  +'<div class="g2" style="margin-top:12px"><div class="card"><h3>⭐ Le reste des points</h3>'+PT_LABELS.map(([k,l])=>'<div class="row">'+l+'<span class="r"><input class="inl" type="number" min="0" step="0.5" style="width:70px" data-ch="ptset" data-k="'+k+'" value="'+S.points[k]+'"> pts</span></div>').join('')
  +'<div class="lab">Rythmes</div><div class="row">Mois des réunions modo<span class="r"><input class="inl" style="width:110px" data-ch="rhy" data-k="modoMonths" value="'+esc((R.modoMonths||[]).join(', '))+'"></span></div><div class="row">Events par an<span class="r"><input class="inl" type="number" min="0" style="width:70px" data-ch="rhy" data-k="eventsPerYear" value="'+R.eventsPerYear+'"></span></div><div class="row">Max de payantes en même temps<span class="r"><input class="inl" type="number" min="1" style="width:70px" data-ch="rhy" data-k="maxPaid" value="'+R.maxPaid+'"></span></div><div class="row">News client par défaut (jours)<span class="r"><input class="inl" type="number" min="0" style="width:70px" data-ch="rhy" data-k="newsDays" value="'+R.newsDays+'"></span></div><div class="row">Relance suivante après (jours)<span class="r"><input class="inl" type="number" min="1" style="width:70px" data-ch="rhy" data-k="relanceDays" value="'+R.relanceDays+'"></span></div></div>'
  +'<div class="card"><h3>🧩 Modèle de la maj du mois</h3>'+tpl+'<div style="margin-top:8px">'+B('majsection','＋ Section',{m:''},'o2 sm')+'</div><p class="muted">Ça vaut pour les prochains mois. Le mois en cours se modifie sur sa page.</p>'
  +'<div class="lab">Autres modèles (une ligne = une case ou une étape)</div>'+tplArea('paid','💸 Étapes de départ d’une commande payante')+tplArea('arrival','🌱 Arrivée d’un membre')+tplArea('event','🎉 Checklist d’un event')+tplArea('meeting','👥 Checklist d’une réunion modo')+'<div class="lab">💎 Catégories des trésors</div>'+B('tcycles','✏️ Modifier les tours',{},'o2 sm')+'</div></div>'
  +'<div class="card" style="margin-top:12px"><h3>🧾 Points gagnés avec Pisrale : '+M.pointsTotal(st)+' pts au total</h3><div class="pts-log">'+(log.length?log.map(x=>'<div class="row">'+frs(x.date)+' · '+esc(x.label)+'<span class="r">'+(x.pts>0?'+':'')+x.pts+' pts</span></div>').join(''):'<p class="empty">Pas encore de points.</p>')+'</div><p class="muted">Ils sont ajoutés au solde commun de To Do Quest (ligne « ajustement »). Décocher retire les points.</p></div>'};
};
function importData(raw){
 if(!raw||typeof raw!=='object'){toast('Fichier vide');return;}
 const d=M.clean(raw);const n={};const inc=k=>n[k]=(n[k]||0)+1;const same=(a,b)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
 for(const key of ['tresors','themes','majs'])if(raw[key])for(const [m,v] of Object.entries(d[key])){
  if(!st[key][m]){st[key][m]=v;inc(key);}
  else if(key==='tresors'){for(const [sid,e] of Object.entries(v))if(!st.tresors[m][sid]){st.tresors[m][sid]=e;inc(key);}}
  else if(key==='themes'){for(const k of ['insp','reel','illu','code'])if(!st.themes[m][k]&&v[k]){st.themes[m][k]=v[k];inc(key);}}
  else if(key==='majs'){for(const x of v.news)if(!st.majs[m].news.some(y=>same(y.text,x.text))){st.majs[m].news.push(x);inc(key);}}}
 const addList=(key,label)=>{if(!raw[key])return;for(const x of d[key]){if(st[key].some(y=>y.id===x.id||same(y[label],x[label])))continue;st[key].push(x);inc(key);}};
 if(raw.team)for(const x of d.team){const y=st.team.find(m=>same(m.name,x.name));if(!y)continue;let ch=false;
  if(!y.joined&&x.joined){y.joined=x.joined;ch=true;}if(!y.birthday&&x.birthday){y.birthday=x.birthday;ch=true;}if(!y.role&&x.role){y.role=x.role;ch=true;}
  if(x.notes&&!y.notes.includes(x.notes)){y.notes=(y.notes?y.notes+'\n':'')+x.notes;ch=true;}if(x.left&&!y.left){y.left=true;ch=true;}if(ch)n.teamUpd=(n.teamUpd||0)+1;}
 addList('team','name');addList('ideas','title');addList('agenda','name');addList('design','name');addList('paid','name');addList('forum','title');addList('themeIdeas','text');
 if(raw.partners){for(const x of d.partners.suggestions)if(!st.partners.suggestions.some(y=>same(y.name,x.name))){st.partners.suggestions.push(x);inc('partners');}if(d.partners.notion&&!st.partners.notion)st.partners.notion=d.partners.notion;}
 const L={tresors:'trésors',themes:'thèmes',majs:'maj',team:'membres',ideas:'idées',agenda:'events',design:'projets design',paid:'payantes',forum:'commandes',themeIdeas:'idées de thème',partners:'partenaires',teamUpd:'membres complétés'};
 const txt=Object.entries(n).map(([k,v])=>v+' '+L[k]).join(', ');
 changed(txt?'Importé : '+txt:'Rien de nouveau à importer (tout y était déjà)');
}
function cyclesDialog(){
 dialog('✏️ Les tours des trésors cachés','#7c3aed',st.settings.sections.map((s,i)=>F.text('Section '+(i+1),'n_'+s.id,s.name)+F.chk('Dans l’ordre (comme Codes) : on prend la suivante de la liste','o_'+s.id,s.ordered)+F.area('Catégories de « '+s.name+' » (une par ligne, dans l’ordre)','c_'+s.id,s.cats.join('\n'),{rows:4})).join('')+F.text('＋ Nouvelle section (nom)','newsec','',{ph:'laisser vide si rien'})+F.note('Pour retirer une section, vide son nom.'),
 d=>{st.settings.sections=st.settings.sections.map(s=>({...s,name:str(d['n_'+s.id],60),ordered:!!d['o_'+s.id],cats:String(d['c_'+s.id]||'').split('\n').map(x=>x.trim()).filter(Boolean)})).filter(s=>s.name);
  if(d.newsec.trim())st.settings.sections.push({id:uid(),name:d.newsec.trim(),ordered:false,cats:[]});changed('Tours enregistrés');},{n:1});
}
function tresorCell(m,secId){
 const s=st.settings.sections.find(x=>x.id===secId);const isNew=!m;const e=(m&&st.tresors[m]&&st.tresors[m][secId])||{};
 dialog(isNew?'＋ Mois passé':'Trésor · '+s.name+' · '+monthLabel(m),'#7c3aed',(isNew?F.month('Mois','month',prevMonth(Object.keys(st.tresors).sort()[0]||monthOf(today())))+st.settings.sections.map(x=>F.text(x.name+' : catégorie','c_'+x.id,'',{list:'cats_'+x.id})+'<datalist id="cats_'+x.id+'">'+x.cats.map(c=>'<option value="'+esc(c)+'">').join('')+'</datalist>'+F.text(x.name+' : sujet','t_'+x.id,'')).join(''):F.text('Catégorie','cat',e.cat,{list:'cats'})+'<datalist id="cats">'+s.cats.map(c=>'<option value="'+esc(c)+'">').join('')+'</datalist>'+F.text('Sujet','title',e.title)+F.text('Lien','link',e.link,{full:1})),
 d=>{if(isNew){if(!d.month)return false;const o=st.tresors[d.month]=st.tresors[d.month]||{};st.settings.sections.forEach(x=>{if(d['c_'+x.id].trim())o[x.id]={cat:d['c_'+x.id].trim(),title:d['t_'+x.id].trim(),link:''};});changed('Mois ajouté');return;}
  const o=st.tresors[m]=st.tresors[m]||{};if(!d.cat.trim())delete o[secId];else o[secId]={cat:d.cat.trim(),title:d.title.trim(),link:d.link.trim()};if(!Object.keys(o).length)delete st.tresors[m];checkTresors(m);changed('Enregistré');},{n:isNew?2:1});
}
function checkTresors(m){const o=st.tresors[m]||{};if(st.settings.sections.every(s=>o[s.id]&&o[s.id].title))give('tresors:'+m,'Trésors de '+monthLabel(m),st.settings.points.tresors);}
function checkThemes(m){const t=st.themes[m]||{};if(t.insp&&t.reel&&t.illu&&t.code)give('themes:'+m,'Thèmes de '+monthLabel(m),st.settings.points.themes);}
function newMonthDialog(){
 const cur=monthOf(today());const filled=Object.keys(st.tresors).sort();let m=cur;
 if(st.tresors[cur]&&Object.keys(st.tresors[cur]).length)m=nextMonth(cur);
 dialog('🗓️ '+monthLabel(m)+' : choisis les catégories','#7c3aed',st.settings.sections.map(s=>{const cs=M.cycleState(st,s,m);
  return F.sel(s.name+(s.ordered?' (suivante de ta liste)':' · tour '+cs.used.size+'/'+s.cats.length),'c_'+s.id,s.cats.map(c=>[c,c+(c===cs.proposal?' ★ proposé':cs.used.has(c)?' (déjà fait ce tour, '+monthLabel(cs.used.get(c),true)+')':'')]),cs.proposal);}).join('')+F.note('★ = pas encore fait dans le tour en cours, et le plus ancien. Après « Valider », tu tapes le sujet et le lien de chacun.'),
 d=>{const o=st.tresors[m]=st.tresors[m]||{};st.settings.sections.forEach(s=>{if(d['c_'+s.id])o[s.id]={...(o[s.id]||{title:'',link:''}),cat:d['c_'+s.id]};});ui.tmonth=m;changed('Catégories de '+monthLabel(m)+' choisies');},{ok:'Valider → écrire les sujets'});
 void filled;
}

/* ---------- Actions (clics) ---------- */
const findMaj=ds=>{const mj=st.majs[ds.m];const s=mj&&mj.sections.find(x=>x.id===ds.s);const i=s&&s.items.find(x=>x.id===ds.i);return {mj,s,i};};
const mem=id=>st.team.find(m=>m.id===id);
const A={
 dlgclose:closeDlg,
 dlgdel:()=>{if(dlgDelete&&dlgDelete()!==false)closeDlg();},
 dlgextra:ds=>{const x=dlgExtra[ds.k];if(x)x.run();},
 go:ds=>nav(ds.p),
 gothemes:ds=>{ui.thmonth=ds.m;nav('themes');},
 addnews:()=>{const m=monthOf(today());dialog('＋ Nouveauté pour la maj de '+monthLabel(m),'#be185d',F.text('Nouveauté','t','',{req:1,full:1}),d=>{if(!d.t.trim())return false;M.majFor(st,m,true).news.push({id:uid(),text:d.t.trim(),date:today()});changed('Nouveauté notée');},{n:1});},
 addpaid:()=>paidDialog(null),addforum:()=>forumDialog(null),
 /* Maj */
 majmonth:ds=>{ui.month=ds.m;render();},
 majcreate:ds=>{M.majFor(st,ds.m,true);changed('Maj de '+monthLabel(ds.m)+' créée');},
 majchk:ds=>{const {i}=findMaj(ds);if(!i)return;i.done=!i.done;const k='maj:'+ds.m+':'+i.id;if(i.done)give(k,'Maj '+monthLabel(ds.m,true)+' : '+i.text,st.settings.points.majItem);else take(k);changed();},
 majitem:ds=>{const {s,i}=findMaj(ds);if(!i)return;const tp=st.majTemplate.find(x=>x.name===s.name);const ti=tp&&tp.items.find(x=>x.text===i.text);
  dialog('Case de la maj','#be185d',F.text('Texte','text',i.text,{req:1,full:1})+F.text('Lien ou valeur de ce mois (ex. lien de l’icône)','link',i.link,{full:1})+(ti?F.chk('Renommer aussi dans le modèle (les prochains mois)','tpl',false):''),d=>{if(!d.text.trim())return false;if(d.tpl&&ti)ti.text=d.text.trim();i.text=d.text.trim();i.link=d.link.trim();changed('Enregistré');},{n:1});},
 majmove:ds=>{const {s,i}=findMaj(ds);if(!i)return;const a=s.items.indexOf(i),b=a+num(ds.d);if(b<0||b>=s.items.length)return;s.items.splice(a,1);s.items.splice(b,0,i);changed();},
 majdel:ds=>{const {s,i}=findMaj(ds);if(!i)return;const tp=st.majTemplate.find(x=>x.name===s.name);const ti=tp&&tp.items.find(x=>x.text===i.text);
  dialog('Retirer « '+i.text+' » ?','#be185d',F.chk('Retirer aussi du modèle (plus jamais dans les prochains mois)','tpl',false),d=>{s.items=s.items.filter(x=>x!==i);take('maj:'+ds.m+':'+i.id);if(d.tpl&&ti)tp.items=tp.items.filter(x=>x!==ti);changed('Case retirée');},{n:1,ok:'Retirer'});},
 majadd:ds=>{const {mj}=findMaj(ds);const s=mj&&mj.sections.find(x=>x.id===ds.s);if(!s)return;
  dialog('＋ Nouvelle case dans « '+s.name+' »','#be185d',F.text('Texte','text','',{req:1,full:1})+F.text('Lien (facultatif)','link','',{full:1})+F.sel('Garder','keep',[['tpl','Tous les mois (ajoutée au modèle)'],['once','Ce mois seulement']],'tpl',{full:1}),
  d=>{if(!d.text.trim())return false;s.items.push({id:uid(),text:d.text.trim(),kind:'',link:d.link.trim(),done:false});if(d.keep==='tpl'){const tp=st.majTemplate.find(x=>x.name===s.name);if(tp)tp.items.push({id:uid(),text:d.text.trim(),kind:'',link:'',done:false});}changed('Case ajoutée');},{n:1});},
 majsection:ds=>{dialog('＋ Section','#be185d',F.text('Nom (ex. VÉRIFIER)','name','',{req:1})+F.sel('Puce','bullet',[['-','- tiret'],['*','* étoile']],'*')+(ds.m?F.chk('Aussi dans le modèle','tpl',true):''),d=>{if(!d.name.trim())return false;const sec={id:uid(),name:d.name.trim(),bullet:d.bullet,news:false,items:[]};if(!ds.m||d.tpl)st.majTemplate.push({...sec,items:[]});if(ds.m){const mj=M.majFor(st,ds.m,true);mj.sections.push(sec);}changed('Section ajoutée');},{n:2});},
 majdone:ds=>{const mj=st.majs[ds.m];if(!mj)return;mj.done=!mj.done;if(mj.done)give('majdone:'+ds.m,'Maj de '+monthLabel(ds.m)+' finie',st.settings.points.majDone);else take('majdone:'+ds.m);changed(mj.done?'Bravo, maj finie !':'Maj rouverte');},
 newsedit:ds=>{const mj=st.majs[ds.m];const n=mj&&mj.news.find(x=>x.id===ds.n);if(!n)return;dialog('Nouveauté','#be185d',F.text('Texte','t',n.text,{req:1,full:1}),d=>{n.text=d.t.trim()||n.text;changed();},{n:1});},
 newsdel:ds=>{const mj=st.majs[ds.m];if(!mj)return;mj.news=mj.news.filter(x=>x.id!==ds.n);changed();},
 copy:ds=>copyText(M.majMessage(st,ds.m||monthOf(today()))),
 copytres:ds=>copyText(['* Modifier les trésors cachés',...M.tresorLines(st,ds.m)].join('\n')),
 /* Trésors */
 tmonth:ds=>{ui.tmonth=ds.m;render();},
 tpick:ds=>{const o=st.tresors[ds.m]=st.tresors[ds.m]||{};o[ds.s]={...(o[ds.s]||{title:'',link:''}),cat:ds.c};changed();},
 tnew:newMonthDialog,tcycles:cyclesDialog,
 tcell:ds=>tresorCell(ds.m,ds.s),thist:()=>tresorCell(null,null),
 /* Thèmes */
 thmonth:ds=>{ui.thmonth=ds.m;render();},
 thuse:ds=>{(st.themes[ds.m]=st.themes[ds.m]||{insp:'',reel:'',illu:'',code:''})[ds.k]=ds.v;checkThemes(ds.m);changed();},
 thidea:ds=>{const i=st.themeIdeas.find(x=>x.id===ds.i);if(!i)return;(st.themes[ds.m]=st.themes[ds.m]||{insp:'',reel:'',illu:'',code:''})[i.kind]=i.text;i.usedIn=ds.m;checkThemes(ds.m);changed();},
 thideaadd:ds=>themeIdeaDialog(null,ds.k),
 thideaedit:ds=>themeIdeaDialog(st.themeIdeas.find(x=>x.id===ds.i)),
 /* Payantes */
 paidtab:ds=>{ui.paidTab=ds.t;render();},
 paidsel:ds=>{ui.sel.payantes=ds.o;render();},
 paidedit:ds=>paidDialog(st.paid.find(o=>o.id===ds.o)),
 paidpay:ds=>{const o=st.paid.find(x=>x.id===ds.o);if(!o)return;o[ds.f]=!o[ds.f];changed();},
 paidstatus:ds=>{const o=st.paid.find(x=>x.id===ds.o);if(!o)return;setPaidStatus(o,ds.t);ui.paidTab=ds.t;ui.sel.payantes=o.id;changed(ds.t==='livree'?'Livrée, bravo !':'');},
 news:ds=>{const o=st.paid.find(x=>x.id===ds.o);if(!o)return;const t=today();if(!o.news.includes(t))o.news.push(t);give('news:'+o.id+':'+t,'News à '+(o.client||o.name),st.settings.points.news);changed('News notée');},
 /* Étapes */
 stepchk:ds=>{const o=stepOwner(ds);const s=o&&o.steps.find(x=>x.id===ds.s);if(s)setStep(ds,!s.done);},
 stepdone:ds=>setStep(ds,true),
 stepadd:ds=>stepDialog(ds,null),
 stepedit:ds=>{const o=stepOwner(ds);stepDialog(ds,o&&o.steps.find(x=>x.id===ds.s));},
 stepmove:ds=>{const o=stepOwner(ds);if(!o)return;const s=o.steps.find(x=>x.id===ds.s),a=o.steps.indexOf(s),b=a+num(ds.d);if(b<0)return;o.steps.splice(a,1);o.steps.splice(b,0,s);changed();},
 /* Forum */
 forumf:ds=>{ui.forumF=ds.f;render();},forumv:ds=>{ui.forumV=ds.f;render();},forumset:ds=>{const o=st.forum.find(x=>x.id===ds.o);if(!o)return;setForumStatus(o,ds.t);changed(ds.t==='terminee'?'Terminée ✓':ds.t==='archivee'?'Archivée':'Remise en cours');},
 forumedit:ds=>forumDialog(st.forum.find(o=>o.id===ds.o)),
 relforum:ds=>{const o=st.forum.find(x=>x.id===ds.o);if(!o)return;const t=today();give('relf:'+o.id+':'+t,'Relance : '+o.title,st.settings.points.relance);o.relance=dateAdd(t,st.settings.rhythms.relanceDays);changed('Relance notée · prochaine le '+frs(o.relance));},
 /* Équipe */
 teamf:ds=>{ui.teamF=ds.f;ui.teamLeft=false;render();},teamleft:()=>{ui.teamLeft=!ui.teamLeft;render();},
 teamsel:ds=>{ui.sel.equipe=ds.m;render();const f=$('#fiche');if(f)f.scrollIntoView({behavior:'smooth',block:'start'});},
 memberadd:()=>memberDialog(null),memberedit:ds=>memberDialog(mem(ds.m)),
 postadd:ds=>{const m=mem(ds.m);if(m)postDialog(m,null);},
 postedit:ds=>{const m=mem(ds.m);if(m)postDialog(m,m.posts.find(p=>p.id===ds.p));},
 postdel:ds=>{const m=mem(ds.m);if(!m)return;m.posts=m.posts.filter(p=>p.id!==ds.p);changed();},
 relmember:ds=>{const m=mem(ds.m);if(!m)return;const t=today();if(!m.relances.includes(t))m.relances.push(t);give('relm:'+m.id+':'+t,'Relance de '+m.name,st.settings.points.relance);changed('Relance notée');},
 reldel:ds=>{const m=mem(ds.m);if(!m)return;m.relances=m.relances.filter(r=>r!==ds.r);take('relm:'+m.id+':'+ds.r);changed();},
 arrchk:ds=>{const m=mem(ds.m);const c=m&&m.arrival.find(x=>x.id===ds.c);if(c){c.done=!c.done;changed();}},
 /* Partenaires */
 remadd:()=>remDialog(null),remedit:ds=>remDialog(st.partners.reminders.find(r=>r.id===ds.r)),
 remdone:ds=>{const r=st.partners.reminders.find(x=>x.id===ds.r);if(!r)return;const t=today();r.log.push(t);give('rem:'+r.id+':'+t,r.text,st.settings.points.partner);r.next=M.skipPause(st,M.nextEvery(t,r.every),r);changed('Fait · prochaine fois le '+frs(r.next));},
 sugadd2:()=>sugDialog(null),pladd:()=>planDialog(null),pledit:ds=>planDialog(st.partners.planned.find(x=>x.id===ds.s)),
 pldone:ds=>{const x=st.partners.planned.find(y=>y.id===ds.s);if(!x)return;x.done=today();give('plan:'+x.id,'Parto ajouté'+(x.name?' : '+x.name:''),st.settings.points.partner);changed('Ajouté ✓');},
 plback:ds=>{const x=st.partners.planned.find(y=>y.id===ds.s);if(!x)return;x.done='';take('plan:'+x.id);changed();},
 pldel:ds=>{st.partners.planned=st.partners.planned.filter(y=>y.id!==ds.s);changed('Supprimé');},sugedit:ds=>sugDialog(st.partners.suggestions.find(s=>s.id===ds.s)),
 sugdel:ds=>{st.partners.suggestions=st.partners.suggestions.filter(s=>s.id!==ds.s);changed();},
 sugadd:ds=>{const s=st.partners.suggestions.find(x=>x.id===ds.s);if(!s)return;s.added=today();give('sug:'+s.id,'Partenaire ajouté : '+s.name,st.settings.points.suggestion);changed('Ajouté ✓');},
 sugno:ds=>{const s=st.partners.suggestions.find(x=>x.id===ds.s);if(s){s.refused=true;changed();}},
 sugback:ds=>{const s=st.partners.suggestions.find(x=>x.id===ds.s);if(s){s.refused=false;s.added='';take('sug:'+s.id);changed();}},
 notion:()=>dialog('Lien de ta fiche Notion des partenaires','#0f766e',F.text('Lien','l',st.partners.notion,{full:1}),d=>{st.partners.notion=d.l.trim();changed();},{n:1}),
 /* Design */
 dproj:ds=>{ui.design=ds.o;ui.designStep='';render();},
 dprojadd:()=>dialog('＋ Projet de design','#9333ea',F.text('Nom','name','Nouveau design '+(+today().slice(0,4)+1),{req:1,full:1})+F.area('Étapes (une par ligne, date facultative après | )','steps','',{rows:5}),d=>{if(!d.name.trim())return false;const p={id:uid(),name:d.name.trim(),archived:false,steps:stepsFromText(d.steps,st.settings.points.designStep)};st.design.push(p);ui.design=p.id;changed('Projet créé');},{n:1}),
 dprojedit:ds=>{const p=st.design.find(x=>x.id===ds.o);if(!p)return;dialog('Projet de design','#9333ea',F.text('Nom','name',p.name,{req:1,full:1})+F.chk('Rangé (fini ou abandonné)','arch',p.archived),d=>{p.name=d.name.trim()||p.name;p.archived=!!d.arch;changed();},{n:1,onDelete:()=>{if(!confirm('Supprimer le projet « '+p.name+' » ?'))return false;st.design=st.design.filter(x=>x!==p);changed();}});},
 dstep:ds=>{ui.designStep=ds.s;render();},
 dtask:ds=>{const p=st.design.find(x=>x.id===ui.design)||st.design.find(x=>!x.archived);const s=p&&p.steps.find(x=>x.id===ds.s);const t=s&&s.tasks.find(x=>x.id===ds.t);if(t){t.done=!t.done;changed();}},
 dtaskdel:ds=>{const p=st.design.find(x=>x.steps.some(s=>s.id===ds.s));const s=p&&p.steps.find(x=>x.id===ds.s);if(s){s.tasks=s.tasks.filter(x=>x.id!==ds.t);changed();}},
 /* Idées */
 ideaadd:ds=>ideaDialog(null,ds.c),ideaedit:ds=>ideaDialog(st.ideas.find(i=>i.id===ds.i)),
 poll:ds=>{const i=st.ideas.find(x=>x.id===ds.i);if(!i)return;i.pollAt=today();give('poll:'+i.id,'Sondage : '+i.title,st.settings.points.poll);changed('Sondage noté');},
 /* Agenda */
 year:ds=>{ui.year=ds.y;render();},
 agadd:ds=>eventDialog(null,ds.kind,ds.d?{from:ds.d}:null),
 agsel:ds=>{ui.sel.agenda=ds.e;render();const c=$('#ag-'+ds.e);if(c)c.scrollIntoView({behavior:'smooth',block:'center'});},
 agedit:ds=>eventDialog(st.agenda.find(e=>e.id===ds.e)),
 agchk:ds=>{const e=st.agenda.find(x=>x.id===ds.e);const c=e&&e.checklist.find(x=>x.id===ds.c);if(c){c.done=!c.done;changed();}},
 agchkdel:ds=>{const e=st.agenda.find(x=>x.id===ds.e);if(e){e.checklist=e.checklist.filter(x=>x.id!==ds.c);changed();}},
 agdone:ds=>{const e=st.agenda.find(x=>x.id===ds.e);if(!e)return;e.done=!e.done;if(e.done)give('ag:'+e.id,e.name,e.pts);else take('ag:'+e.id);changed();},
 /* Barème */
 import:()=>{const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=()=>{const f=i.files[0];if(!f)return;f.text().then(t=>{let raw;try{raw=JSON.parse(t);}catch(e){toast('Fichier illisible');return;}importData(raw);});};i.click();},
 export:()=>{const b=new Blob([JSON.stringify(out(),null,1)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='pisrale-quest-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);},
 tyadd:()=>{st.settings.types.push({id:uid(),group:'Autres',name:'Nouveau type',step:3,done:5,forum:3});changed();},
 tydel:ds=>{const t=st.settings.types.find(x=>x.id===ds.t);if(t&&confirm('Retirer le type « '+t.name+' » ? (Les commandes déjà faites gardent leurs points.)')){st.settings.types=st.settings.types.filter(x=>x!==t);changed();}},
 summer:()=>{st.settings.summerOff=!st.settings.summerOff;changed();},
 tsecedit:ds=>{const s=st.majTemplate.find(x=>x.id===ds.s);if(!s)return;dialog('Section du modèle','#be185d',F.text('Nom','name',s.name,{req:1})+(s.news?'':F.sel('Puce','bullet',[['-','- tiret'],['*','* étoile']],s.bullet)),d=>{s.name=d.name.trim()||s.name;if(d.bullet)s.bullet=d.bullet;changed();},{n:2,onDelete:s.news?null:()=>{if(!confirm('Retirer la section « '+s.name+' » du modèle ?'))return false;st.majTemplate=st.majTemplate.filter(x=>x!==s);changed();}});},
 tsecmove:ds=>{const l=st.majTemplate,s=l.find(x=>x.id===ds.s),a=l.indexOf(s),b=a+num(ds.d);if(b<0)return;l.splice(a,1);l.splice(b,0,s);changed();},
 tplmove:ds=>{const s=st.majTemplate.find(x=>x.id===ds.s);const i=s&&s.items.find(x=>x.id===ds.i);if(!i)return;const a=s.items.indexOf(i),b=a+num(ds.d);if(b<0||b>=s.items.length)return;s.items.splice(a,1);s.items.splice(b,0,i);changed();},
 tpldel:ds=>{const s=st.majTemplate.find(x=>x.id===ds.s);if(s){s.items=s.items.filter(x=>x.id!==ds.i);changed();}},
};
function stepDialog(ds,s){const o=stepOwner(ds);if(!o)return;const isNew=!s;const ty=ds.k!=='design'&&M.typeOf(st,o.typeId);
 s=s||{name:'',due:'',pts:ds.k==='design'?st.settings.points.designStep:ty?ty.step:0};
 dialog(isNew?'＋ Étape':'Étape','#16a34a',F.text('Nom','name',s.name,{req:1,ph:'QEEL HTML'})+F.date('Fin prévue','due',s.due)+F.num('Points','pts',s.pts),
 d=>{if(!d.name.trim())return false;if(isNew){const n={id:uid(),name:d.name.trim(),due:d.due,pts:num(d.pts),done:false,doneAt:'',tasks:[]};o.steps.push(n);if(ds.k==='design')ui.designStep=n.id;}else{Object.assign(s,{name:d.name.trim(),due:d.due,pts:num(d.pts)});}changed('Étape enregistrée');},
 {n:3,onDelete:isNew?null:()=>{o.steps=o.steps.filter(x=>x!==s);take(stepKey(ds,s));changed('Étape supprimée');}});}
function themeIdeaDialog(i,kind){const isNew=!i;i=i||{text:'',kind:kind||'insp',note:''};
 dialog(isNew?'＋ Idée de thème':'Idée de thème','#0891b2',F.text('Idée','text',i.text,{req:1})+F.sel('Pour','kind',TH,i.kind)+F.area('Note','note',i.note,{rows:2,ph:'références, palette…'})+(isNew?'':F.chk('Pas encore utilisée (la remettre dans la réserve)','unuse',!i.usedIn)),
 d=>{if(!d.text.trim())return false;const v={text:d.text.trim(),kind:d.kind,note:d.note};if(isNew)st.themeIdeas.push({id:uid(),usedIn:'',...v});else{Object.assign(i,v);if(d.unuse)i.usedIn='';}changed('Idée enregistrée');},
 {onDelete:isNew?null:()=>{st.themeIdeas=st.themeIdeas.filter(x=>x!==i);changed();}});}
function copyText(t){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Copié ✓'),()=>{const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');toast('Copié ✓');}catch(e){toast('Copie impossible');}ta.remove();});}

/* ---------- Saisies (change) ---------- */
const CH={
 tcat:(el,ds)=>{const o=st.tresors[ds.m]=st.tresors[ds.m]||{};if(!el.value){delete o[ds.s];}else o[ds.s]={...(o[ds.s]||{title:'',link:''}),cat:el.value};changed();},
 ttitle:(el,ds)=>{const o=st.tresors[ds.m]=st.tresors[ds.m]||{};if(!o[ds.s]){toast('Choisis d’abord la catégorie');return;}o[ds.s].title=el.value.trim();checkTresors(ds.m);changed();},
 tlink:(el,ds)=>{const o=st.tresors[ds.m]=st.tresors[ds.m]||{};if(!o[ds.s]){toast('Choisis d’abord la catégorie');return;}o[ds.s].link=el.value.trim();changed();},
 theme:(el,ds)=>{(st.themes[ds.m]=st.themes[ds.m]||{insp:'',reel:'',illu:'',code:''})[ds.k]=el.value.trim();checkThemes(ds.m);changed();},
 paidnotes:(el,ds)=>{const o=st.paid.find(x=>x.id===ds.o);if(o){o.notes=el.value;changed();}},
 membernotes:(el,ds)=>{const m=mem(ds.m);if(m){m.notes=el.value;changed();}},
 forumcreator:el=>{ui.forumF=el.value?'c:'+el.value:'all';render();},
 tyset:(el,ds)=>{const t=st.settings.types.find(x=>x.id===ds.t);if(!t)return;t[ds.f]=['step','done','forum'].includes(ds.f)?Math.max(0,num(el.value)):el.value.trim()||t[ds.f];changed();},
 ptset:(el,ds)=>{st.settings.points[ds.k]=Math.max(0,num(el.value));changed();},
 rhy:(el,ds)=>{const R=st.settings.rhythms;if(ds.k==='modoMonths'||ds.k==='pause')R[ds.k]=el.value.split(/[ ,;]+/).map(Number).filter(n=>n>=1&&n<=12);else R[ds.k]=Math.max(ds.k==='maxPaid'||ds.k==='relanceDays'?1:0,Math.floor(num(el.value)));changed();},
 tplitem:(el,ds)=>{const s=st.majTemplate.find(x=>x.id===ds.s);const i=s&&s.items.find(x=>x.id===ds.i);if(i&&el.value.trim()){i.text=el.value.trim();changed();}},
 tplother:(el,ds)=>{st.settings.templates[ds.k]=el.value.split('\n').map(x=>x.trim()).filter(Boolean);changed();},
};
const FORMS={
 news:(v,ds)=>{M.majFor(st,ds.m,true).news.push({id:uid(),text:v,date:today()});changed('Nouveauté notée');},
 arrival:(v,ds)=>{const m=mem(ds.m);if(m){m.arrival.push({id:uid(),text:v,done:false});changed();}},
 dtask:(v,ds)=>{const p=st.design.find(x=>x.steps.some(s=>s.id===ds.s));const s=p&&p.steps.find(x=>x.id===ds.s);if(s){s.tasks.push({id:uid(),text:v,done:false});changed();}},
 agchk:(v,ds)=>{const e=st.agenda.find(x=>x.id===ds.e);if(e){e.checklist.push({id:uid(),text:v,done:false});changed();}},
 tplitem:(v,ds)=>{const s=st.majTemplate.find(x=>x.id===ds.s);if(s){s.items.push({id:uid(),text:v,kind:'',link:'',done:false});changed('Case ajoutée au modèle');}},
};
document.addEventListener('click',e=>{
 const t=e.target;
 if(t.id==='demo'){startDemo();return;}
 if(t.closest('[data-stop]'))return;
 const a=t.closest('[data-a]');
 if(a){e.preventDefault();e.stopPropagation();const f=A[a.dataset.a];if(f)f({...a.dataset},a);return;}
 const g=t.closest('[data-go]');if(g){nav(g.dataset.go);return;}
 if(t.id==='overlay')closeDlg();
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('#overlay').classList.contains('on'))closeDlg();
 if((e.key==='Enter'||e.key===' ')&&e.target.matches('.chk')){e.preventDefault();e.target.click();}
});
document.addEventListener('change',e=>{const el=e.target.closest('[data-ch]');if(!el)return;const f=CH[el.dataset.ch];if(f){const ds={...el.dataset};setTimeout(()=>f(el,ds),0);}});
document.addEventListener('submit',e=>{
 const form=e.target;e.preventDefault();
 if(form.id==='dlgf'){const d=formData(form);if(dlgSubmit&&dlgSubmit(d)===false)return;closeDlg();return;}
 const f=FORMS[form.dataset.f];const inp=form.querySelector('input');const v=inp&&inp.value.trim();if(f&&v){f(v,{...form.dataset});const again=document.querySelector('form[data-f="'+form.dataset.f+'"]'+(form.dataset.s?'[data-s="'+form.dataset.s+'"]':'')+(form.dataset.e?'[data-e="'+form.dataset.e+'"]':'')+' input');if(again)again.focus();}
});
/* Glisser-déposer (commandes du forum, idées) */
let dragId='';
document.addEventListener('dragstart',e=>{const c=e.target.closest&&e.target.closest('[data-drag]');if(!c)return;dragId=c.dataset.drag;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',dragId);}catch(x){}});
document.addEventListener('dragover',e=>{const c=e.target.closest&&e.target.closest('[data-drop]');if(dragId&&c){e.preventDefault();document.querySelectorAll('.col.over').forEach(x=>x!==c&&x.classList.remove('over'));c.classList.add('over');}});
document.addEventListener('drop',e=>{const c=e.target.closest&&e.target.closest('[data-drop]');if(!c||!dragId)return;e.preventDefault();const col=c.dataset.drop;
 if(ui.page==='forum'){const o=st.forum.find(x=>x.id===dragId);if(o){setForumStatus(o,col);changed();}}
 if(ui.page==='idees'){const i=st.ideas.find(x=>x.id===dragId);if(i){setIdeaCol(i,col);changed();}}
 dragId='';});
document.addEventListener('dragend',()=>{dragId='';document.querySelectorAll('.col.over').forEach(x=>x.classList.remove('over'));});

/* ---------- Navigation ---------- */
function nav(go){const [p,id]=String(go||'home').split(':');if(location.hash!=='#'+p)history.pushState(null,'','#'+p);openPage(p,id);}
function openPage(p,id){
 ui.page=PAGE[p]?p:'home';
 if(id){if(p==='payantes'){const o=st.paid.find(x=>x.id===id);if(o){ui.paidTab=o.status;ui.sel.payantes=id;}}
  if(p==='equipe'){ui.sel.equipe=id;ui.teamLeft=false;ui.teamF='all';}
  if(p==='agenda'){ui.sel.agenda=id;const e=st.agenda.find(x=>x.id===id);if(e)ui.year=e.from.slice(0,4);}}
 render();window.scrollTo(0,0);
 if(id&&p==='forum'){const o=st.forum.find(x=>x.id===id);if(o)forumDialog(o);}
 if(id&&p==='equipe'){const f=$('#fiche');if(f)f.scrollIntoView({block:'start'});}
 if(id&&p==='agenda'){const c=$('#ag-'+id);if(c)c.scrollIntoView({block:'center'});}
}
window.addEventListener('popstate',()=>openPage(location.hash.slice(1).split(':')[0]||'home'));
window.addEventListener('hashchange',()=>openPage(location.hash.slice(1).split(':')[0]||'home'));

/* ---------- Démo ---------- */
function startDemo(){
 demo=true;user=null;const t=today(),d=n=>dateAdd(t,n),cur=monthOf(t),pm=prevMonth(cur),ppm=prevMonth(pm);
 const s=(name,due,pts,done)=>({id:uid(),name,due,pts,done:!!done,doneAt:done?d(-5):'',tasks:[]});
 const base=M.clean({});
 const ty=n=>(base.settings.types.find(x=>x.name===n)||{}).id||'';
 const team=[{id:'m1',name:'(A\'é)',role:'Modo',joined:'2022-03-10',birthday:'04-14',basePosts:6,lastPost:'2026-11-02'},{id:'m2',name:'Ghani',role:'Modo',joined:'2023-06-01',birthday:d(1).slice(5),basePosts:3,lastPost:'2026-09-30'},{id:'m3',name:'Lune',role:'Créa graphisme',joined:monthOfAdd(t,-6),birthday:'03-08'},{id:'m4',name:'Nova',role:'Créa code',joined:'2025-04-02',basePosts:4,lastPost:'2026-10-15'}];
 function monthOfAdd(x,n){return M.monthAdd(x,n);}
 st=M.clean({...base,
  majs:{[pm]:{done:true,news:[],sections:M.clean({}).majTemplate.map(x=>({...x,items:x.items.map(i=>({...i,done:true}))}))}},
  tresors:{[ppm]:{illu:{cat:'Gifs',title:'A Plague Tale'},mod:{cat:'Crackships',title:'Adelaïde Kane x Chris Evans'},hist:{cat:'Gifs',title:'Nina Dobrev'},sfff:{cat:'Premades',title:'Reine des vampires'},div:{cat:'Premades',title:'Fleuri'},code:{cat:'Spéciales',title:'Planning'}},[pm]:{illu:{cat:'Moodboards',title:'Magilumière'},mod:{cat:'Moodboards',title:'Neil Newbon'},hist:{cat:'Avatars',title:'Bridget Regan'},sfff:{cat:'Icons',title:'Maléfique'},div:{cat:'Moodboards',title:'Circus'},code:{cat:'Template',title:'QEEL'}}},
  themes:{[pm]:{insp:'Infernal',reel:'Moodboards',illu:'Icons',code:'Fiche de pres'}},
  themeIdeas:[{text:'Art nouveau',kind:'insp'},{text:'Pirates',kind:'insp'},{text:'Crackships',kind:'reel'}],
  paid:[{id:'p1',name:'Kit complet',client:'Azura',typeId:ty('Kit / thème complet'),price:'40 €',deposit:'20 €',depositPaid:true,due:d(14),status:'en_cours',newsDays:7,news:[d(-9)],createdAt:d(-20),steps:[s('QEEL HTML',d(-4),15,true),s('QEEL CSS',d(5),15),s('Fiches',d(9),15)],donePts:20,notes:'Palette bleu nuit + or.'},
   {id:'p2',name:'Moodboard historique',client:'Fhury',typeId:ty('Aesthetics / Moodboards'),price:'8 €',due:d(18),status:'en_cours',newsDays:7,news:[d(-2)],createdAt:d(-6),steps:[s('Choix des images',d(6),3)],donePts:5},
   {id:'p3',name:'Fiche de présentation',client:'Soledad',typeId:ty('Fiche présentation / scénario'),price:'15 €',status:'attente',createdAt:d(-3),steps:[]}],
  forum:[{id:'f1',title:'Fiche liens',typeId:ty('Fiche de liens'),creator:'m4',status:'en_cours',due:d(-4),relance:t,who:'createur',requester:'Mira',createdAt:d(-30)},
   {id:'f2',title:'Gifs forêt',typeId:ty('Gifs / Crackships'),creator:'m3',status:'attente',relance:d(4),requester:'Kiki',whoNote:'format ?',createdAt:d(-10)},
   {id:'f3',title:'Avatars SF-FF x3',typeId:ty('Avatars'),creator:'',status:'attente',relance:d(6),due:d(14),createdAt:d(-2)},
   {id:'f4',title:'Premade fleuri',typeId:ty('Avatars'),creator:'moi',status:'en_cours',relance:d(7),pts:3,createdAt:d(-5),steps:[s('Base',d(2),1,true),s('Textes','',1)]},
   {id:'f5',title:'Header d’accueil',typeId:ty('Header'),creator:'m1',status:'terminee',doneAt:d(-12)}],
  team:team.map(m=>({...m,birthday:m.birthday})),
  partners:{init:true,notion:'https://www.notion.so/',reminders:[{text:'Mettre à jour la fiche Notion',every:'m1',next:d(3)},],planned:[{date:d(2),name:''},{date:d(16),name:'Nuit d’orage'}],suggestions:[{name:'Nuit d’orage',link:'https://exemple.forumactif.com'},{name:'Le Cercle',link:'https://exemple2.forumactif.com',note:'vu sur Discord'}]},
  design:[{id:'d1',name:'Nouveau design '+(+t.slice(0,4)+1),steps:[s('Palette et polices',d(-12),8,true),s('Maquette de l’accueil',d(-4),8,true),{...s('Codage du header',d(12),8),tasks:[{text:'Structure HTML',done:true},{text:'Images du header',done:true},{text:'Version mobile'}]},s('Codage des catégories','',8),s('Test sur le forum test','',8),s('Installation + annonce','',10)]}],
  ideas:[{title:'Coin écriture en avant',by:'toi',col:'idee',createdAt:d(-12)},{title:'Nouvelle catégorie Tarot',col:'idee'},{title:'Thème de janvier',details:'Art nouveau / Zen / Pirates',col:'sonder'},{title:'Remplacer imgbox',col:'reunion'},{title:'Existe en',col:'faite',doneAt:d(-100)}],
  agenda:[{id:'a1',kind:'event',name:'Tombola de Noël',from:d(-2),to:d(5),desc:'Chaque membre poste une création hiver = 1 ticket.',links:'https://pisrale.forumactif.com',checklist:[{text:'Sujet + règles',done:true},{text:'Tirage'}],pts:15}]});
 st.points.log=[{k:'demo',label:'Démo : points d’avant',pts:40,date:t}];st.points.pushed=40;
 M.majFor(st,cur,true).sections[1].items[0].done=true;
 sync('Démo (rien n’est enregistré)');openPage(location.hash.slice(1).split(':')[0]||'home');
}

/* ---------- Firebase ---------- */
function init(){
 try{const c=localStorage.getItem(CACHE);if(c)st=M.clean(JSON.parse(c));}catch(e){}
 ui.page=PAGE[location.hash.slice(1)]?location.hash.slice(1):'home';
 render();
 try{
  if(!window.firebase||!window.FIREBASE_CONFIG)throw Error('Firebase indisponible');
  firebase.initializeApp(window.FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore();
  const btn=$('#auth');btn.disabled=false;
  btn.onclick=()=>auth.currentUser?auth.signOut():auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>toast(e.message));
  auth.onAuthStateChanged(u=>{
   unsubs.forEach(f=>f());unsubs=[];user=u;btn.textContent=u?'Déconnexion':'Connexion Google';
   if(!u){ownRef=userRef=null;if(!demo)sync('Non connecté');render();return;}
   demo=false;ownRef=db.collection('pisraleQuestUsers').doc(u.uid);userRef=db.collection('users').doc(u.uid);sync('Chargement…');
   unsubs.push(userRef.onSnapshot(s=>{userDoc=s.exists?s.data():{};render();},()=>{}));
   unsubs.push(ownRef.onSnapshot(snap=>{if(saveTimer||saving)return;st=M.clean(snap.exists?snap.data():{});
     if(!snap.exists){M.majFor(st,monthOf(today()),true);}
     try{localStorage.setItem(CACHE,JSON.stringify(out()));}catch(e){}sync(navigator.onLine?'Synchronisé':'Hors connexion');render();},
    err=>{sync(err.code==='permission-denied'?'Accès refusé : ajoute la règle Firestore (LIRE-PISRALE.txt)':'Erreur Firebase');render();}));
  });
 }catch(e){sync('Hors ligne : mode démo possible');}
}
init();
})();
