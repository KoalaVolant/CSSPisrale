/* Vacances Quest — logique pure, partagée avec To Do Quest (même document Firestore users/{uid}).
   Les règles de points reprennent exactement celles de To Do Quest V91 : le solde est le même partout. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.VacancesModel=api;})(globalThis,function(){
'use strict';
const arr=x=>Array.isArray(x)?x:[];
const num=x=>Number(x)||0;
const r2=n=>Math.round(num(n)*100)/100;
const cents=v=>Math.round(num(v)*100);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const today=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const dayDiff=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
const dateAdd=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
const monday=d=>{const x=new Date(d+'T12:00:00Z');const w=(x.getUTCDay()+6)%7;x.setUTCDate(x.getUTCDate()-w);return x.toISOString().slice(0,10);};
const text=(v,max=200)=>String(v??'').trim().slice(0,max);
const DEFAULT_CATEGORIES=['RPG','Lecture','Voir des gens','Maison','Perso'];
const SPORTS=[{kind:'game',name:'Just Dance',minutes:15},{kind:'walk',name:'Balade',minutes:30},{kind:'mini',name:'Exercices',minutes:10}];

/* ---------- Points (copie fidèle de To Do Quest) ---------- */
function taskValue(d,t){
 if(arr(t.subtasks).length){
  const subtotal=t.subtasks.filter(s=>s.done).reduce((n,s)=>n+Math.max(0,Number(s.points??5)||0),0);
  const complete=t.subtasks.every(s=>s.done)&&t.status==='done';
  const extra=complete?(t.subtaskBonusMode==='multiply'?subtotal*(Math.max(1,Number(t.subtaskBonusMultiplier)||1.5)-1):Math.max(0,Number(t.subtaskBonusPoints??t.points)||0)):0;
  return (t.malus?-1:1)*r2(subtotal+extra);
 }
 let p=Math.max(0,num(t.points));
 const pairs=t.scope==='work'?[[d.workUrgencies,t.urgency],[d.workDifficulties,t.difficulty]]:[[d.urgencies,t.urgency],[d.difficulties,t.difficulty]];
 for(const [levels,id] of pairs){const l=arr(levels).find(x=>x.id===(id||''));if(!l)continue;const a=Number(l.pointValue);if(!Number.isFinite(a))continue;p=l.pointMode==='multiply'?p*Math.max(0,a):p+a;}
 return (t.malus?-1:1)*Math.round(Math.max(0,p));
}
function ticketItemValue(d,ticket,item){
 let p=taskValue(d,{scope:'work',points:Math.max(0,num(item.points)),urgency:ticket.urgency||'',difficulty:ticket.difficulty||'',malus:false});
 const type=arr(d.workTicketTypes).find(x=>x.id===ticket.typeId);
 if(type&&Number.isFinite(Number(type.pointValue))){const v=Math.max(0,Number(type.pointValue));p=type.pointMode==='multiply'?p*v:p+v;}
 return r2(Math.max(0,p));
}
function habitAwards(h){
 const dates=[...new Set(arr(h.history))].filter(x=>x&&x>=(h.startDate||h.createdAt||'0000')).sort();
 let streak=0,prev='';
 return dates.map(date=>{
  if(h.frequency==='daily'&&prev&&dayDiff(prev,date)!==1)streak=0;
  streak++;prev=date;
  const calc=Math.max(0,num(h.basePoints))+Math.max(0,num(h.comboPoints))*(streak-1);
  const limit=h.maxPoints===undefined||h.maxPoints===null||h.maxPoints===''?Infinity:Math.max(0,num(h.maxPoints));
  const awarded=h.pointAwards&&Object.prototype.hasOwnProperty.call(h.pointAwards,date)?h.pointAwards[date]:r2(Math.min(calc,limit));
  return {date,points:awarded,streak};
 });
}
function milestoneDone(d,m){const list=arr(d.tasks).filter(t=>t.projectId===m.projectId&&t.milestoneId===m.id);return list.length?list.every(t=>t.status==='done'):!!m.done;}
function balance(d){
 const earned=arr(d.tasks).filter(t=>t.status==='done'||arr(t.subtasks).some(s=>s.done)).reduce((s,t)=>s+taskValue(d,t),0)
  +arr(d.workTickets).reduce((sum,tk)=>sum+arr(tk.items).filter(x=>x.done).reduce((s,x)=>s+ticketItemValue(d,tk,x),0),0)
  +arr(d.projectMilestones).filter(m=>milestoneDone(d,m)).reduce((s,m)=>s+Math.max(0,num(m.points)),0)
  +num(d.archived);
 const gratitude=r2(arr(d.gratitude).reduce((s,g)=>s+num(g.points),0));
 const saved=arr(d.rewards).reduce((s,r)=>s+Math.max(0,num(r.saved)),0);
 const habits=r2(arr(d.habits).reduce((s,h)=>s+habitAwards(h).reduce((a,x)=>a+x.points,0)-arr(h.penalties).reduce((a,x)=>a+Math.max(0,num(x.points)),0),0));
 const challenges=r2(arr(d.challengeAwards).reduce((s,a)=>s+num(a.points),0));
 const actions=r2(arr(d.goodBadEvents).reduce((s,e)=>s+num(e.points),0));
 const sport=arr(d.sportSessions).reduce((s,x)=>s+num(x.points),0);
 const food=Object.values(d.foodReviews||{}).reduce((s,x)=>s+(x&&x.completed?2:0),0);
 return r2(earned+gratitude+habits+challenges+actions+sport+food-num(d.spent)-saved+num(d.adjust));
}

/* ---------- Lecture ---------- */
// Journée d'alter : même règle que To Do Quest (un alter par jour de la semaine, 0 = dimanche).
function alter2For(d,date){const day=new Date(date+'T12:00:00').getDay();const id=(d.alterDays2||{})[String(day)];return id?arr(d.alters).find(a=>a.id===id)||null:null;}
function alterFor(d,date){const day=new Date(date+'T12:00:00').getDay();const map=d.alterDays||{};return arr(d.alters).find(a=>a.id===map[String(day)])||null;}
const isSimpleTask=t=>t&&t.scope!=='work'&&!t.recurrence&&!arr(t.subtasks).length&&!t.dependsOn&&!t.malus;
function vacationTasks(d,categories){
 return arr(d.tasks).filter(t=>isSimpleTask(t)&&(t.source==='vacances'||categories.includes(t.category)));
}
function habitDoneOn(h,date){return arr(h.history).includes(date);}
function habitDueOn(h,date){
 if(h.malus||h.completed||(h.endDate&&h.endDate<date)||(h.pausedUntil&&h.pausedUntil>=date))return false;
 if(h.lateDeferredUntil&&h.lateDeferredUntil>date)return false;
 const start=h.startDate||h.createdAt||date;
 if(start>date)return false;
 if(arr(h.history).includes(date)||h.forceDue===date)return true;
 if(arr(h.postponed).includes(date))return false;
 const dow=new Date(date+'T12:00:00Z').getUTCDay();
 if(h.frequency==='weekdays')return arr(h.weekdays).includes(dow);
 if(h.frequency==='interval')return dayDiff(start,date)%Math.max(1,h.every||2)===0;
 if(h.frequency==='weekly')return arr(h.history).filter(x=>monday(x)===monday(date)).length<(h.weeklyTarget||3);
 return true;
}
const activeActions=d=>arr(d.goodBadActions).filter(a=>!a.archived);
const actionEvents=(d,a,date)=>arr(d.goodBadEvents).filter(e=>e.actionId===a.id&&(!date||e.date===date));
function actionNextPoints(d,a,date){
 if(!a||a.archived)return 0;
 const ev=actionEvents(d,a,date);
 const spentToday=r2(ev.reduce((s,e)=>s+Math.abs(num(e.points)),0));
 const maxToday=Math.max(0,r2(Math.max(0,num(a.dailyCap))-spentToday));
 const amount=r2(Math.max(0,Math.min(Math.max(0,num(a.base))+ev.length*Math.max(0,num(a.step)),Math.max(0,num(a.maxPerUse)),maxToday)));
 return a.kind==='bad'?r2(Math.min(amount,Math.max(0,balance(d)))):amount;
}
const rewardRemaining=r=>Math.max(0,cents(r.cost)-cents(r.saved))/100;
const canClaim=(d,r)=>balance(d)+num(r.saved)>=num(r.cost)&&arr(r.conditions).every(c=>c.done);
function rewardsSorted(d){return [...arr(d.rewards)].sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||rewardRemaining(a)-rewardRemaining(b));}


/* ---------- Données propres aux vacances (collection vacancesQuestUsers/{uid}, jamais touchée par To Do Quest) ---------- */
const OWN_KEYS=['packing','rp','books','categories','rpMeta'];
/* V5 : les RP (sujets + persos/forums) sont rangés dans users/{uid}, gérés par To Do Quest. */
const RP_OPS=['rpSave','rpReplied','rpStatus','rpDelete','metaSave','metaDelete'];
const rpMissing=(d,o)=>{const a=ownState({rp:d&&d.rp,rpMeta:d&&d.rpMeta}),b=ownState(o);return b.rp.some(r=>!a.rp.some(x=>x.id===r.id))||META_LISTS.some(k=>b.rpMeta[k].some(r=>!a.rpMeta[k].some(x=>x.id===r.id||String(x.name).toLowerCase()===String(r.name).toLowerCase())));};
const META_LISTS=['characters','partners','forums'];
function metaState(m){const o=m&&typeof m==='object'?m:{};return {characters:arr(o.characters),partners:arr(o.partners),forums:arr(o.forums)};}
function ownState(raw){const o=raw||{};return {packing:arr(o.packing),rp:arr(o.rp),books:arr(o.books),categories:arr(o.categories).filter(x=>typeof x==='string'),rpMeta:metaState(o.rpMeta)};}
const isColor=v=>/^#[0-9a-fA-F]{6}$/.test(v||'');
const isDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'');
const safeUrl=u=>{try{const x=new URL(String(u||'').trim());return ['http:','https:'].includes(x.protocol)?x.href:'';}catch{return '';}};
/* Statuts RP. « relancer » et « abandonne » sont aussi calculés automatiquement :
   en cours + dernière réponse il y a 30 j ou plus → relancer ; relancé depuis 60 j ou plus → abandonné. */
const RP_STATUSES=[['a_repondre','À moi de répondre'],['relancer','À relancer'],['en_cours','En cours'],['relance','Relancé'],['pause','En pause'],['termine','Terminé'],['abandonne','Abandonné']];
const RP_LABEL=Object.fromEntries(RP_STATUSES);
function rpStatus(r,day){
 const s=RP_LABEL[r.status]?r.status:(r.archived?'termine':'en_cours');
 if(s==='en_cours'&&r.lastReply&&dayDiff(r.lastReply,day)>=30)return 'relancer';
 if(s==='relance'&&dayDiff(r.relanceAt||r.lastReply||day,day)>=60)return 'abandonne';
 return s;
}
function rpFields(v){return {status:RP_LABEL[v.status]?v.status:'en_cours',subject:text(v.subject,200),url:safeUrl(v.url),partners:text(v.partners,200),character:text(v.character,120),forum:text(v.forum,120),lastReply:isDate(v.lastReply)?v.lastReply:'',event:v.event===true||v.event==='on',deadline:isDate(v.deadline)?v.deadline:'',notes:text(v.notes,500)};}
const RP_VIEWS={actifs:['a_repondre','relancer','en_cours','relance'],a_repondre:['a_repondre'],relancer:['relancer'],en_cours:['en_cours','relance'],pause:['pause'],termine:['termine'],abandonne:['abandonne'],tous:RP_STATUSES.map(x=>x[0])};
function rpSorted(list,day,view='actifs'){
 const keep=RP_VIEWS[view]||RP_VIEWS.actifs,rank=Object.fromEntries(RP_STATUSES.map((x,i)=>[x[0],i]));
 const key=r=>(r.event&&r.deadline?'0'+r.deadline:'1')+rank[rpStatus(r,day)]+(r.lastReply||'0000');
 return list.filter(r=>keep.includes(rpStatus(r,day))).sort((a,b)=>key(a).localeCompare(key(b)));
}
function applyOwn(o,op,now=new Date()){
 const day=today(now),c=x=>JSON.parse(JSON.stringify(x));const st=ownState(o);
 const find=(list,id)=>{const x=list.find(y=>y.id===id);if(!x)throw Error('Élément introuvable (modifié ailleurs ?)');return x;};
 switch(op.kind){
  case 'packAdd':{const name=text(op.name,120);if(!name)throw Error('Nom obligatoire.');return {packing:[...st.packing,{id:uid(),name,out:false,back:false}]};}
  case 'packToggle':{const l=c(st.packing),x=find(l,op.id);if(!['out','back'].includes(op.side))throw Error('Côté inconnu.');x[op.side]=!x[op.side];return {packing:l};}
  case 'packRename':{const l=c(st.packing),x=find(l,op.id),name=text(op.name,120);if(!name)throw Error('Nom obligatoire.');x.name=name;return {packing:l};}
  case 'packDelete':return {packing:st.packing.filter(x=>x.id!==op.id)};
  case 'packMove':{const l=c(st.packing),i=l.findIndex(x=>x.id===op.id);if(i<0)throw Error('Élément introuvable (modifié ailleurs ?)');let j;if(op.beforeId!==undefined&&op.beforeId!==null){j=op.beforeId===''?l.length:l.findIndex(x=>x.id===op.beforeId);if(j<0)throw Error('Élément introuvable (modifié ailleurs ?)');}else j=i+(Number(op.dir)<0?-1:2);j=Math.max(0,Math.min(l.length,j));const [x]=l.splice(i,1);if(j>i)j--;l.splice(j,0,x);return {packing:l};}
  case 'metaSave':{if(!META_LISTS.includes(op.list))throw Error('Liste inconnue.');const m=c(st.rpMeta),name=text(op.name,120);if(!name)throw Error('Nom obligatoire.');
   const f={name,color:isColor(op.color)?op.color:'',avatar:safeUrl(op.avatar)};if(op.list==='forums'){f.old=op.old===true||op.old==='on';f.url=safeUrl(op.url);}
   if(op.id){const x=find(m[op.list],op.id),before=x.name;Object.assign(x,f);
    if(before!==name){const field=op.list==='characters'?'character':op.list==='forums'?'forum':'';const l=c(st.rp);l.forEach(r=>{if(field&&r[field]===before)r[field]=name;if(op.list==='partners')r.partners=String(r.partners||'').split(',').map(x=>x.trim()).filter(Boolean).map(p=>p===before?name:p).join(', ');});return {rpMeta:m,rp:l};}}
   else m[op.list].push({id:uid(),...f});return {rpMeta:m};}
  case 'metaDelete':{if(!META_LISTS.includes(op.list))throw Error('Liste inconnue.');const m=c(st.rpMeta);m[op.list]=m[op.list].filter(x=>x.id!==op.id);return {rpMeta:m};}
  case 'packReset':return {packing:st.packing.map(x=>({...x,out:false,back:false}))};
  case 'rpSave':{const f=rpFields(op);if(!f.subject)throw Error('Nom du sujet obligatoire.');
   if(op.id){const l=c(st.rp),x=find(l,op.id);Object.assign(x,f);return {rp:l};}
   return {rp:[...st.rp,{id:uid(),...f,archived:false,createdAt:day}]};}
  case 'rpDelete':return {rp:st.rp.filter(x=>x.id!==op.id)};
  case 'bookEdit':{const l=c(st.books),x=find(l,op.id),title=text(op.title,200);if(!title)throw Error('Titre obligatoire.');x.title=title;x.author=text(op.author,120);return {books:l};}
  case 'rpReplied':{const l=c(st.rp),x=find(l,op.id);x.lastReply=day;x.status='en_cours';x.archived=false;return {rp:l};}
  case 'rpStatus':{const l=c(st.rp),x=find(l,op.id);if(!RP_LABEL[op.status])throw Error('Statut inconnu.');x.status=op.status;x.archived=false;if(op.status==='relance')x.relanceAt=day;if(op.status==='en_cours'&&rpStatus({...x,status:'en_cours'},day)==='relancer')x.lastReply=day;return {rp:l};}
  case 'bookAdd':{const title=text(op.title,200);if(!title)throw Error('Titre obligatoire.');return {books:[...st.books,{id:uid(),title,author:text(op.author,120),page:'',done:false,addedAt:day}]};}
  case 'bookPage':{const l=c(st.books),x=find(l,op.id);x.page=text(op.page,20);return {books:l};}
  case 'bookDone':{const l=c(st.books),x=find(l,op.id);x.done=!x.done;x.doneAt=x.done?day:'';return {books:l};}
  case 'bookDelete':return {books:st.books.filter(x=>x.id!==op.id)};
  case 'categories':{const list=[...new Set(arr(op.list).map(x=>text(x,60)).filter(Boolean))].slice(0,12);if(!list.length)throw Error('Au moins une catégorie.');return {categories:list};}
  default:throw Error('Opération inconnue.');
 }
}

/* ---------- Écriture : chaque opération renvoie un patch de champs (jamais tout le document) ---------- */
function apply(d,op,now=new Date()){
 const day=today(now),at=now.toISOString();
 const find=(list,id,label)=>{const x=list.find(y=>y.id===id);if(!x)throw Error(label+' introuvable (modifié ailleurs ?)');return x;};
 if(RP_OPS.includes(op.kind))return applyOwn({rp:d.rp,rpMeta:d.rpMeta},op,now);
 switch(op.kind){
  case 'rpImport':{
   const st=ownState({rp:d.rp,rpMeta:d.rpMeta}),src=ownState({rp:op.rp,rpMeta:op.rpMeta});
   const rp=[...st.rp,...src.rp.filter(r=>!st.rp.some(x=>x.id===r.id))];
   const rpMeta={};for(const k of META_LISTS)rpMeta[k]=[...st.rpMeta[k],...src.rpMeta[k].filter(r=>!st.rpMeta[k].some(x=>x.id===r.id||String(x.name).toLowerCase()===String(r.name).toLowerCase()))];
   return {rp,rpMeta};}
  case 'updateAppointment':{
   const list=JSON.parse(JSON.stringify(arr(d.appointments)));const a=find(list,op.id,'Rendez-vous');
   const title=text(op.title);if(!title)throw Error('Titre obligatoire.');if(!/^\d{4}-\d{2}-\d{2}$/.test(op.date||''))throw Error('Date invalide.');
   const span=a.end&&a.start&&a.end>a.start?dayDiff(a.start,a.end):0;
   Object.assign(a,{title,start:op.date,end:span?dateAdd(op.date,span):op.date,details:text(op.details,300),categoryId:text(op.categoryId,60)});return {appointments:list};}
  case 'addTask':{
   const title=text(op.title);if(!title)throw Error('Titre obligatoire.');
   const category=text(op.category,60);const points=Math.max(0,Math.min(1000,num(op.points)));
   const tasks=[...arr(d.tasks),{id:uid(),title,category,points,malus:false,status:'todo',projectId:'',due:/^\d{4}-\d{2}-\d{2}$/.test(op.due||'')?op.due:'',startDate:'',recurrence:'',subtasks:[],estimatedMinutes:null,estimatedEffort:'',urgency:'',difficulty:'',doneAt:'',ticketName:'',workCategoryNames:[],scope:'personal',recurrenceEnd:'',subtaskBonusMode:'add',subtaskBonusPoints:10,subtaskBonusMultiplier:1.5,dependsOn:'',alterId:'',milestoneId:'',source:'vacances',createdAt:day}];
   const patch={tasks};
   if(category&&!arr(d.categories).some(c=>(c.name||c)===category))patch.categories=[...arr(d.categories),{name:category,color:'#14b8a6'}];
   return patch;}
  case 'toggleTask':{
   const tasks=JSON.parse(JSON.stringify(arr(d.tasks)));const t=find(tasks,op.id,'Tâche');
   if(!isSimpleTask(t))throw Error('Cette tâche se gère dans To Do Quest.');
   if(t.status==='done'){t.status='todo';t.doneAt='';}else{t.status='done';t.doneAt=day;}
   return {tasks};}
  case 'deleteTask':{
   const t=find(arr(d.tasks),op.id,'Tâche');if(t.status==='done')throw Error('Une tâche terminée garde ses points : supprime-la depuis To Do Quest.');
   return {tasks:arr(d.tasks).filter(x=>x.id!==op.id)};}
  case 'habit':{
   const habits=JSON.parse(JSON.stringify(arr(d.habits)));const h=find(habits,op.id,'Habitude');
   if(!Array.isArray(h.history))h.history=[];
   if(h.history.includes(day)){h.history=h.history.filter(x=>x!==day);if(h.pointAwards)delete h.pointAwards[day];return {habits};}
   if(!habitDueOn(h,day))throw Error('Cette habitude n’est pas prévue aujourd’hui.');
   h.history.push(day);if(!h.pointAwards)h.pointAwards={};
   const base=habitAwards(h).find(a=>a.date===day)?.points??0;
   const q=h.quantityEnabled?((h.dailyQuantities||{})[day]||{}).done||0:0;
   h.pointAwards[day]=r2(base+q*Math.max(0,num(h.quantityBonus)));
   h.postponed=arr(h.postponed).filter(x=>x!==day);
   return {habits};}
  case 'action':{
   const a=find(arr(d.goodBadActions),op.id,'Action');const amount=actionNextPoints(d,a,day);
   return {goodBadEvents:[...arr(d.goodBadEvents),{id:uid(),actionId:a.id,name:a.name,kind:a.kind,date:day,at,points:a.kind==='bad'?-amount:amount}]};}
  case 'undoAction':{
   const a=find(arr(d.goodBadActions),op.id,'Action');const last=actionEvents(d,a,day).pop();if(!last)throw Error('Rien à annuler aujourd’hui.');
   return {goodBadEvents:arr(d.goodBadEvents).filter(e=>e.id!==last.id)};}
  case 'sport':{
   const s=SPORTS.find(x=>x.kind===op.sport);if(!s)throw Error('Activité inconnue.');
   const minutes=Math.max(1,Math.min(600,Math.round(num(op.minutes)||s.minutes)));
   const steps=s.kind==='walk'&&op.steps!==''&&op.steps!=null&&Number.isInteger(Number(op.steps))&&Number(op.steps)>=0?Number(op.steps):null;
   const points=op.points!==undefined&&op.points!==''&&Number.isFinite(Number(String(op.points).replace(',','.')))?Math.max(0,Math.min(1000,num(String(op.points).replace(',','.')))):num((d.sportPoints||{})[s.kind]);
   return {sportSessions:[...arr(d.sportSessions),{id:uid(),date:day,createdAt:at,kind:s.kind,name:text(op.name,120)||s.name,exerciseIds:[],steps,feedback:{effort:'ok',discomfort:false,liked:true},minutes,points,source:'vacances'}]};}
  case 'addAppointment':{
   const title=text(op.title);if(!title)throw Error('Titre obligatoire.');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(op.date||''))throw Error('Date invalide.');
   return {appointments:[...arr(d.appointments),{id:uid(),title,start:op.date,end:op.date,categoryId:text(op.categoryId,60),details:text(op.details,300),status:'pending',repeat:'',repeatEnd:'',reminders:[],reminderAcknowledged:[],linkedType:'',linkedId:''}]};}
  case 'deleteAppointment':{
   find(arr(d.appointments),op.id,'Rendez-vous');return {appointments:arr(d.appointments).filter(x=>x.id!==op.id)};}
  case 'toggleAppointment':{
   const list=JSON.parse(JSON.stringify(arr(d.appointments)));const a=find(list,op.id,'Rendez-vous');a.status=a.status==='done'?'pending':'done';return {appointments:list};}
  case 'favorite':{
   const rewards=JSON.parse(JSON.stringify(arr(d.rewards)));const r=find(rewards,op.id,'Récompense');const was=!!r.favorite;
   rewards.forEach(x=>{x.favorite=false;});r.favorite=!was;return {rewards};}
  case 'deposit':{
   const rewards=JSON.parse(JSON.stringify(arr(d.rewards)));const r=find(rewards,op.id,'Récompense');
   const max=Math.min(cents(balance(d)),cents(rewardRemaining(r)));const amount=cents(op.amount);
   if(!(amount>0)||amount>max)throw Error('Montant invalide (max '+(max/100)+' pts).');
   r.saved=(cents(r.saved)+amount)/100;return {rewards};}
  case 'claim':{
   const rewards=JSON.parse(JSON.stringify(arr(d.rewards)));const r=find(rewards,op.id,'Récompense');
   if(!canClaim(d,r))throw Error('Points insuffisants ou conditions non validées.');
   const conditions=JSON.parse(JSON.stringify(arr(r.conditions)));arr(r.conditions).forEach(c=>{c.done=false;});
   const cost=num(r.cost);r.saved=0;
   return {rewards,spent:num(d.spent)+cost,inventory:[{id:uid(),rewardId:r.id,name:r.name,category:r.category||'',cost,conditions,date:day,used:false,usedAt:''},...arr(d.inventory)]};}
  case 'gratitude':{
   const value=text(op.text,500);if(!value)throw Error('Écris quelque chose 🙂');
   if(arr(d.gratitude).some(g=>g.date===day))throw Error('Gratitude déjà enregistrée aujourd’hui.');
   const dates=new Set(arr(d.gratitude).map(g=>g.date));let run=0,cur=dateAdd(day,-1);
   while(cur.slice(0,7)===day.slice(0,7)&&dates.has(cur)){run++;cur=dateAdd(cur,-1);}
   return {gratitude:[...arr(d.gratitude),{date:day,text:value,moment:text(op.moment,40),points:1+run*0.25}]};}
  case 'note':{
   const content=text(op.content,2000);if(!content)throw Error('Note vide.');
   return {randomNotes:[...arr(d.randomNotes),{id:uid(),title:content.split('\n')[0].slice(0,60)||'Note au pif',content,type:text(op.type,60)}]};}
  case 'deleteNote':return {randomNotes:arr(d.randomNotes).filter(n=>n.id!==op.id)};
  default:throw Error('Opération inconnue.');
 }
}
return {alter2For,RP_OPS,rpMissing,META_LISTS,alterFor,RP_STATUSES,RP_LABEL,RP_VIEWS,rpStatus,OWN_KEYS,ownState,applyOwn,rpSorted,dayDiff,arr,today,dateAdd,uid,balance,taskValue,habitAwards,habitDueOn,habitDoneOn,vacationTasks,activeActions,actionEvents,actionNextPoints,rewardRemaining,canClaim,rewardsSorted,apply,DEFAULT_CATEGORIES,SPORTS};
});
