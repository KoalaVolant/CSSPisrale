/* Mes persos V1 — fiche de tous mes persos (anciens ou pas). Données : Firestore persoQuestUsers/{uid}. */
(()=>{
'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const norm=s=>String(s??'').trim().toLowerCase();
const PALETTE=['#be123c','#0891b2','#7c3aed','#ca8a04','#ea580c','#16a34a','#db2777','#2563eb','#0f766e','#9333ea'];
const hashColor=s=>{let h=0;for(const ch of String(s))h=(h*31+ch.codePointAt(0))>>>0;return PALETTE[h%PALETTE.length];};
const TYPES=[['short','Info courte'],['choice','Liste (choix, en pastille)'],['long','Texte long'],['bullets','Liste à puces'],['date','Date'],['url','Lien (URL)'],['perso','Un autre de mes persos']];
const DEFAULT_FIELDS=[
 {id:'age',label:'Âge',type:'short',section:'info',onCard:false},
 {id:'gender',label:'Genre',type:'choice',section:'info',onCard:true},
 {id:'race',label:'Race / espèce',type:'choice',section:'info',onCard:true},
 {id:'classe',label:'Classe',type:'choice',section:'info',onCard:true},
 {id:'job',label:'Métier',type:'short',section:'info',onCard:true},
 {id:'orient',label:'Orientation sexuelle / romantique',type:'short',section:'info',onCard:true},
 {id:'forum',label:'Forum / plateforme',type:'choice',section:'info',onCard:true},
 {id:'created',label:'Date de création',type:'date',section:'info',onCard:false},
 {id:'faceclaim',label:'Avatar (origine)',type:'short',section:'info',onCard:true},
 {id:'variant',label:'Variant de',type:'perso',section:'info',onCard:true},
 {id:'sheet',label:'Lien de la fiche (Google Drive…)',type:'url',section:'info',onCard:false},
 {id:'powers',label:'Pouvoirs / armes',type:'long',section:'block',onCard:true},
 {id:'character',label:'Caractère',type:'long',section:'block',onCard:false},
 {id:'traits',label:'Particularités',type:'bullets',section:'block',onCard:false},
 {id:'know',label:'À savoir vraiment',type:'bullets',section:'block',onCard:false,key:true},
 {id:'family',label:'Famille',type:'bullets',section:'block',onCard:false},
];
const imgUrl=u=>{u=String(u||'').trim();let m=u.match(/^https?:\/\/(?:www\.)?zupimages\.net\/viewer\.php\?id=([\w\/.\-]+)/i);if(m)return 'https://zupimages.net/up/'+m[1];m=u.match(/^https?:\/\/(?:www\.|m\.)?imgur\.com\/(?!a\/|gallery\/)([A-Za-z0-9]{5,8})(?:[?#].*)?$/);if(m)return 'https://i.imgur.com/'+m[1]+'.png';return u;};
const safeUrl=u=>{u=String(u||'').trim();return /^https?:\/\//i.test(u)?u.slice(0,600):'';};
const isColor=c=>/^#[0-9a-f]{6}$/i.test(String(c||''));

/* ---------- État ---------- */
let st=clean({});
let ui={display:localStorage.getItem('mes-persos-display')||'rows',view:'all',q:'',group:'',sort:'manual',open:'',edit:false,panel:'',viewDraft:null};
let auth=null,db=null,ref=null,unsub=null,user=null,demo=false,saveTimer=null,rpData=null;
const CACHE='mes-persos-v1-cache';

function clean(d){
 d=d&&typeof d==='object'?d:{};
 const stored=Array.isArray(d.fields)?d.fields.filter(f=>f&&f.id):[];
 const meta=stored.find(f=>f.id==='__meta');let ver=Number(d.ver)||Number(String(meta?.label||'').replace(/\D/g,''))||1;
 let fields=stored.filter(f=>f.id!=='__meta');
 if(!fields.length){fields=DEFAULT_FIELDS.map(f=>({...f}));ver=2;}
 if(ver<2){const pw=fields.find(f=>f.id==='powers');if(pw){pw.type='long';pw.section='block';}
  ['created','faceclaim','variant','sheet'].forEach(id=>{if(!fields.some(f=>f.id===id)){const def=DEFAULT_FIELDS.find(f=>f.id===id);const at=fields.findIndex(f=>f.section==='block'||f.id==='powers');if(at<0)fields.push({...def});else fields.splice(at,0,{...def});}});ver=2;}
 fields=fields.filter(f=>f&&f.id&&f.label).map(f=>({id:String(f.id),label:String(f.label).slice(0,80),type:TYPES.some(t=>t[0]===f.type)?f.type:'short',section:f.section==='block'?'block':'info',onCard:!!f.onCard,hidden:!!f.hidden,key:!!f.key}));
 const persos=(Array.isArray(d.persos)?d.persos:[]).filter(p=>p&&p.id).map(p=>({id:String(p.id),name:String(p.name||'Sans nom').slice(0,120),nickname:String(p.nickname||'').slice(0,160),color:isColor(p.color)?p.color:'',images:(Array.isArray(p.images)?p.images:[]).map(safeUrl).filter(Boolean).slice(0,4),values:p.values&&typeof p.values==='object'?Object.fromEntries(Object.entries(p.values).map(([k,v])=>[k,String(v??'').slice(0,5000)])):{}}));
 const views=(Array.isArray(d.views)?d.views:[]).filter(v=>v&&v.id&&v.name).map(v=>({id:String(v.id),name:String(v.name).slice(0,60),display:['table','cards'].includes(v.display)?v.display:'rows',group:String(v.group||''),rules:(Array.isArray(v.rules)?v.rules:[]).map(r=>({field:String(r.field||'name'),op:['contains','is','not','empty','filled'].includes(r.op)?r.op:'contains',value:String(r.value||'').slice(0,120)}))}));
 return {persos,fields,views,ver};
}
const out=()=>({persos:st.persos,views:st.views,fields:[...st.fields,{id:'__meta',label:'v'+st.ver,type:'short',section:'info',onCard:false,hidden:true,key:false}]});
const fieldById=id=>st.fields.find(f=>f.id===id);
const raw=(p,id)=>id==='name'?p.name:id==='nickname'?p.nickname:String((p.values||{})[id]||'');
const val=(p,id)=>{const v=raw(p,id),f=fieldById(id);if(f&&f.type==='perso')return v?(st.persos.find(o=>o.id===v)?.name||''):'';return v;};
const frDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().join('/'):v;
function show(p,f){const v=val(p,f.id);if(!v)return '';
 if(f.type==='choice')return chip(f,v);
 if(f.type==='date')return esc(frDate(v));
 if(f.type==='url')return /^https?:\/\//i.test(v)?'<a href="'+esc(v)+'" target="_blank" rel="noopener noreferrer" class="flink">📄 Ouvrir ↗</a>':esc(v);
 if(f.type==='perso')return '<button type="button" class="link" data-open="'+esc(raw(p,f.id))+'">'+esc(v)+' ↗</button>';
 if(f.id==='age'&&/^\d+$/.test(v.trim()))return esc(v)+' ans';
 if(f.type==='bullets')return esc(v.split('\n').map(x=>x.replace(/^\s*[-•*]\s*/,'').trim()).filter(Boolean).join(' · '));
 return esc(v).replace(/\n/g,'<br>');}
const colorOf=p=>p.color||hashColor(p.name);

/* ---------- Sauvegarde ---------- */
function changed(msg){
 localStorage.setItem(CACHE,JSON.stringify(out()));
 if(msg)toast(msg);
 render();
 if(demo||!ref)return;
 clearTimeout(saveTimer);sync('Enregistrement…');
 saveTimer=setTimeout(()=>{saveTimer=null;ref.set({...out(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()}).then(()=>sync('Synchronisé')).catch(e=>{sync(e.code==='permission-denied'?'Accès refusé : ajoute la règle Firestore (LIRE-PERSOS.txt)':'Erreur d’enregistrement');});},700);
}
function sync(t){const s=$('#sync');if(s)s.textContent=t;}
let toastT;function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),2600);}

/* ---------- Filtres et vues ---------- */
function matchRule(p,r){const v=norm(val(p,r.field)),x=norm(r.value);
 if(r.op==='empty')return !v;if(r.op==='filled')return !!v;if(r.op==='is')return v===x;if(r.op==='not')return !v.includes(x);return v.includes(x);}
function currentView(){return ui.view==='all'?null:st.views.find(v=>v.id===ui.view)||null;}
function visible(){
 const v=currentView();let l=st.persos.slice();
 if(v)l=l.filter(p=>v.rules.every(r=>matchRule(p,r)));
 const q=norm(ui.q);if(q)l=l.filter(p=>[p.name,p.nickname,...Object.values(p.values||{})].some(x=>norm(x).includes(q)));
 if(ui.sort==='name')l.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
 if(ui.sort==='age')l.sort((a,b)=>(parseFloat(val(a,'age'))||9999)-(parseFloat(val(b,'age'))||9999));
 if(ui.sort==='created')l.sort((a,b)=>(raw(a,'created')||'9999').localeCompare(raw(b,'created')||'9999'));
 return l;
}
const groupField=()=>ui.group||(currentView()?.group)||'';

/* ---------- Rendu ---------- */
const initial=p=>esc(p.name.trim().charAt(0).toUpperCase()||'?');
function imgTag(url,p,cls){return url?'<img class="'+cls+'" src="'+esc(imgUrl(url))+'" alt="'+esc(p.name)+'" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML=\'<span class=&quot;'+cls+' ph&quot;>'+initial(p)+'</span>\'">':'<span class="'+cls+' ph">'+initial(p)+'</span>';}
const chip=(f,v)=>v?'<span class="t" style="--c:'+hashColor(f.id+':'+norm(v))+'">'+esc(v)+'</span>':'';
const short=l=>l.replace(/\s*\(.*\)\s*/,'').split(/ \/ | /)[0];
function row(p){
 const age=val(p,'age'),chips=st.fields.filter(f=>!f.hidden&&f.onCard&&f.type==='choice').map(f=>chip(f,val(p,f.id))).join('');
 const info=st.fields.filter(f=>!f.hidden&&f.onCard&&f.type!=='choice'&&val(p,f.id)).map(f=>'<div class="'+(f.type==='long'||f.type==='bullets'?'wide':'')+'"><i>'+esc(short(f.label))+'</i><span>'+show(p,f)+'</span></div>').join('');
 return '<article class="prow" data-open="'+esc(p.id)+'" draggable="'+(ui.sort==='manual'&&!groupField()?'true':'false')+'" data-drag="'+esc(p.id)+'" style="--g:'+colorOf(p)+'" tabindex="0">'+imgTag(p.images[0],p,'rimg')+'<div class="rmain"><div class="rtop"><b>'+esc(p.name)+'</b><small>'+esc([p.nickname&&'« '+p.nickname+' »',age&&(/^\d+$/.test(age.trim())?age+' ans':age)].filter(Boolean).join(' · '))+'</small>'+chips+'</div>'+(info?'<div class="rinfo">'+info+'</div>':'')+'</div></article>';
}
function card(p){
 const age=val(p,'age'),chips=st.fields.filter(f=>!f.hidden&&f.onCard&&f.type==='choice').map(f=>chip(f,val(p,f.id))).join('');
 const rows=st.fields.filter(f=>!f.hidden&&f.onCard&&f.type!=='choice'&&val(p,f.id)).map(f=>'<i>'+esc(short(f.label))+'</i><span class="'+(f.type==='long'||f.type==='bullets'?'clamp':'')+'">'+show(p,f)+'</span>').join('');
 return '<article class="card" data-open="'+esc(p.id)+'" draggable="'+(ui.sort==='manual'&&!groupField()?'true':'false')+'" data-drag="'+esc(p.id)+'" style="--g:'+colorOf(p)+'" tabindex="0">'+imgTag(p.images[0],p,'cimg')+'<div class="b"><b>'+esc(p.name)+'</b><small>'+esc([p.nickname&&'« '+p.nickname+' »',age&&(/^\d+$/.test(age.trim())?age+' ans':age)].filter(Boolean).join(' · '))+'</small>'+(chips?'<div class="tags">'+chips+'</div>':'')+(rows?'<div class="mi">'+rows+'</div>':'')+'</div></article>';
}
function table(list){
 const cols=st.fields.filter(f=>!f.hidden&&f.section==='info');
 return '<div class="tablewrap"><table class="tbl"><thead><tr><th>Perso</th>'+cols.map(f=>'<th>'+esc(f.label)+'</th>').join('')+'</tr></thead><tbody>'+list.map(p=>'<tr data-open="'+esc(p.id)+'"><td><b>'+esc(p.name)+'</b></td>'+cols.map(f=>'<td>'+esc(val(p,f.id))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function listHtml(list){
 if(ui.display==='table')return table(list);
 const g=groupField(),one=ui.display==='cards'?card:row,cls=ui.display==='cards'?'grid':'rows';
 if(!g)return '<div class="'+cls+'">'+list.map(one).join('')+'</div>';
 const f=fieldById(g),groups=new Map();
 list.forEach(p=>{const k=val(p,g).trim()||'—';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);});
 return [...groups].sort((a,b)=>a[0]==='—'?1:b[0]==='—'?-1:a[0].localeCompare(b[0],'fr')).map(([k,l])=>'<h3 class="group">'+esc(f?f.label:'')+' : '+esc(k)+' · '+l.length+'</h3><div class="'+cls+'">'+l.map(one).join('')+'</div>').join('');
}
function render(){
 const main=$('#main');
 if(!user&&!demo){main.innerHTML='<div class="empty"><h1>🎭 Mes persos</h1><p>Tous tes persos, anciens ou pas, avec leur fiche.</p><p>Connecte-toi avec Google (le même compte que To Do Quest).</p><p><button class="ghost" id="demo">Essayer en démo</button></p></div>';renderOverlay();return;}
 const list=visible(),v=currentView();
 const groupable=st.fields.filter(f=>['choice','short','perso'].includes(f.type));
 main.innerHTML='<div class="ban"><span class="bi">🎭</span><div><h1>Mes persos</h1><p>'+st.persos.length+' perso(s). Clic sur un perso = sa fiche entière en grand.</p></div><div class="btns"><button class="ghost" data-panel="fields">⚙️ Champs</button><button class="primary" data-new="1">＋ Perso</button></div></div>'
  +'<div class="bar"><button class="chip'+(ui.view==='all'?' on':'')+'" data-view="all">Tous <small>'+st.persos.length+'</small></button>'
  +st.views.map(x=>'<button class="chip'+(ui.view===x.id?' on':'')+'" data-view="'+esc(x.id)+'">'+esc(x.name)+' <small>'+st.persos.filter(p=>x.rules.every(r=>matchRule(p,r))).length+'</small></button>').join('')
  +'<button class="chip add" data-panel="view">＋ Vue</button>'+(v?'<button class="chip mini" data-editview="'+esc(v.id)+'" title="Modifier la vue">✏️</button><button class="chip mini" data-delview="'+esc(v.id)+'" title="Supprimer la vue">🗑</button>':'')
  +'<span class="sp"></span><span class="seg">'+[['rows','☰ Lignes'],['cards','▦ Cartes'],['table','▤ Tableau']].map(([k,l])=>'<button class="'+(ui.display===k?'on':'')+'" data-display="'+k+'">'+l+'</button>').join('')+'</span><input id="q" type="search" placeholder="🔍 Chercher (nom, pouvoir, métier…)" value="'+esc(ui.q)+'">'
  +'<select id="group" aria-label="Grouper"><option value="">Sans groupe</option>'+groupable.map(f=>'<option value="'+esc(f.id)+'"'+(groupField()===f.id?' selected':'')+'>Grouper : '+esc(f.label)+'</option>').join('')+'</select>'
  +'<select id="sort" aria-label="Trier"><option value="manual"'+(ui.sort==='manual'?' selected':'')+'>Ordre manuel</option><option value="name"'+(ui.sort==='name'?' selected':'')+'>Trier : nom</option><option value="age"'+(ui.sort==='age'?' selected':'')+'>Trier : âge</option><option value="created"'+(ui.sort==='created'?' selected':'')+'>Trier : date de création</option></select></div>'
  +(st.persos.length?(list.length?listHtml(list):'<p class="muted">Aucun perso dans cette vue.</p>'):'<div class="empty"><p>Aucun perso pour l’instant.</p><p><button class="primary" data-new="1">＋ Mon premier perso</button> '+(rpChars().length?'<button class="ghost" data-import="1">⇩ Reprendre mes persos des RP ('+rpChars().length+')</button>':'')+'</p></div>')
  +(st.persos.length&&rpChars().some(c=>!st.persos.some(p=>norm(p.name)===norm(c.name)))?'<p class="muted"><button class="link" data-import="1">⇩ Ajouter les persos des RP qui manquent ici</button></p>':'')
  +(ui.sort==='manual'&&!groupField()&&ui.display!=='table'?'<p class="muted">Glisse un perso sur un autre pour changer l’ordre.</p>':'');
 renderOverlay();
}

/* ---------- Fiche ---------- */
function rpChars(){return (rpData?.rpMeta?.characters||[]).filter(c=>c&&c.name);}
function rpTopics(p){return (rpData?.rp||[]).filter(r=>norm(r.character)===norm(p.name)&&!['termine','abandonne'].includes(r.status));}
function bullets(p,f){
 const lines=val(p,f.id).split('\n').map(x=>x.replace(/^\s*[-•*]\s*/,'').trim()).filter(Boolean);
 return '<ul>'+lines.map(l=>{let h=esc(l);if(f.id==='family'||f.type==='bullets'){st.persos.filter(o=>o.id!==p.id&&o.name.length>2).forEach(o=>{const n=esc(o.name);if(h.includes(n))h=h.split(n).join('<button class="link" data-open="'+esc(o.id)+'">'+n+' ↗</button>');});}return '<li>'+h+'</li>';}).join('')+'</ul>';
}
function ficheView(p,list){
 const i=list.findIndex(x=>x.id===p.id),prev=list[i-1],next=list[i+1];
 const info=st.fields.filter(f=>!f.hidden&&f.section==='info'),blocks=st.fields.filter(f=>!f.hidden&&f.section==='block');
 const topics=rpTopics(p),variants=st.persos.filter(o=>st.fields.some(f=>f.type==='perso'&&raw(o,f.id)===p.id));
 const inRp=rpChars().some(c=>norm(c.name)===norm(p.name));
 return '<div class="nav">'+(prev?'<button data-open="'+esc(prev.id)+'">← '+esc(prev.name)+'</button>':'<span></span>')+'<span>'+esc(p.name)+' · '+(i+1)+' / '+list.length+'</span>'+(next?'<button data-open="'+esc(next.id)+'">'+esc(next.name)+' →</button>':'<span></span>')+'</div>'
 +'<div class="fiche" style="--g:'+colorOf(p)+'"><div class="fh"><div class="imgs">'+imgTag(p.images[0],p,'main')+'<div class="thumbs">'+p.images.slice(1).map((u,k)=>'<button data-mainimg="'+(k+1)+'" title="En faire l’image principale">'+imgTag(u,p,'th')+'</button>').join('')+'</div>'+(p.images.length>1?'<small class="muted">Clic sur une miniature = image principale.</small>':'')+'</div>'
 +'<div><div class="topf"><div><h2>'+esc(p.name)+'</h2>'+(p.nickname?'<span class="nick">« '+esc(p.nickname)+' »</span>':'')+'</div><div class="act">'+(user||demo?(inRp?'<span class="ico ok" title="Ce perso est dans Mes RP (To Do Quest et Vacances)">🎲 Dans Mes RP</span>':'<button class="ico" data-torp="'+esc(p.id)+'" title="Le rendre choisissable dans Mes RP de To Do Quest et Vacances">🎲 Ajouter à Mes RP</button>'):'')+'<button class="ico" data-edit="1">✏️ Modifier</button><button class="ico" data-del="'+esc(p.id)+'" title="Supprimer">🗑</button><button class="ico" data-close="1" title="Fermer (Échap)">✕</button></div></div>'
 +'<div class="kv">'+info.filter(f=>val(p,f.id)).map(f=>'<div'+(val(p,f.id).length>40?' class="w"':'')+'><small>'+esc(f.label)+'</small><span>'+show(p,f)+'</span></div>').join('')
 +(variants.length?'<div class="w"><small>Ses variants</small><span class="links">'+variants.map(o=>'<button type="button" class="link" data-open="'+esc(o.id)+'">'+esc(o.name)+' ↗</button>').join(' ')+'</span></div>':'')
 +(topics.length?'<div class="w"><small>Sujets RP en cours</small><span class="links">'+topics.map(r=>r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.subject)+' ↗</a>':'<em>'+esc(r.subject)+'</em>').join('')+'</span></div>':'')+'</div>'
 +(info.some(f=>!val(p,f.id))?'<p class="muted small">Vide : '+info.filter(f=>!val(p,f.id)).map(f=>esc(f.label)).join(', ')+'</p>':'')
 +'<div class="long">'+blocks.filter(f=>val(p,f.id)).map(f=>'<div class="box'+(f.key?' key':'')+(f.type==='long'&&val(p,f.id).length>300?' full':'')+'"><h4>'+esc(f.label)+'</h4>'+(f.type==='bullets'?bullets(p,f):'<p>'+show(p,f)+'</p>')+'</div>').join('')+'</div></div></div></div>';
}
function ficheEdit(p){
 const imgs=[0,1,2,3].map(k=>'<input name="img'+k+'" type="url" placeholder="'+(k?'Image '+(k+1)+' (facultatif)':'Image principale : lien https://…')+'" value="'+esc(p.images[k]||'')+'">').join('');
 const dl=f=>[...new Set(st.persos.map(o=>val(o,f.id).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
 const input=f=>{const v=raw(p,f.id);
  if(f.type==='long')return '<textarea name="f_'+esc(f.id)+'" rows="4">'+esc(v)+'</textarea>';
  if(f.type==='bullets')return '<textarea name="f_'+esc(f.id)+'" rows="4" placeholder="Une ligne = un point">'+esc(v)+'</textarea>';
  if(f.type==='date')return '<input type="date" name="f_'+esc(f.id)+'" value="'+esc(v)+'">';
  if(f.type==='url')return '<input type="url" name="f_'+esc(f.id)+'" value="'+esc(v)+'" placeholder="https://drive.google.com/…">';
  if(f.type==='perso')return '<select name="f_'+esc(f.id)+'"><option value="">—</option>'+st.persos.filter(o=>o.id!==p.id).sort((a,b)=>a.name.localeCompare(b.name,'fr')).map(o=>'<option value="'+esc(o.id)+'"'+(o.id===v?' selected':'')+'>'+esc(o.name)+'</option>').join('')+'</select>';
  if(f.type==='choice')return '<input name="f_'+esc(f.id)+'" value="'+esc(v)+'" list="dl_'+esc(f.id)+'" autocomplete="off"><datalist id="dl_'+esc(f.id)+'">'+dl(f).map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>';
  return '<input name="f_'+esc(f.id)+'" value="'+esc(v)+'">';};
 return '<div class="nav"><span></span><span>'+(p.id?'Modifier '+esc(p.name):'Nouveau perso')+'</span><span></span></div><form class="fiche edit" data-form="perso" data-id="'+esc(p.id||'')+'"><div class="fh"><div class="imgs">'+imgTag(p.images[0],p,'main')+'<div class="col">'+imgs+'<small class="muted">Lien direct de l’image (clic droit → « Copier l’adresse de l’image »). Les liens zupimages « viewer » et imgur marchent aussi.</small><label class="inl">Couleur <input name="color" type="color" value="'+esc(colorOf(p))+'"></label></div></div>'
 +'<div><div class="kv"><label class="w"><small>Prénom / nom</small><input name="name" required maxlength="120" value="'+esc(p.name==='Sans nom'?'':p.name)+'"></label><label class="w"><small>Surnom(s)</small><input name="nickname" maxlength="160" value="'+esc(p.nickname)+'"></label>'
 +st.fields.filter(f=>!f.hidden).map(f=>'<label class="'+(f.section==='block'||f.type==='long'||f.type==='bullets'||f.type==='url'?'w':'')+'"><small>'+esc(f.label)+'</small>'+input(f)+'</label>').join('')+'</div>'
 +'<div class="act end"><button class="primary">Enregistrer</button><button type="button" class="ghost" data-cancel="1">Annuler</button></div></div></div></form>';
}
function fieldsPanel(){
 const g=st.fields;
 return '<div class="panel"><div class="topf"><h2>⚙️ Les champs des fiches</h2><button class="ico" data-close="1">✕</button></div><p class="muted">Glisse ⠿ (ou ↑ ↓) pour l’ordre. « Carte » = affiché sur les mini-cartes. 👁 masque sans perdre ce qui est écrit. Les champs valent pour tous les persos.</p>'
 +['info','block'].map(sec=>'<h4 class="sect">'+(sec==='info'?'Infos courtes (cases en haut de la fiche)':'Gros blocs (en dessous)')+'</h4>'+g.map((f,i)=>f.section!==sec?'':'<div class="frow'+(f.hidden?' hid':'')+'" draggable="true" data-fdrag="'+esc(f.id)+'"><span class="grip">⠿</span><input class="flabel" data-flabel="'+esc(f.id)+'" value="'+esc(f.label)+'" aria-label="Nom du champ"><select data-ftype="'+esc(f.id)+'">'+TYPES.map(t=>'<option value="'+t[0]+'"'+(t[0]===f.type?' selected':'')+'>'+t[1]+'</option>').join('')+'</select><select data-fsec="'+esc(f.id)+'"><option value="info"'+(sec==='info'?' selected':'')+'>Case</option><option value="block"'+(sec==='block'?' selected':'')+'>Bloc</option></select><label class="inl"><input type="checkbox" data-fcard="'+esc(f.id)+'"'+(f.onCard?' checked':'')+'> Carte</label><button class="ico" data-fmove="-1" data-fid="'+esc(f.id)+'"'+(i?'':' disabled')+'>↑</button><button class="ico" data-fmove="1" data-fid="'+esc(f.id)+'"'+(i<g.length-1?'':' disabled')+'>↓</button><button class="ico" data-fhide="'+esc(f.id)+'" title="'+(f.hidden?'Afficher':'Masquer')+'">'+(f.hidden?'🙈':'👁')+'</button><button class="ico" data-fdel="'+esc(f.id)+'" title="Supprimer">🗑</button></div>').join('')).join('')
 +'<form class="addf" data-form="field"><input name="label" required maxlength="80" placeholder="Nouveau champ (ex. Signe astro, Faceclaim…)"><select name="type">'+TYPES.map(t=>'<option value="'+t[0]+'">'+t[1]+'</option>').join('')+'</select><select name="section"><option value="info">Case</option><option value="block">Bloc</option></select><button class="primary">＋</button></form></div>';
}
function viewPanel(){
 const d=ui.viewDraft,opts=[['name','Prénom / nom'],['nickname','Surnom'],...st.fields.map(f=>[f.id,f.label])];
 const OPS=[['contains','contient'],['is','est'],['not','ne contient pas'],['empty','est vide'],['filled','est rempli']];
 return '<div class="panel narrow"><div class="topf"><h2>'+(d.id?'✏️ Modifier la vue':'＋ Nouvelle vue')+'</h2><button class="ico" data-close="1">✕</button></div><p class="muted">Une vue = un filtre enregistré, qui devient un onglet en haut. Ex. « 😈 Démons » : Race / espèce contient Démon.</p>'
 +'<form data-form="view"><label>Nom de la vue <input name="name" required maxlength="60" value="'+esc(d.name)+'" placeholder="😈 Démons"></label>'
 +d.rules.map((r,k)=>'<div class="rule"><select name="rf'+k+'">'+opts.map(o=>'<option value="'+esc(o[0])+'"'+(o[0]===r.field?' selected':'')+'>'+esc(o[1])+'</option>').join('')+'</select><select name="ro'+k+'">'+OPS.map(o=>'<option value="'+o[0]+'"'+(o[0]===r.op?' selected':'')+'>'+o[1]+'</option>').join('')+'</select><input name="rv'+k+'" value="'+esc(r.value)+'" placeholder="valeur"><button type="button" class="ico" data-rdel="'+k+'">×</button></div>').join('')
 +'<p><button type="button" class="link" data-radd="1">＋ condition</button> <small class="muted">(toutes les conditions doivent être vraies)</small></p>'
 +'<div class="rule"><label class="inl">Afficher <select name="display">'+[['rows','Lignes'],['cards','Cartes'],['table','Tableau']].map(([k,l])=>'<option value="'+k+'"'+(d.display===k?' selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="inl">Grouper <select name="group"><option value="">Sans groupe</option>'+st.fields.filter(f=>['choice','short','perso'].includes(f.type)).map(f=>'<option value="'+esc(f.id)+'"'+(f.id===d.group?' selected':'')+'>'+esc(f.label)+'</option>').join('')+'</select></label></div>'
 +'<div class="act end"><button class="primary">Enregistrer la vue</button><button type="button" class="ghost" data-close="1">Annuler</button></div></form></div>';
}
function readViewDraft(){const f=document.querySelector('form[data-form=view]');if(!f)return;const fd=new FormData(f);ui.viewDraft.name=fd.get('name')||'';ui.viewDraft.display=fd.get('display');ui.viewDraft.group=fd.get('group')||'';ui.viewDraft.rules=ui.viewDraft.rules.map((r,k)=>({field:fd.get('rf'+k),op:fd.get('ro'+k),value:fd.get('rv'+k)||''}));}
function renderOverlay(){
 const o=$('#overlay');let h='';
 if(ui.panel==='fields')h=fieldsPanel();
 else if(ui.panel==='view'&&ui.viewDraft)h=viewPanel();
 else if(ui.open){const p=ui.open==='new'?{id:'',name:'',nickname:'',color:'',images:[],values:{}}:st.persos.find(x=>x.id===ui.open);if(!p){ui.open='';}else h=(ui.edit||ui.open==='new')?ficheEdit(p):ficheView(p,visible().some(x=>x.id===p.id)?visible():st.persos);}
 o.innerHTML=h?'<div class="ovl" data-backdrop="1"><div class="ovl-in">'+h+'</div></div>':'';
 document.body.classList.toggle('noscroll',!!h);
}

/* ---------- Actions ---------- */
function savePerso(f){
 const fd=new FormData(f),id=f.dataset.id;
 const name=String(fd.get('name')||'').trim();if(!name){toast('Le nom est obligatoire');return;}
 const values={};st.fields.forEach(x=>{const v=fd.get('f_'+x.id);if(v!==null)values[x.id]=String(v).trim();});
 const old=id&&st.persos.find(p=>p.id===id);
 st.fields.filter(x=>x.hidden).forEach(x=>{if(old&&old.values[x.id])values[x.id]=old.values[x.id];});
 const p={id:id||uid(),name,nickname:String(fd.get('nickname')||'').trim(),color:String(fd.get('color')||''),images:[0,1,2,3].map(k=>safeUrl(fd.get('img'+k))).filter(Boolean),values};
 if(old)Object.assign(old,p);else st.persos.push(p);
 st=clean(st);ui.open=p.id;ui.edit=false;changed(old?'Fiche enregistrée':'Perso ajouté');
}
function pushToRp(p){
 const ch={id:uid(),name:p.name,color:colorOf(p),avatar:imgUrl(p.images[0]||'')};
 if(demo){rpData.rpMeta=rpData.rpMeta||{};(rpData.rpMeta.characters=rpData.rpMeta.characters||[]).push(ch);toast('Ajouté à Mes RP (démo)');renderOverlay();return;}
 if(!db||!user)return;const uref=db.collection('users').doc(user.uid);
 db.runTransaction(async tx=>{const snap=await tx.get(uref);if(!snap.exists)throw Error('Données To Do Quest introuvables');const d=snap.data();
  const m=d.rpMeta&&typeof d.rpMeta==='object'?{characters:[],partners:[],forums:[],...d.rpMeta}:{characters:[],partners:[],forums:[]};
  if(!Array.isArray(m.characters))m.characters=[];if(m.characters.some(c=>norm(c.name)===norm(p.name)))return m;
  m.characters=[...m.characters,ch];tx.update(uref,{rpMeta:m,_by:'persos-v1',_savedAt:firebase.firestore.FieldValue.serverTimestamp()});return m;})
 .then(m=>{rpData={...(rpData||{}),rpMeta:m};toast('Ajouté à Mes RP (To Do Quest et Vacances)');renderOverlay();})
 .catch(e=>toast(e.message||'Erreur'));
}
function importRp(){
 let n=0;rpChars().forEach(c=>{if(st.persos.some(p=>norm(p.name)===norm(c.name)))return;st.persos.push({id:uid(),name:c.name,nickname:'',color:isColor(c.color)?c.color:'',images:safeUrl(c.avatar)?[safeUrl(c.avatar)]:[],values:{}});n++;});
 changed(n?n+' perso(s) repris des RP':'Rien de nouveau');
}
function moveIn(arr,fromId,toId){const a=arr.findIndex(x=>x.id===fromId),b=arr.findIndex(x=>x.id===toId);if(a<0||b<0||a===b)return false;const [x]=arr.splice(a,1);arr.splice(b,0,x);return true;}

document.addEventListener('click',e=>{
 const t=e.target;const c=(s)=>t.closest(s);
 if(t.id==='demo'){startDemo();return;}
 if(c('[data-backdrop]')&&t.matches('.ovl')){ui.open='';ui.edit=false;ui.panel='';renderOverlay();return;}
 if(c('[data-close]')){ui.open='';ui.edit=false;ui.panel='';renderOverlay();return;}
 if(c('[data-cancel]')){if(ui.open==='new')ui.open='';ui.edit=false;renderOverlay();return;}
 const op=c('[data-open]');if(op){e.preventDefault();ui.open=op.dataset.open;ui.edit=false;ui.panel='';renderOverlay();return;}
 if(c('[data-new]')){ui.open='new';ui.edit=true;ui.panel='';renderOverlay();return;}
 if(c('[data-edit]')){ui.edit=true;renderOverlay();return;}
 const dl=c('[data-del]');if(dl){const p=st.persos.find(x=>x.id===dl.dataset.del);if(p&&confirm('Supprimer la fiche de « '+p.name+' » ?')){st.persos=st.persos.filter(x=>x.id!==p.id);ui.open='';changed('Fiche supprimée');}return;}
 const mi=c('[data-mainimg]');if(mi){const p=st.persos.find(x=>x.id===ui.open);const k=+mi.dataset.mainimg;if(p&&p.images[k]){const [x]=p.images.splice(k,1);p.images.unshift(x);changed('');}return;}
 if(c('[data-import]')){importRp();return;}
 const tr=c('[data-torp]');if(tr){const p=st.persos.find(x=>x.id===tr.dataset.torp);if(p)pushToRp(p);return;}
 const vw=c('[data-view]');if(vw){ui.view=vw.dataset.view;ui.group='';const v=currentView();if(v)ui.display=v.display;render();return;}
 const dm=c('[data-display]');if(dm){ui.display=dm.dataset.display;localStorage.setItem('mes-persos-display',ui.display);render();return;}
 const pn=c('[data-panel]');if(pn){ui.panel=pn.dataset.panel;if(ui.panel==='view')ui.viewDraft={id:'',name:'',display:ui.display,group:'',rules:[{field:'race',op:'contains',value:''}]};renderOverlay();return;}
 const ev=c('[data-editview]');if(ev){const v=st.views.find(x=>x.id===ev.dataset.editview);if(v){ui.viewDraft=JSON.parse(JSON.stringify(v));if(!ui.viewDraft.rules.length)ui.viewDraft.rules.push({field:'name',op:'contains',value:''});ui.panel='view';renderOverlay();}return;}
 const dv=c('[data-delview]');if(dv){const v=st.views.find(x=>x.id===dv.dataset.delview);if(v&&confirm('Supprimer la vue « '+v.name+' » ? (les persos ne sont pas touchés)')){st.views=st.views.filter(x=>x.id!==v.id);ui.view='all';changed('Vue supprimée');}return;}
 if(c('[data-radd]')){readViewDraft();ui.viewDraft.rules.push({field:'name',op:'contains',value:''});renderOverlay();return;}
 const rd=c('[data-rdel]');if(rd){readViewDraft();ui.viewDraft.rules.splice(+rd.dataset.rdel,1);renderOverlay();return;}
 const fm=c('[data-fmove]');if(fm){const i=st.fields.findIndex(f=>f.id===fm.dataset.fid),j=i+(+fm.dataset.fmove);if(i>=0&&j>=0&&j<st.fields.length){[st.fields[i],st.fields[j]]=[st.fields[j],st.fields[i]];changed('');}return;}
 const fh=c('[data-fhide]');if(fh){const f=fieldById(fh.dataset.fhide);if(f){f.hidden=!f.hidden;changed(f.hidden?'Champ masqué (rien n’est effacé)':'Champ affiché');}return;}
 const fd=c('[data-fdel]');if(fd){const f=fieldById(fd.dataset.fdel);if(f&&confirm('Supprimer le champ « '+f.label+' » ET ce qui est écrit dedans pour tous les persos ?\n(Pour juste le cacher, utilise 👁.)')){st.fields=st.fields.filter(x=>x.id!==f.id);st.persos.forEach(p=>delete p.values[f.id]);st.views.forEach(v=>v.rules=v.rules.filter(r=>r.field!==f.id));changed('Champ supprimé');}return;}
});
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.id==='group'){ui.group=t.value;render();return;}
 if(t.id==='sort'){ui.sort=t.value;render();return;}
 if(t.dataset.flabel){const f=fieldById(t.dataset.flabel),v=t.value.trim();if(f&&v){f.label=v.slice(0,80);changed('Champ renommé');}return;}
 if(t.dataset.ftype){const f=fieldById(t.dataset.ftype);if(f){f.type=t.value;changed('');}return;}
 if(t.dataset.fsec){const f=fieldById(t.dataset.fsec);if(f){f.section=t.value;changed('');}return;}
 if(t.dataset.fcard){const f=fieldById(t.dataset.fcard);if(f){f.onCard=t.checked;changed('');}return;}
});
document.addEventListener('input',e=>{if(e.target.id==='q'){ui.q=e.target.value;const pos=e.target.selectionStart;render();const q=$('#q');q.focus();q.setSelectionRange(pos,pos);}});
document.addEventListener('submit',e=>{
 const f=e.target;e.preventDefault();
 if(f.dataset.form==='perso')savePerso(f);
 if(f.dataset.form==='field'){const fd=new FormData(f),label=String(fd.get('label')||'').trim();if(!label)return;st.fields.push({id:'c'+uid(),label,type:fd.get('type'),section:fd.get('section'),onCard:false});changed('Champ ajouté');}
 if(f.dataset.form==='view'){readViewDraft();const d=ui.viewDraft;if(!d.name.trim()){toast('Donne un nom à la vue');return;}d.rules=d.rules.filter(r=>['empty','filled'].includes(r.op)||r.value.trim());
  if(d.id){const v=st.views.find(x=>x.id===d.id);if(v)Object.assign(v,d);}else{d.id=uid();st.views.push(d);}
  ui.view=d.id;ui.display=d.display;ui.panel='';ui.viewDraft=null;st=clean(st);changed('Vue enregistrée');}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&(ui.open||ui.panel)){ui.open='';ui.edit=false;ui.panel='';renderOverlay();}
 if(ui.open&&!ui.edit&&!ui.panel&&(e.key==='ArrowLeft'||e.key==='ArrowRight')&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){const l=visible().some(x=>x.id===ui.open)?visible():st.persos,i=l.findIndex(x=>x.id===ui.open),n=l[i+(e.key==='ArrowLeft'?-1:1)];if(n){ui.open=n.id;renderOverlay();}}
 if(e.key==='Enter'&&e.target.matches('.card')){ui.open=e.target.dataset.open;renderOverlay();}
});
/* Glisser-déposer : cartes (ordre manuel) et champs */
let dragId='',dragKind='';
document.addEventListener('dragstart',e=>{const c=e.target.closest('[data-drag],[data-fdrag]');if(!c)return;if(c.dataset.fdrag){dragKind='field';dragId=c.dataset.fdrag;}else{if(c.getAttribute('draggable')!=='true')return;dragKind='card';dragId=c.dataset.drag;}c.classList.add('dragging');e.dataTransfer.effectAllowed='move';});
document.addEventListener('dragover',e=>{if(dragId&&e.target.closest(dragKind==='field'?'[data-fdrag]':'[data-drag]'))e.preventDefault();});
document.addEventListener('drop',e=>{const c=e.target.closest(dragKind==='field'?'[data-fdrag]':'[data-drag]');if(!c||!dragId)return;e.preventDefault();
 if(dragKind==='field'){const to=fieldById(c.dataset.fdrag),from=fieldById(dragId);if(to&&from&&from.section!==to.section)from.section=to.section;if(moveIn(st.fields,dragId,c.dataset.fdrag)||from)changed('');}
 else if(moveIn(st.persos,dragId,c.dataset.drag))changed('Ordre enregistré');dragId='';});
document.addEventListener('dragend',()=>{dragId='';document.querySelectorAll('.dragging').forEach(x=>x.classList.remove('dragging'));});

function openFromHash(){const m=location.hash.match(/perso=([^&]+)/);if(!m)return;const n=norm(decodeURIComponent(m[1]));const p=st.persos.find(x=>norm(x.name)===n);if(p){ui.open=p.id;ui.edit=false;ui.panel='';renderOverlay();history.replaceState(null,'',location.pathname);}else if(st.persos.length&&(user||demo)){toast('Pas encore de fiche pour « '+decodeURIComponent(m[1])+' » : crée-la avec ＋ Perso');history.replaceState(null,'',location.pathname);}}
window.addEventListener('hashchange',openFromHash);
/* ---------- Démo et Firebase ---------- */
function startDemo(){
 demo=true;user=null;
 const P=(name,nickname,color,values)=>({id:uid(),name,nickname,color,images:[],values});
 st=clean({persos:[
  P('Lilith Varenne','Lili','#be123c',{age:'27',gender:'Femme',race:'Démon',classe:'Assassin',job:'Fleuriste',orient:'Bi · aromantique',powers:'Charme, ombres mouvantes, deux dagues en os.\nPeut se rendre invisible dans le noir complet.',forum:'Elsewhere',created:'2023-05-14',faceclaim:'Original (dessin perso)',sheet:'https://drive.google.com/',character:'Charmeuse, joueuse, très loyale envers les siens.',traits:'Yeux rouges quand elle s’énerve\nParle aux plantes',know:'Personne ne sait qu’elle est démon, sauf Kaito Mori',family:'Frère : Azraël\nFille adoptive : Noor Haddad'}),
  P('Kaito Mori','Kai','#0891b2',{age:'31',gender:'Homme',race:'Humain',classe:'Garde',job:'Policier',orient:'Gay',powers:'Revolver',forum:'Elsewhere'}),
  P('Azraël','','#7c3aed',{gender:'Homme',race:'Démon',classe:'Mage noir',job:'Prince déchu',powers:'Feu noir',forum:'Elsewhere',family:'Sœur : Lilith Varenne'}),
  P('Noor Haddad','Nini','#ca8a04',{age:'19',gender:'Femme',race:'Sorcière',classe:'Druide',job:'Étudiante',forum:'Elsewhere'}),
  P('Mizu','la Pie','#db2777',{variant:'__LIL',age:'25',gender:'Femme',race:'Démon',classe:'Voleuse',job:'Espionne',powers:'Illusions',forum:'Shisui'}),
 ].map((x,i,a)=>{if(x.values.variant==='__LIL')x.values.variant=a[0].id;return x;}),views:[{id:'v1',name:'😈 Démons',display:'cards',group:'',rules:[{field:'race',op:'contains',value:'démon'}]}]});
 rpData={rp:[{subject:'Le bal masqué',character:'Lilith Varenne',status:'en_cours',url:'https://exemple.org'}],rpMeta:{characters:[{name:'Lilith Varenne'},{name:'Ren Uchiwa',color:'#ea580c'}]}};
 sync('Démo (rien n’est enregistré)');render();openFromHash();
}
function init(){
 try{const c=localStorage.getItem(CACHE);if(c)st=clean(JSON.parse(c));}catch(e){}
 render();
 try{
  if(!window.firebase||!window.FIREBASE_CONFIG)throw Error('Firebase indisponible');
  firebase.initializeApp(window.FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore();
  const btn=$('#auth');btn.disabled=false;
  btn.onclick=()=>auth.currentUser?auth.signOut():auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>toast(e.message));
  auth.onAuthStateChanged(u=>{
   if(unsub){unsub();unsub=null;}user=u;btn.textContent=u?'Déconnexion':'Connexion Google';
   if(!u){ref=null;if(!demo)sync('Non connecté');render();return;}
   demo=false;ref=db.collection('persoQuestUsers').doc(u.uid);sync('Chargement…');
   db.collection('users').doc(u.uid).get().then(s=>{const d=s.exists?s.data():{};rpData={rp:Array.isArray(d.rp)?d.rp:[],rpMeta:d.rpMeta||{}};render();}).catch(()=>{});
   unsub=ref.onSnapshot(snap=>{if(saveTimer)return;st=clean(snap.exists?snap.data():{});localStorage.setItem(CACHE,JSON.stringify(out()));sync(navigator.onLine?'Synchronisé':'Hors connexion');render();openFromHash();},
    err=>{sync(err.code==='permission-denied'?'Accès refusé : ajoute la règle Firestore (LIRE-PERSOS.txt)':'Erreur Firebase');render();});
  });
 }catch(e){sync('Hors ligne : mode démo possible');}
}
init();
})();
