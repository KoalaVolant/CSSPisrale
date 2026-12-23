/* Pisrale Quest — logique pure (testable sous Node). Données : Firestore pisraleQuestUsers/{uid}. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PisraleModel=api;})(globalThis,function(){
'use strict';
const arr=x=>Array.isArray(x)?x:[];
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
const num=x=>Number(x)||0;
const r2=n=>Math.round(num(n)*100)/100;
const str=(v,max=300)=>String(v??'').trim().slice(0,max);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const isDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''));
const isMonth=v=>/^\d{4}-\d{2}$/.test(String(v||''));
const today=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const dayDiff=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
const dateAdd=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
const monthAdd=(d,n)=>{const [y,m,dd]=d.split('-').map(Number);const t=new Date(Date.UTC(y,m-1+n,1,12));const last=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0,12)).getUTCDate();t.setUTCDate(Math.min(dd||1,last));return t.toISOString().slice(0,10);};
const monthOf=d=>String(d).slice(0,7);
const nextMonth=m=>monthAdd(m+'-01',1).slice(0,7);
const prevMonth=m=>monthAdd(m+'-01',-1).slice(0,7);
const MONTHS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const MONTHS_S=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const monthLabel=(m,short)=>{const [y,mm]=m.split('-');return (short?MONTHS_S:MONTHS)[+mm-1]+' '+y;};
const fr=d=>isDate(d)?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'';
const frs=d=>isDate(d)?d.slice(8,10)+'/'+d.slice(5,7):'';

/* ---------- Valeurs par défaut ---------- */
const DEFAULT_SECTIONS=[
 {id:'illu',name:'Illustrés',ordered:false,cats:['Avatars','Icons','Gifs','Crackships','Signatures','Premades','Moodboards']},
 {id:'mod',name:'Réel moderne',ordered:false,cats:['Avatars','Avatars duo/groupes','Icons','Gifs','Crackships','Premades','Moodboards','Signatures']},
 {id:'hist',name:'Réel historique',ordered:false,cats:['Avatars','Icons','Gifs','Crackships','Premades','Moodboards']},
 {id:'sfff',name:'Réel SFFF',ordered:false,cats:['Avatars','Icons','Gifs / Crackships','Premades','Moodboards']},
 {id:'div',name:'Divers',ordered:false,cats:['Avatars','Icons','Gifs','Premades','Moodboards']},
 {id:'code',name:'Codes',ordered:true,cats:['Signature','Fiche de lien','Fiche de liste rp','Autres codes','Fiche général','Fiche de pres','Fiche scénario','Fiche de parto','Spéciales','Template','Haut de forum']}];
const T=(group,name,step,done,forum)=>({id:'t'+(group+name).toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,24),group,name,step,done,forum});
const DEFAULT_TYPES=[
 T('Graphisme','Avatars',3,5,3),T('Graphisme','Icons',3,5,3),T('Graphisme','Signatures',3,5,3),T('Graphisme','Kit avatar / signature',4,8,5),T('Graphisme','Gifs / Crackships',3,5,3),T('Graphisme','Vidéo du forum',6,12,8),T('Graphisme','Header',6,12,8),T('Graphisme','Armoiries',4,8,5),T('Graphisme','Cartographie d’univers',8,15,10),T('Graphisme','Aesthetics / Moodboards',3,5,3),
 T('Liés aux codes','Maquettes',4,6,4),T('Liés aux codes','Ajustement de code',2,3,2),
 T('Codes personnage','Fiche rp',5,8,5),T('Codes personnage','Signature (code)',5,8,5),T('Codes personnage','Fiche de liens',5,8,5),T('Codes personnage','Fiche de liste rp',5,8,5),T('Codes personnage','Autres codes perso',5,8,5),
 T('Codes forum','Fiche réseaux sociaux / communication',8,10,6),T('Codes forum','Fiche générale et variantes',8,10,6),T('Codes forum','Fiche partenariats',8,10,6),T('Codes forum','Fiche présentation / scénario',8,10,6),T('Codes forum','Autres fiches',8,10,6),T('Codes forum','Template',8,10,6),T('Codes forum','Barre de navigation',8,10,6),T('Codes forum','Sidebar',8,10,6),T('Codes forum','Haut de forum',8,10,6),T('Codes forum','Balise stylisée',5,6,4),T('Codes forum','Autres codes forum',8,10,6),
 T('Gros projets','Kit / thème complet',15,20,12)];
const I=(text,kind)=>({id:uid(),text,kind:kind||''});
const DEFAULT_MAJ=()=>[
 {id:'news',name:'Nouveautés',bullet:'-',news:true,items:[]},
 {id:'poster',name:'POSTER',bullet:'-',items:[I('Sujet nouveautés'),I('Vérifier les boîtes à idées de création et ajouter les trucs')]},
 {id:'faire',name:'FAIRE',bullet:'*',items:[I('Changer icon'),I('Noter les changements de faceclaim réels'),I('Noter les changements de faceclaim illustrés'),I('Noter les changements de faceclaim codes'),I('Noter les changements de Existe en'),I('Modifier les trésors cachés','tresors'),I('Changer les thèmes du mois','themes'),I('Le lien des dernières news'),I('Rouvrir forum'),I('MAJ fiche new partenaire'),I('Vider Poster vos majs'),I('Faire pub')]}];
const DEFAULT_POINTS={majItem:1,majDone:20,news:2,relance:2,post:0,designStep:8,partner:5,suggestion:2,poll:3,meeting:10,event:15,tresors:3,themes:3};
const DEFAULT_RHYTHMS={modoMonths:[1,4,7,10],eventsPerYear:2,pause:[7,8],maxPaid:5,newsDays:7,relanceDays:7};
const DEFAULT_TEMPLATES={paid:['Devis + délai validés','Acompte reçu'],arrival:['Rang + accès','Présentation','Discord','Ajout à la liste de l’équipe'],event:['Sujet + règles','Annonce Discord','Rappel J-3','Résultats','Archiver le sujet'],meeting:['Fixer la date','Ordre du jour','Compte rendu']};
const ROLES=['Fondatrice','Modo','Créa graphisme','Créa code','Créa','Membre de l’équipe'];
const PAID_STATUS=[['attente','En attente'],['en_cours','En cours'],['livree','Livrée'],['archivee','Archivée']];
const FORUM_STATUS=[['attente','⏳ Attente créateur / infos'],['en_cours','🛠️ En cours'],['terminee','✅ Terminée'],['archivee','🗄️ Archivée']];
const WHO=[['moi','Moi'],['createur','Le créateur'],['demandeur','La personne qui demande'],['equipe','L’équipe (trouver un créateur)']];
const IDEA_COLS=[['idee','💭 Idées'],['sonder','🗳️ À sonder (Discord)'],['reunion','👥 Pour la réunion modo'],['faite','✅ Faites']];
const EVERY=[['7','toutes les semaines'],['14','toutes les 2 semaines'],['m1','tous les mois'],['m2','tous les 2 mois'],['m3','tous les 3 mois'],['m6','tous les 6 mois'],['m12','tous les ans']];

/* ---------- Nettoyage ---------- */
function cleanStep(s){s=obj(s);return {id:str(s.id,40)||uid(),name:str(s.name,160)||'Étape',due:isDate(s.due)?s.due:'',pts:Math.max(0,num(s.pts)),done:!!s.done,doneAt:isDate(s.doneAt)?s.doneAt:'',tasks:arr(s.tasks).map(t=>({id:str(t.id,40)||uid(),text:str(t.text,200),done:!!t.done})).filter(t=>t.text)};}
const cleanChecks=l=>arr(l).map(c=>({id:str(c&&c.id,40)||uid(),text:str(c&&c.text,200),done:!!(c&&c.done)})).filter(c=>c.text);
function clean(d){
 d=obj(d);const s=obj(d.settings);
 const sections=arr(s.sections).length?arr(s.sections).map(x=>({id:str(x.id,40)||uid(),name:str(x.name,60)||'Section',ordered:!!x.ordered,cats:arr(x.cats).map(c=>str(c,80)).filter(Boolean)})):DEFAULT_SECTIONS.map(x=>({...x,cats:[...x.cats]}));
 const types=arr(s.types).length?arr(s.types).map(t=>({id:str(t.id,40)||uid(),group:str(t.group,60)||'Autres',name:str(t.name,100)||'Type',step:Math.max(0,num(t.step)),done:Math.max(0,num(t.done)),forum:Math.max(0,num(t.forum))})):DEFAULT_TYPES.map(t=>({...t}));
 const settings={sections,types,points:{...DEFAULT_POINTS,...obj(s.points)},rhythms:{...DEFAULT_RHYTHMS,...obj(s.rhythms)},templates:{...DEFAULT_TEMPLATES,...obj(s.templates)},summerOff:false};
 for(const k in settings.points)settings.points[k]=Math.max(0,num(settings.points[k]));
 const majTemplate=arr(d.majTemplate).length?arr(d.majTemplate).map(cleanMajSection):DEFAULT_MAJ();
 const majs={};for(const [m,v] of Object.entries(obj(d.majs)))if(isMonth(m)){const x=obj(v);majs[m]={sections:arr(x.sections).map(cleanMajSection),done:!!x.done,news:arr(x.news).map(n=>({id:str(n.id,40)||uid(),text:str(n.text,300),date:isDate(n.date)?n.date:''})).filter(n=>n.text)};}
 const tresors={};for(const [m,v] of Object.entries(obj(d.tresors)))if(isMonth(m)){tresors[m]={};for(const [k,e] of Object.entries(obj(v))){const x=obj(e);if(str(x.cat))tresors[m][k]={cat:str(x.cat,80),title:str(x.title,160),link:str(x.link,400)};}}
 const themes={};for(const [m,v] of Object.entries(obj(d.themes)))if(isMonth(m)){const x=obj(v);themes[m]={insp:str(x.insp,120),reel:str(x.reel,120),illu:str(x.illu,120),code:str(x.code,120)};}
 const themeIdeas=arr(d.themeIdeas).map(i=>({id:str(i.id,40)||uid(),text:str(i.text,120),kind:['insp','reel','illu','code'].includes(i.kind)?i.kind:'insp',note:str(i.note,400),usedIn:isMonth(i.usedIn)?i.usedIn:''})).filter(i=>i.text);
 const paid=arr(d.paid).map(o=>({id:str(o.id,40)||uid(),name:str(o.name,160)||'Commande',client:str(o.client,100),contact:str(o.contact,400),typeId:str(o.typeId,40),price:str(o.price,40),deposit:str(o.deposit,40),depositPaid:!!o.depositPaid,balancePaid:!!o.balancePaid,due:isDate(o.due)?o.due:'',status:PAID_STATUS.some(x=>x[0]===o.status)?o.status:'en_cours',newsDays:Math.max(0,num(o.newsDays??7)),news:arr(o.news).filter(isDate).sort(),notes:str(o.notes,3000),steps:arr(o.steps).map(cleanStep),donePts:Math.max(0,num(o.donePts)),createdAt:isDate(o.createdAt)?o.createdAt:'',deliveredAt:isDate(o.deliveredAt)?o.deliveredAt:''}));
 const forum=arr(d.forum).map(o=>({id:str(o.id,40)||uid(),title:str(o.title,160)||'Commande',link:str(o.link,400),requester:str(o.requester,100),typeId:str(o.typeId,40),creator:str(o.creator,40),status:FORUM_STATUS.some(x=>x[0]===o.status)?o.status:'attente',due:isDate(o.due)?o.due:'',relance:isDate(o.relance)?o.relance:'',who:WHO.some(x=>x[0]===o.who)?o.who:'',whoNote:str(o.whoNote,200),pts:Math.max(0,num(o.pts)),steps:arr(o.steps).map(cleanStep),notes:str(o.notes,2000),createdAt:isDate(o.createdAt)?o.createdAt:'',doneAt:isDate(o.doneAt)?o.doneAt:''}));
 const team=arr(d.team).map(m=>({id:str(m.id,40)||uid(),name:str(m.name,80)||'Membre',role:str(m.role,60),joined:isDate(m.joined)?m.joined:'',birthday:/^\d{2}-\d{2}$/.test(m.birthday)?m.birthday:'',basePosts:Math.max(0,Math.floor(num(m.basePosts))),lastPost:isDate(m.lastPost)?m.lastPost:'',posts:arr(m.posts).map(p=>({id:str(p.id,40)||uid(),date:isDate(p.date)?p.date:'',link:str(p.link,400),what:str(p.what,160)})).filter(p=>p.date),relances:arr(m.relances).filter(isDate).sort(),notes:str(m.notes,2000),arrival:cleanChecks(m.arrival),left:!!m.left,noRule:!!m.noRule}));
 const pr=obj(d.partners);
 const partners={notion:str(pr.notion,400),reminders:arr(pr.reminders).map(r=>({id:str(r.id,40)||uid(),text:str(r.text,200),every:EVERY.some(x=>x[0]===r.every)?r.every:'m1',next:isDate(r.next)?r.next:today(),pause:r.pause!==false,log:arr(r.log).filter(isDate)})).filter(r=>r.text),suggestions:arr(pr.suggestions).map(x=>({id:str(x.id,40)||uid(),name:str(x.name,120),link:str(x.link,400),note:str(x.note,300),added:isDate(x.added)?x.added:'',refused:!!x.refused})).filter(x=>x.name),planned:arr(pr.planned).map(x=>({id:str(x.id,40)||uid(),date:isDate(x.date)?x.date:today(),name:str(x.name,120),done:isDate(x.done)?x.done:''}))};
 if(!pr.plan1){partners.reminders=partners.reminders.filter(r=>{if(/nouveaux partenaires/i.test(r.text)){partners.planned.push({id:uid(),date:r.next,name:'',done:''});return false;}return true;});}
 partners.plan1=true;
 if(!arr(pr.reminders).length&&!pr.init){partners.reminders=[{id:uid(),text:'Mettre à jour la fiche Notion',every:'m1',next:today(),pause:true,log:[]}];}
 partners.init=true;
 const design=arr(d.design).map(p=>({id:str(p.id,40)||uid(),name:str(p.name,160)||'Design',archived:!!p.archived,steps:arr(p.steps).map(cleanStep)}));
 const ideas=arr(d.ideas).map(i=>({id:str(i.id,40)||uid(),title:str(i.title,160),details:str(i.details,2000),link:str(i.link,400),col:IDEA_COLS.some(x=>x[0]===i.col)?i.col:'idee',by:str(i.by,80),createdAt:isDate(i.createdAt)?i.createdAt:'',pollAt:isDate(i.pollAt)?i.pollAt:'',doneAt:isDate(i.doneAt)?i.doneAt:''})).filter(i=>i.title);
 const agenda=arr(d.agenda).map(e=>({id:str(e.id,40)||uid(),kind:e.kind==='reunion'?'reunion':'event',name:str(e.name,160)||'Event',from:isDate(e.from)?e.from:'',to:isDate(e.to)?e.to:'',desc:str(e.desc,4000),links:str(e.links,1500),checklist:cleanChecks(e.checklist),pts:Math.max(0,num(e.pts)),done:!!e.done}));
 const p=obj(d.points);
 const points={log:arr(p.log).map(x=>({k:str(x.k,160),label:str(x.label,200),pts:r2(x.pts),date:isDate(x.date)?x.date:''})).filter(x=>x.k),pushed:r2(p.pushed)};
 return {settings,majTemplate,majs,tresors,themes,themeIdeas,paid,forum,team,partners,design,ideas,agenda,points};
}
function cleanMajSection(x){x=obj(x);return {id:str(x.id,40)||uid(),name:str(x.name,60)||'Section',bullet:x.bullet==='*'?'*':'-',news:!!x.news,items:arr(x.items).map(i=>({id:str(i.id,40)||uid(),text:str(i.text,300),kind:['tresors','themes'].includes(i.kind)?i.kind:'',link:str(i.link,400),done:!!i.done})).filter(i=>i.text)};}
const KEYS=['settings','majTemplate','majs','tresors','themes','themeIdeas','paid','forum','team','partners','design','ideas','agenda','points'];

/* ---------- Points ---------- */
const pointsTotal=st=>r2(st.points.log.reduce((s,x)=>s+x.pts,0));
function award(st,k,label,pts,date){if(st.points.log.some(x=>x.k===k))return 0;pts=r2(pts);if(!pts)return 0;st.points.log.push({k,label:str(label,200),pts,date:date||today()});return pts;}
function unaward(st,k){const i=st.points.log.findIndex(x=>x.k===k);if(i<0)return 0;const p=st.points.log[i].pts;st.points.log.splice(i,1);return -p;}
const monthPoints=(st,m)=>r2(st.points.log.filter(x=>x.date.startsWith(m)).reduce((s,x)=>s+x.pts,0));

/* ---------- Maj du mois ---------- */
function majFor(st,m,create){
 if(!st.majs[m]&&create)st.majs[m]={sections:st.majTemplate.map(s=>({...s,items:s.items.map(i=>({...i,id:uid(),done:false,link:''}))})),done:false,news:[]};
 return st.majs[m]||null;
}
const majCount=maj=>{const items=maj?maj.sections.filter(s=>!s.news).flatMap(s=>s.items):[];return {done:items.filter(i=>i.done).length,total:items.length};};
function tresorLines(st,m){const t=st.tresors[m]||{};return st.settings.sections.map(s=>t[s.id]?s.name+' : '+[t[s.id].cat,t[s.id].title,t[s.id].link].filter(Boolean).join(' '):'').filter(Boolean);}
function themeLines(st,m){const t=st.themes[m];if(!t)return [];return [['insp','Inspiration'],['reel','Réel'],['illu','Illustré'],['code','Code']].filter(([k])=>t[k]).map(([k,l])=>l+' : '+t[k]);}
function majMessage(st,m){
 const maj=majFor(st,m,false);if(!maj)return '';
 const out=[monthLabel(m).toUpperCase(),''];
 for(const s of maj.sections){
  if(s.news){out.push(s.name);(maj.news.length?maj.news:[]).forEach(n=>out.push('- '+n.text));out.push('');continue;}
  out.push(s.name);
  for(const i of s.items){const line=s.bullet+' '+i.text+(i.link?' : '+i.link:'');out.push(i.done?'[strike]'+line+'[/strike]':line);
   if(i.kind==='tresors')out.push(...tresorLines(st,m));if(i.kind==='themes')out.push(...themeLines(st,m));}
  out.push('');
 }
 return out.join('\n').trim();
}

/* ---------- Trésors : tours ---------- */
function cycleState(st,sec,before){
 const months=Object.keys(st.tresors).filter(m=>!before||m<before).sort();
 let used=new Map();const last=new Map();let lastCat='';
 for(const m of months){const e=st.tresors[m][sec.id];if(!e)continue;lastCat=e.cat;last.set(e.cat,m);
  if(!sec.cats.includes(e.cat))continue;
  if(!used.has(e.cat))used.set(e.cat,m);
  if(sec.cats.every(c=>used.has(c)))used=new Map();
 }
 let proposal='';
 if(sec.ordered){const i=sec.cats.indexOf(lastCat);proposal=sec.cats.length?sec.cats[(i+1)%sec.cats.length]:'';}
 else{const free=sec.cats.filter(c=>!used.has(c));proposal=free.slice().sort((a,b)=>(last.get(a)||'').localeCompare(last.get(b)||'')||sec.cats.indexOf(a)-sec.cats.indexOf(b))[0]||sec.cats[0]||'';}
 return {used,last,proposal,lastCat};
}
function repeatedTitle(st,secId,title,m){title=str(title).toLowerCase();if(!title)return '';return Object.keys(st.tresors).sort().reverse().find(x=>x!==m&&str(st.tresors[x][secId]?.title).toLowerCase()===title)||'';}

/* ---------- Thèmes ---------- */
function themeSuggest(st,kind,m){
 const cats=kind==='illu'?(st.settings.sections.find(s=>s.id==='illu')?.cats||[]):kind==='code'?(st.settings.sections.find(s=>s.id==='code')?.cats||[]):[...new Set(st.settings.sections.filter(s=>['mod','hist','sfff'].includes(s.id)).flatMap(s=>s.cats))];
 const count=c=>Object.entries(st.themes).filter(([k])=>k<m).filter(([,t])=>str(t[kind]).toLowerCase()===c.toLowerCase()).length;
 const lastUse=c=>Object.keys(st.themes).filter(k=>k<m&&str(st.themes[k][kind]).toLowerCase()===c.toLowerCase()).sort().pop()||'';
 return cats.slice().sort((a,b)=>count(a)-count(b)||lastUse(a).localeCompare(lastUse(b)))[0]||'';
}

/* ---------- Équipe ---------- */
function memberPosts(m){return m.basePosts+m.posts.length;}
function memberLast(m){return [m.lastPost,...m.posts.map(p=>p.date)].filter(Boolean).sort().pop()||'';}
function memberDeadline(m){
 if(m.left||m.noRule)return null;
 const n=memberPosts(m),last=memberLast(m);
 if(n===0){if(!m.joined)return null;return {date:monthAdd(m.joined,6),rule:'0 post : 6 mois après l’inscription'};}
 const from=last||m.joined;if(!from)return null;
 if(n<5)return {date:monthAdd(from,3),rule:n+' post'+(n>1?'s':'')+' : 1 post tous les 3 mois (jusqu’à 5)'};
 return {date:monthAdd(from,18),rule:'5 posts et plus : relance tous les 18 mois'};
}
function memberState(m,t=today()){
 const dl=memberDeadline(m);if(!dl)return {kind:'none',label:m.left?'parti·e':'—',dl:null};
 const rel=m.relances.filter(r=>r>=dateAdd(dl.date,-14)).pop();
 const d=dayDiff(t,dl.date);
 if(rel)return {kind:'ok',label:'relancé·e le '+frs(rel),dl};
 if(d<0)return {kind:'late',label:'à relancer (depuis le '+frs(dl.date)+')',dl};
 if(d<=14)return {kind:'soon',label:'délai le '+frs(dl.date),dl};
 return {kind:'ok',label:fr(dl.date),dl};
}
function nextBirthday(bd,t=today()){if(!bd)return '';let d=t.slice(0,4)+'-'+bd;if(d<t)d=(+t.slice(0,4)+1)+'-'+bd;return d;}

/* ---------- Rappels ---------- */
function nextEvery(date,every){if(/^m\d+$/.test(every))return monthAdd(date,+every.slice(1));return dateAdd(date,num(every)||30);}
function skipPause(st,date,r){if(!r.pause||!st.settings.summerOff)return date;const p=st.settings.rhythms.pause||[];let d=date,g=0;while(p.includes(+d.slice(5,7))&&g++<12)d=monthAdd(d.slice(0,8)+'01',1);return d;}

/* ---------- Commandes ---------- */
const typeOf=(st,id)=>st.settings.types.find(t=>t.id===id)||null;
const currentStep=o=>o.steps.find(s=>!s.done)||null;
const activePaid=st=>st.paid.filter(o=>o.status==='en_cours');
function newsDue(o){if(o.status!=='en_cours'||!o.newsDays)return '';const last=o.news[o.news.length-1]||o.createdAt;return last?dateAdd(last,o.newsDays):'';}
function autoWho(o){if(o.status==='attente')return o.creator?'demandeur':'equipe';if(o.creator==='moi')return 'moi';return 'createur';}

/* ---------- Agenda ---------- */
function quarterOf(m){return Math.floor((+m.slice(5,7)-1)/3);}
function meetingsMissing(st,year){const months=st.settings.rhythms.modoMonths||[];return months.filter(mm=>!st.agenda.some(e=>e.kind==='reunion'&&e.from&&e.from.startsWith(year+'-')&&quarterOf(e.from)===Math.floor((mm-1)/3)));}

/* ---------- À ne pas rater ---------- */
function upcoming(st,t=today()){
 const out=[];const add=(icon,text,date,go,extra)=>{const d=date?dayDiff(t,date):0;out.push({icon,text,date,d,go,...extra});};
 for(const o of activePaid(st)){
  const nd=newsDue(o);if(nd&&dayDiff(t,nd)<=1)add('💸',o.name+(o.client?' ('+o.client+')':'')+' : news au client',nd,'payantes:'+o.id);
  const s=currentStep(o);if(s&&s.due&&dayDiff(t,s.due)<=3)add('💸',o.name+' : '+s.name,s.due,'payantes:'+o.id);
  if(o.due&&dayDiff(t,o.due)<=5)add('💸',o.name+' : date limite',o.due,'payantes:'+o.id);
 }
 for(const o of st.forum.filter(o=>o.status==='attente'||o.status==='en_cours')){
  if(o.relance&&dayDiff(t,o.relance)<=2)add('🎁',o.title+' : relancer '+whoLabel(st,o),o.relance,'forum:'+o.id);
  else if(o.due&&dayDiff(t,o.due)<0)add('🎁',o.title+' : délai dépassé',o.due,'forum:'+o.id);
 }
 const m=monthOf(t);const maj=st.majs[m];const c=majCount(maj);
 if(!maj||!maj.done){const end=monthAdd(m+'-01',1);add('🗓️','Maj de '+monthLabel(m)+(maj?' : '+(c.total-c.done)+' case(s) restante(s)':' : pas commencée'),dateAdd(end,-1),'maj');}
 const nm=nextMonth(m);
 if(dayDiff(t,nm+'-01')<=10){const th=st.themes[nm];if(!th||!th.insp||!th.reel||!th.illu||!th.code)add('🎭','Thèmes de '+monthLabel(nm)+' à choisir',dateAdd(nm+'-01',-1),'themes');}
 for(const mb of st.team.filter(x=>!x.left)){
  const b=nextBirthday(mb.birthday,t);if(b&&dayDiff(t,b)<=7)add('🎂','Anniversaire de '+mb.name,b,'equipe:'+mb.id);
  const s=memberState(mb,t);if(s.kind==='late'||s.kind==='soon')add('👥','Relancer '+mb.name+' sur Discord ('+memberPosts(mb)+' post'+(memberPosts(mb)>1?'s':'')+')',s.dl.date,'equipe:'+mb.id);
 }
 for(const r of st.partners.reminders)if(dayDiff(t,r.next)<=3)add('🤝',r.text,r.next,'partenaires');
 for(const x of st.partners.planned||[])if(!x.done&&dayDiff(t,x.date)<=3)add('🤝','Ajoute un parto'+(x.name?' : '+x.name:''),x.date,'partenaires');
 for(const e of st.agenda.filter(e=>!e.done&&e.from))if(dayDiff(t,e.from)<=14&&dayDiff(t,e.to||e.from)>=-3)add(e.kind==='reunion'?'👥':'🎉',e.name,e.from,'agenda:'+e.id);
 for(const i of st.ideas.filter(i=>i.col==='sonder'&&i.pollAt))if(dayDiff(i.pollAt,t)>=7)add('🗳️','Sondage « '+i.title+' » à clôturer',dateAdd(i.pollAt,7),'idees');
 for(const p of st.design.filter(p=>!p.archived)){const s=currentStep(p);if(s&&s.due&&dayDiff(t,s.due)<=3)add('🎨',p.name+' : '+s.name,s.due,'design');}
 return out.sort((a,b)=>a.d-b.d);
}
function whoLabel(st,o){const w=o.who||autoWho(o);if(w==='createur'){const mb=st.team.find(x=>x.id===o.creator);return mb?mb.name+' (créateur)':'le créateur';}return {moi:'moi',demandeur:o.requester?o.requester+' (demandeur)':'la personne qui demande',equipe:'l’équipe'}[w]||'';}
function whenLabel(d){return d<-1?'en retard ('+(-d)+' j)':d===-1?'hier':d===0?'aujourd’hui':d===1?'demain':'dans '+d+' j';}

return {arr,obj,num,r2,str,uid,isDate,isMonth,today,dayDiff,dateAdd,monthAdd,monthOf,nextMonth,prevMonth,monthLabel,fr,frs,MONTHS_S,
 DEFAULT_SECTIONS,DEFAULT_TYPES,DEFAULT_POINTS,ROLES,PAID_STATUS,FORUM_STATUS,WHO,IDEA_COLS,EVERY,KEYS,
 clean,pointsTotal,award,unaward,monthPoints,majFor,majCount,majMessage,tresorLines,cycleState,repeatedTitle,themeSuggest,
 memberPosts,memberLast,memberDeadline,memberState,nextBirthday,nextEvery,skipPause,typeOf,currentStep,activePaid,newsDue,autoWho,whoLabel,whenLabel,
 meetingsMissing,quarterOf,upcoming};
});
