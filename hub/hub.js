/* Hub des Quests : bouton (à la place de l'emoji du titre) qui ouvre la liste de toutes les applis.
   À inclure dans chaque appli : <script src="…/hub/hub.js" defer></script> */
(()=>{
'use strict';
const me=document.currentScript||[...document.scripts].find(s=>/hub\/hub\.js/.test(s.src));
const BASE=new URL('../',me?me.src:location.href).href;
const APPS=[
 {id:'tododo',path:'tododo/',icon:'✅',name:'To Do Quest',desc:'Tâches, habitudes, repas, budget, RP…',color:'#db2777'},
 {id:'tododo-m',path:'tododo/mobile/',icon:'📱',name:'To Do Quest mobile',desc:'La version téléphone',color:'#be185d'},
 {id:'vacances',path:'vacances/',icon:'🌴',name:'Vacances Quest',desc:'La version vacances',color:'#0d9488'},
 {id:'pisrale',path:'pisrale/',icon:'🌸',name:'Pisrale Quest',desc:'Le forum Pisrale',color:'#831843'},
 {id:'persos',path:'persos/',icon:'🎭',name:'Mes persos',desc:'Les fiches de tous tes persos',color:'#7c3aed'},
 {id:'ticket',path:'ticketquest/',icon:'🎫',name:'Ticket Quest',desc:'Les tickets du boulot',color:'#0891b2'},
 {id:'fit',path:'fitquest/',icon:'🏋️',name:'Fit Quest',desc:'Sport et poids',color:'#16a34a'}];
const here=location.href;
const current=APPS.slice().sort((a,b)=>b.path.length-a.path.length).find(a=>here.startsWith(BASE+a.path));
const css=`.qhub-btn{all:unset;box-sizing:border-box;cursor:pointer;display:inline-grid;place-items:center;width:1.6em;height:1.6em;border-radius:.45em;font-size:1em;line-height:1;margin-right:.3em;vertical-align:middle;transition:background .15s}.qhub-btn:hover,.qhub-btn[aria-expanded=true]{background:#ffffff33;box-shadow:0 0 0 1.5px currentColor inset}
.qhub-panel{position:fixed;z-index:2147483000;width:min(330px,calc(100vw - 16px));background:#fff;color:#1e293b;border-radius:16px;box-shadow:0 18px 50px #0f172a55;padding:8px;font:14px/1.35 Inter,system-ui,sans-serif;display:none}.qhub-panel.on{display:block}
.qhub-panel a{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:11px;color:#1e293b;text-decoration:none;border-left:4px solid var(--c)}.qhub-panel a:hover{background:#f1f5f9}.qhub-panel a.cur{background:#fdf2f8;font-weight:700}
.qhub-panel a i{font-style:normal;font-size:20px;width:26px;text-align:center}.qhub-panel a small{display:block;color:#64748b;font-size:12px;font-weight:400}.qhub-panel .qhub-h{display:flex;justify-content:space-between;align-items:center;padding:4px 8px 6px;font-weight:800;color:#831843;font-size:13px}.qhub-panel .qhub-h a{border:0;padding:3px 8px;font-size:12px;color:#be185d}`;
function build(){
 if(document.querySelector('.qhub-panel'))return;
 const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
 const p=document.createElement('div');p.className='qhub-panel';p.setAttribute('role','menu');
 p.innerHTML='<div class="qhub-h">🧭 Mes Quests <a href="'+BASE+'hub/">Ouvrir le hub ↗</a></div>'+APPS.map(a=>'<a role="menuitem" href="'+BASE+a.path+'" class="'+(current&&current.id===a.id?'cur':'')+'" style="--c:'+a.color+'"><i>'+a.icon+'</i><span>'+a.name+'<small>'+a.desc+'</small></span></a>').join('');
 document.body.appendChild(p);
 document.addEventListener('click',e=>{if(!p.contains(e.target)&&!e.target.closest('.qhub-btn'))close();},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 window.addEventListener('resize',close);
}
function close(){const p=document.querySelector('.qhub-panel');if(p)p.classList.remove('on');document.querySelectorAll('.qhub-btn').forEach(b=>b.setAttribute('aria-expanded','false'));}
function toggle(btn){build();const p=document.querySelector('.qhub-panel');const open=!p.classList.contains('on');close();if(!open)return;
 const r=btn.getBoundingClientRect();p.style.top=Math.min(r.bottom+6,innerHeight-60)+'px';p.style.left=Math.max(8,Math.min(r.left,innerWidth-338))+'px';p.classList.add('on');btn.setAttribute('aria-expanded','true');}
function makeBtn(label){const b=document.createElement('button');b.type='button';b.className='qhub-btn';b.textContent=label;b.title='Toutes mes Quests';b.setAttribute('aria-label','Toutes mes Quests');b.setAttribute('aria-expanded','false');
 b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();toggle(b);});return b;}
/* Où mettre le bouton : un élément [data-hub] (l'emoji du titre) ou, sinon, avant le titre de l'appli. */
const TARGETS=['.tqm-brand','.app-title','.topbar .brand','.sidebar .brand .mark','.brand'];
function place(){
 const marks=document.querySelectorAll('[data-hub]:not(.qhub-done)');
 marks.forEach(m=>{const b=makeBtn(m.textContent.trim()||'🧭');m.replaceWith(b);b.classList.add('qhub-done');});
 if(document.querySelector('.qhub-btn'))return;
 for(const sel of TARGETS){const el=[...document.querySelectorAll(sel)].find(x=>x.offsetParent!==null);if(!el)continue;
  const b=makeBtn(current?current.icon:'🧭');
  if(sel==='.sidebar .brand .mark'){el.replaceWith(b);b.style.cssText='width:38px;height:38px;font-size:22px;background:#c6f36e22;border-radius:12px;margin:0';}
  else if(el.tagName==='A'){el.parentNode.insertBefore(b,el);}
  else el.insertBefore(b,el.firstChild);
  return;}
}
function start(){place();new MutationObserver(()=>{if(!document.querySelector('.qhub-btn')||[...document.querySelectorAll('.qhub-btn')].every(b=>b.offsetParent===null))place();}).observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
window.QuestHub={apps:APPS,base:BASE};
})();
