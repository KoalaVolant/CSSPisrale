/* Ticket Quest — modèle compatible avec les tickets de To Do Quest V90. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TicketQuestModel=api;})(globalThis,function(){
'use strict';
const arr=x=>Array.isArray(x)?x:[];
const clone=x=>JSON.parse(JSON.stringify(x));
const id=()=>globalThis.crypto?.randomUUID?.()||'tq-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const iso=()=>new Date().toISOString();
const day=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const round=n=>Math.round(n*100)/100;
const requireValid=(condition,message)=>{if(!condition)throw Error(message);};
const points=n=>{requireValid(n!==''&&n!==null&&Number.isFinite(Number(n))&&Number(n)>=0&&Number(n)<=100000,'Points invalides.');return Number(n);};
const safeUrl=url=>{try{const u=new URL(String(url));return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
const name=(value,max=200)=>String(value??'').trim().slice(0,max);
const categoryName=c=>typeof c==='string'?c:c?.name||'';
const equalName=(a,b)=>String(a).trim().toLocaleLowerCase('fr')===String(b).trim().toLocaleLowerCase('fr');
const tickets=d=>arr(d.workTickets);
const items=t=>arr(t.items);
const pending=t=>items(t).some(i=>!i.done);
const cooling=t=>!t.done&&!!t.coolingAt&&!!t.coolingUntil;
const legacyScheduled=t=>String(t.customStatus||'').trim().toLowerCase()==='scheduled';
function validSchedule(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return false;
 const dt=new Date(value+':00Z');return Number.isFinite(dt.getTime())&&dt.toISOString().slice(0,16)===value;
}
const scheduled=t=>!t.done&&!cooling(t)&&(validSchedule(t.scheduledAt)||legacyScheduled(t));
const waiting=t=>!t.done&&!cooling(t)&&!scheduled(t)&&!!t.waiting&&!pending(t);
const state=t=>t.done?'done':cooling(t)?'cooling':scheduled(t)?'scheduled':waiting(t)?'waiting':pending(t)?'active':'ready';
const labels={done:'Terminé',cooling:'Cooling',scheduled:'Scheduled',waiting:'En attente',active:'Actions à faire',ready:'À suivre'};
function sortBySchedule(list){return [...list].sort((a,b)=>(validSchedule(a.scheduledAt)?a.scheduledAt:'9999').localeCompare(validSchedule(b.scheduledAt)?b.scheduledAt:'9999')||(ageHours(b)??-1)-(ageHours(a)??-1));}
function clearSchedule(t){if(t.scheduledAt)t.scheduledAt='';if(legacyScheduled(t))t.customStatus='';}

const defaults={workUrgencies:[{id:'low',name:'Basse',color:'#3b82f6'},{id:'medium',name:'Moyenne',color:'#f59e0b'},{id:'high',name:'Haute',color:'#ef4444'}],workDifficulties:[{id:'easy',name:'Facile',color:'#22c55e'},{id:'medium',name:'Moyenne',color:'#f59e0b'},{id:'hard',name:'Difficile',color:'#ef4444'}]};
function levels(d,key){return Array.isArray(d[key])?d[key]:key==='workUrgencies'&&Array.isArray(d.urgencies)?d.urgencies:defaults[key]||[];}
function itemValue(d,t,i){
 let p=Math.max(0,Number(i.points)||0);
 for(const [key,levelId] of [['workUrgencies',t.urgency],['workDifficulties',t.difficulty]]){
  const level=levels(d,key).find(x=>x.id===levelId);const n=Number(level?.pointValue);
  if(!Number.isFinite(n))continue;p=level.pointMode==='multiply'?p*Math.max(0,n):p+n;
 }
 p=Math.round(Math.max(0,p));
 const type=arr(d.workTicketTypes).find(x=>x.id===t.typeId);
 if(type&&Number.isFinite(Number(type.pointValue))){const n=Math.max(0,Number(type.pointValue));p=type.pointMode==='multiply'?p*n:p+n;}
 return round(Math.max(0,p));
}
function ageHours(t,now=Date.now()){
 const raw=t.createdAtTime||t.createdAt||t.startDate;
 const opened=Date.parse(raw);return Number.isFinite(opened)?Math.max(0,Math.floor((Number(now)-opened)/3600000)):null;
}
function sortByAge(list,order='oldest'){
 const opened=t=>{const n=Date.parse(t.createdAtTime||t.createdAt||t.startDate);return Number.isFinite(n)?n:null;};
 return [...list].sort((a,b)=>{const x=opened(a),y=opened(b);if(x===null)return y===null?0:1;if(y===null)return -1;return order==='newest'?y-x:x-y;});
}
function openedFromAge(value,now){
 requireValid(value!=null&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=100000,'Ancienneté Salesforce invalide.');
 return new Date(Date.parse(now)-Math.round(Number(value)*3600000)).toISOString();
}
const ticketPoints=(d,t)=>round(items(t).filter(i=>i.done).reduce((s,i)=>s+itemValue(d,t,i),0));
const total=d=>round(tickets(d).reduce((s,t)=>s+ticketPoints(d,t),0));
function event(t,label,now=iso()){
 t.activityHistory=[...arr(t.activityHistory),{id:id(),at:now,label:String(label).slice(0,160)}].slice(-120);t.lastActivityAt=now;
}
function stopCooling(t,reason,now=iso()){
 if(!t.coolingAt&&!t.coolingUntil)return;
 t.coolingHistory=[...arr(t.coolingHistory),{at:t.coolingAt||'',until:t.coolingUntil||'',endedAt:now,result:reason}];
 t.coolingAt='';t.coolingUntil='';
}
function createTicket(p,now=iso()){
 const title=name(p.name);requireValid(title,'Indique le nom du ticket.');
 const url=name(p.url,2000);requireValid(!url||safeUrl(url),'Lien HTTP(S) invalide.');
 const opened=p.ageHours!==''&&p.ageHours!=null?openedFromAge(p.ageHours,now):now;
 const start=p.startDate||opened.slice(0,10);
 requireValid(!p.due||start<=p.due,'La date de début doit précéder l’échéance.');
 const t={id:p.id||id(),name:title,url,category:name(p.category,120),typeId:p.typeId||'',urgency:p.urgency||'',difficulty:p.difficulty||'',startDate:start,due:p.due||'',createdAt:opened.slice(0,10),createdAtTime:opened,lastActivityAt:now,waiting:false,customStatus:name(p.customStatus,100),waitingPerson:name(p.waitingPerson,120),followUpDate:p.followUpDate||'',done:false,doneAt:'',coolingAt:'',coolingUntil:'',coolingHistory:[],activityHistory:[],items:[]};
 if(name(p.firstTask))t.items.push({id:id(),name:name(p.firstTask),points:points(p.firstPoints),done:false,doneAt:''});
 event(t,'Ticket créé',now);return t;
}
function apply(d,op,now=iso()){
 const workTickets=clone(tickets(d));let patch={workTickets};
 const getT=()=>{const t=workTickets.find(x=>x.id===op.ticket);requireValid(t,'Ticket introuvable. Actualise la page.');t.items=items(t);return t;};
 const getI=t=>{const i=t.items.find(x=>x.id===op.item);requireValid(i,'Tâche introuvable.');return i;};
 switch(op.kind){
 case 'create':{if(workTickets.some(t=>t.id===op.data.id))return {};
  requireValid(typeof op.data.typeId==='string'&&op.data.typeId&&levels(d,'workTicketTypes').some(x=>x.id===op.data.typeId),'Choisis un type de ticket existant.');
  requireValid(op.data.ageHours!=null&&String(op.data.ageHours).trim()!=='','Indique l’ancienneté Salesforce en heures (0 si le ticket vient d’ouvrir).');
  openedFromAge(op.data.ageHours,now);workTickets.push(createTicket(op.data,now));break;}
 case 'edit':{const t=getT(),p=op.data;const changedAge=p.ageHours!==''&&p.ageHours!=null&&(!op.base||String(p.ageHours)!==String(op.baseAge??''));const newStart=changedAge&&(!p.startDate||p.startDate===op.base?.startDate)?openedFromAge(p.ageHours,now).slice(0,10):p.startDate;const updated=createTicket({...p,startDate:newStart||t.startDate||t.createdAt||'',ageHours:changedAge?p.ageHours:'',id:t.id},now);if(!newStart&&!changedAge)updated.startDate=t.startDate||'';for(const k of ['name','url','category','typeId','urgency','difficulty','startDate','due','customStatus','waitingPerson','followUpDate']){const before=op.base?.[k]||'',value=updated[k];if(op.base&&before===value)continue;requireValid(!op.base||(t[k]||'')===before||(t[k]||'')===value,'Ce ticket a changé dans l’autre application. Ferme puis rouvre le formulaire.');t[k]=value;}if(changedAge){requireValid(!op.base||(t.createdAtTime||t.createdAt||'')===(op.base.createdAtTime||op.base.createdAt||''),'L’ancienneté a changé dans l’autre application. Rouvre le formulaire.');t.createdAtTime=updated.createdAtTime;t.createdAt=updated.createdAt;if(!p.startDate||p.startDate===op.base?.startDate)t.startDate=t.createdAt;}
 requireValid(!t.startDate||!t.due||t.startDate<=t.due,'Dates incompatibles après synchronisation.');event(t,'Ticket modifié',now);break;}
 case 'ticketMeta':{const t=getT();let changed=false;for(const [k,max,label] of [['customStatus',100,'Statut personnalisé'],['waitingPerson',120,'Personne attendue']]){
 if(!Object.prototype.hasOwnProperty.call(op.data,k))continue;
 const value=name(op.data[k],max),current=t[k]||'',before=op.base?.[k]||'';
 if(op.base&&value===before)continue;
 requireValid(!op.base||current===before||current===value,'Ce champ a changé dans l’autre application. Vérifie le ticket avant de réessayer.');
 if(value!==current){t[k]=value;changed=true;event(t,label+' modifié',now);}
 }if(!changed)return {};break;}
 case 'add':{const t=getT();requireValid(!t.done,'Rouvre le ticket avant d’ajouter une tâche.');const n=name(op.name);requireValid(n,'Indique un intitulé.');
 if(t.items.some(i=>i.id===op.id))return {};stopCooling(t,'action-added',now);t.items.push({id:op.id,name:n,points:points(op.points),done:false,doneAt:''});t.waiting=false;event(t,'Action ajoutée : '+n,now);break;}
 case 'toggle':{const t=getT(),i=getI(t);if(!!i.done===op.done)return {};if(op.done){requireValid(!t.items.some(x=>x.id===i.dependsOn&&!x.done),'Termine d’abord la tâche dont celle-ci dépend.');}
 i.done=op.done;i.doneAt=op.done?day(new Date(now)):'';
 if(!op.done){t.waiting=false;stopCooling(t,'action-reopened',now);t.done=false;t.doneAt='';}
 event(t,(op.done?'Action terminée : ':'Action rouverte : ')+i.name,now);break;}
 case 'editItem':{const t=getT(),i=getI(t),p=op.data;requireValid(name(p.name),'Indique un intitulé.');
 const fields={name:name(p.name),points:points(p.points),dependsOn:p.dependsOn||''};for(const k of Object.keys(fields)){const cv=k==='points'?Number(i[k]):i[k]||'',bv=k==='points'?Number(op.base?.[k]):op.base?.[k]||'';if(op.base&&fields[k]===bv)fields[k]=cv;else requireValid(!op.base||cv===bv||cv===fields[k],'Cette tâche a changé dans l’autre application. Rouvre le formulaire.');}const dep=fields.dependsOn;let current=dep;const seen=new Set([i.id]);while(current){requireValid(!seen.has(current),'Dépendance circulaire interdite.');seen.add(current);const prev=t.items.find(x=>x.id===current);requireValid(prev,'Dépendance introuvable.');current=prev.dependsOn||'';}
 i.name=fields.name;i.points=fields.points;i.dependsOn=dep;event(t,'Action modifiée : '+i.name,now);break;}
 case 'move':{const t=getT();const from=t.items.findIndex(x=>x.id===op.item),to=t.items.findIndex(x=>x.id===op.target);requireValid(from>=0&&to>=0,'Ordre modifié ailleurs.');if(from===to)return {};t.items.splice(to,0,...t.items.splice(from,1));break;}
 case 'schedule':{const t=getT();requireValid(!t.done,'Rouvre le ticket avant de planifier un rendez-vous.');requireValid(validSchedule(op.at),'Indique une date et une heure valides.');
 if(op.base){requireValid((t.scheduledAt||'')===(op.base.scheduledAt||'')&&state(t)===op.base.state,'Le statut ou le rendez-vous a changé ailleurs. Rouvre le formulaire.');}
 if(t.scheduledAt===op.at&&scheduled(t)&&!legacyScheduled(t))return {};
 stopCooling(t,'scheduled',now);t.waiting=false;clearSchedule(t);t.scheduledAt=op.at;event(t,'Rendez-vous planifié : '+op.at.replace('T',' ')+' (Paris)',now);break;}
 case 'unschedule':{const t=getT();if(!scheduled(t))return {};if(op.base)requireValid((t.scheduledAt||'')===(op.base.scheduledAt||'')&&state(t)===op.base.state,'Le rendez-vous a changé ailleurs. Vérifie le nouvel horaire.');clearSchedule(t);t.waiting=false;event(t,'Planification retirée',now);break;}
 case 'waiting':{const t=getT();requireValid(!t.done&&!cooling(t)&&!pending(t),'Termine les actions ouvertes avant la mise en attente.');if(op.value)clearSchedule(t);t.waiting=!!op.value;event(t,t.waiting?'Mise en attente':'Sortie de l’attente',now);break;}
 case 'cooling':{const t=getT();requireValid(!t.done,'Ticket déjà terminé.');clearSchedule(t);stopCooling(t,'restarted',now);t.coolingAt=now;t.coolingUntil=new Date(Date.parse(now)+7*86400000).toISOString();t.waiting=false;event(t,'Passage en Cooling pour 7 jours',now);break;}
 case 'extend':{const t=getT();requireValid(cooling(t),'Ce ticket n’est pas en cooling.');t.coolingUntil=new Date(Math.max(Date.parse(now),Date.parse(t.coolingUntil))+7*86400000).toISOString();event(t,'Cooling prolongé de 7 jours',now);break;}
 case 'reopen':{const t=getT();clearSchedule(t);stopCooling(t,'reopened',now);t.done=false;t.doneAt='';t.waiting=false;event(t,'Ticket rouvert',now);break;}
 case 'finish':{const t=getT();if(t.done)return {};requireValid(!pending(t),'Termine toutes les tâches avant de clôturer.');
 if(!t.items.length){const value=points(op.points);t.items.push({id:id(),name:'Clôture du ticket (sans détail des tâches)',points:value,done:true,doneAt:day(new Date(now))});}
 else requireValid(op.points===undefined,'Des tâches ont été ajoutées dans l’autre application. Vérifie le ticket avant de terminer.');
 clearSchedule(t);stopCooling(t,'manual-close',now);t.done=true;t.doneAt=day(new Date(now));t.waiting=false;event(t,'Ticket clôturé manuellement',now);break;}
 case 'auto':{let changed=false;for(const t of workTickets){if(!cooling(t)||!(Date.parse(t.coolingUntil)<=Date.parse(now))||pending(t))continue;clearSchedule(t);stopCooling(t,'auto-closed',now);t.done=true;t.doneAt=day(new Date(now));t.waiting=false;t.coolingClosedAt=now;event(t,'Clôture automatique après Cooling',now);changed=true;}if(!changed)return {};break;}
 case 'removeItem':{const t=getT(),i=getI(t);if(i.done)patch.archived=(Number(d.archived)||0)+itemValue(d,t,i);stopCooling(t,'action-removed',now);t.items=t.items.filter(x=>x.id!==i.id);if(t.done){t.done=false;t.doneAt='';}if(pending(t))t.waiting=false;event(t,'Action supprimée : '+i.name,now);break;}
 case 'removeTicket':{const t=getT();patch.archived=(Number(d.archived)||0)+ticketPoints(d,t);patch.trash=[{id:id(),type:'ticket',deletedAt:now,payload:clone(t)},...arr(d.trash)];patch.workTickets=workTickets.filter(x=>x.id!==t.id);break;}
 case 'saveLevel':{const key=op.key;requireValid(['workTicketTypes','workUrgencies','workDifficulties'].includes(key),'Barème inconnu.');const list=clone(levels(d,key));const p=op.data;requireValid(name(p.name,100),'Nom obligatoire.');const n=Number(p.pointValue);requireValid(Number.isFinite(n)&&n>=0&&n<=100000,'Valeur invalide.');const value={id:p.id||id(),name:name(p.name,100),color:/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#64748b',pointMode:p.pointMode==='multiply'?'multiply':'add',pointValue:n};const pos=list.findIndex(x=>x.id===value.id);if(op.createOnly){requireValid(pos<0,'Ce barème existe déjà.');requireValid(!list.some(x=>equalName(x.name,value.name)),'Ce nom existe déjà.');}if(pos>=0)list[pos]={...list[pos],...value};else list.push(value);return {[key]:list};}
 case 'addCategory':{const n=name(op.name,120);requireValid(n,'Nom obligatoire.');const list=clone(arr(d.workCategories));requireValid(!list.some(c=>equalName(categoryName(c),n)),'Cette catégorie existe déjà.');return {workCategories:[...list,{name:n,color:'#64748b'}]};}
 case 'renameCategory':case 'deleteCategory':{
  const list=clone(arr(d.workCategories)),old=op.oldName,remove=op.kind==='deleteCategory',n=remove?'':name(op.name,120);
  requireValid(typeof old==='string'&&old&&list.some(c=>categoryName(c)===old),'Catégorie introuvable. Actualise la page.');
  if(!remove){requireValid(n,'Nom obligatoire.');if(n===old)return {};requireValid(!list.some(c=>categoryName(c)!==old&&equalName(categoryName(c),n)),'Cette catégorie existe déjà.');}
  const out={workCategories:remove?list.filter(c=>categoryName(c)!==old):list.map(c=>categoryName(c)===old?(typeof c==='string'?n:{...c,name:n}):c)};
  // Ne modifier que les références de travail ; aucune tâche ni aucun ticket n'est supprimé.
  const changedTickets=workTickets.filter(t=>t.category===old);
  if(changedTickets.length){changedTickets.forEach(t=>{t.category=n;});out.workTickets=workTickets;}
  const tasks=clone(arr(d.tasks));let taskChanged=false;
  for(const t of tasks){if(t.scope!=='work')continue;
   const tags=Array.isArray(t.workCategoryNames)?t.workCategoryNames:(t.category&&t.category!=='Travail'?[t.category]:[]);
   if(!tags.includes(old)&&t.category!==old)continue;
   const next=[...new Set(tags.map(c=>c===old?n:c).filter(c=>typeof c==='string'&&c.trim()))];
   t.workCategoryNames=next;t.category=next[0]||'';taskChanged=true;
  }
  if(taskChanged)out.tasks=tasks;return out;
 }
 default:throw Error('Action inconnue.');
 }return patch;
}
function ownState(d){return {focus:[...new Set(arr(d?.focus).filter(x=>typeof x==='string'))],parking:arr(d?.parking).filter(x=>x&&typeof x.id==='string'),defaultPoints:Number.isFinite(d?.defaultPoints)&&d.defaultPoints>=0?d.defaultPoints:10,resume:d?.resume&&typeof d.resume==='object'&&!Array.isArray(d.resume)?d.resume:{},templates:arr(d?.templates).filter(x=>x&&typeof x.id==='string')};}
function applyOwn(d,op){const s=clone(ownState(d));switch(op.kind){
 case 'focus':s.focus=op.value?[...new Set([...s.focus,op.ticket])]:s.focus.filter(x=>x!==op.ticket);break;
 case 'park':{const n=name(op.name,500);requireValid(n,'Écris une note.');if(!s.parking.some(x=>x.id===op.id))s.parking.push({id:op.id,name:n,done:false,createdAt:iso()});break;}
 case 'parkDone':{const item=s.parking.find(x=>x.id===op.id);requireValid(item,'Note introuvable.');item.done=!!op.value;break;}
 case 'parkRemove':s.parking=s.parking.filter(x=>x.id!==op.id);break;
 case 'defaultPoints':s.defaultPoints=points(op.value);break;
 // V9 : note « où j'en suis » par ticket (vide = effacée) et modèles de réponses client.
 case 'resume':{const n=name(op.text,1000);if(n)s.resume[op.ticket]={text:n,at:iso()};else delete s.resume[op.ticket];break;}
 case 'tplSave':{const title=name(op.title,120),body=String(op.body??'').trim().slice(0,5000);requireValid(title&&body,'Titre et texte obligatoires.');const old=s.templates.find(x=>x.id===op.id);if(old)Object.assign(old,{title,body});else s.templates.push({id:op.id||id(),title,body});break;}
 case 'tplRemove':s.templates=s.templates.filter(x=>x.id!==op.id);break;
 default:throw Error('Action inconnue.');
 }return s;}
function stats(d,from='',to='9999-12-31'){let actions=0,earned=0,closed=0;const byType=Object.create(null),byCategory=Object.create(null),typeNames=new Map(levels(d,'workTicketTypes').map(x=>[x.id,x.name]));for(const t of tickets(d)){
 const list=items(t).filter(i=>i.done&&(!from||(i.doneAt&&i.doneAt>=from))&&(!i.doneAt||i.doneAt<=to));const sum=list.reduce((s,i)=>s+itemValue(d,t,i),0);actions+=list.length;earned+=sum;
 const isClosed=!!t.done&&(!from||(t.doneAt&&t.doneAt>=from))&&(!t.doneAt||t.doneAt<=to);if(isClosed)closed++;
 if(list.length||isClosed){
 const key=t.category||'Sans catégorie';const row=byCategory[key]||(byCategory[key]={actions:0,points:0,tickets:0});row.actions+=list.length;row.points=round(row.points+sum);row.tickets+=Number(isClosed);
 const typeKey=t.typeId?'type:'+t.typeId:'none';const typeRow=byType[typeKey]||(byType[typeKey]={name:typeNames.get(t.typeId)||(t.typeId?'Type non disponible':'Sans type'),actions:0,points:0,tickets:0});
 typeRow.actions+=list.length;typeRow.points=round(typeRow.points+sum);typeRow.tickets+=Number(isClosed);
 }
 }return {actions,earned:round(earned),closed,byCategory,byType};}
return {arr,clone,id,day,round,safeUrl,tickets,items,pending,cooling,waiting,scheduled,validSchedule,sortBySchedule,state,labels,levels,itemValue,ageHours,sortByAge,ticketPoints,total,apply,ownState,applyOwn,stats};
});
