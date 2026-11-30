'use strict';
// Shared desktop/mobile application. Only the in-progress guided session is kept in this tab.
const GUIDE_DRAFT_KEY='fitquest-guided-draft-v25';
let screenLock=null,screenRequested=false,installPrompt=null;
function isGuidedPage(){return page==='sport'&&sportTab==='sessions'&&!!draft?.readyId}
function persistGuide(){try{if(draft?.readyId)sessionStorage.setItem(GUIDE_DRAFT_KEY,JSON.stringify({draft,restEnd,savedAt:Date.now()}));else sessionStorage.removeItem(GUIDE_DRAFT_KEY)}catch{}}
function restoreGuide(){
 try{const raw=JSON.parse(sessionStorage.getItem(GUIDE_DRAFT_KEY)||'null'),d=raw?.draft;
 if(!d||Date.now()-raw.savedAt>12*3600000||!READY_SESSIONS.some(p=>p.id===d.readyId)||!Array.isArray(d.exercises)||d.exercises.length<1||d.exercises.length>60||!d.exercises.every(e=>CATALOG.some(x=>x.id===e.id)&&Number.isFinite(e.seconds)&&e.seconds>0&&Number.isFinite(e.restAfter)&&e.restAfter>=0&&typeof e.done==='boolean')||!Number.isInteger(d.active)||d.active<0||d.active>d.exercises.length||!Number.isFinite(d.startedAt))return;
 const p=READY_SESSIONS.find(p=>p.id===d.readyId);draft={...d,name:p.name,level:p.level,type:p.type,kind:'program'};restEnd=Number.isFinite(raw.restEnd)&&raw.restEnd>Date.now()?raw.restEnd:0;
 if(restEnd)restTimer=setInterval(showTimer,200);
 }catch{}
}
function mobileStepTop(){if(window.matchMedia('(max-width: 720px)').matches)window.scrollTo({top:0,behavior:'instant'})}
function updateWakeButton(){const b=document.getElementById('wakeButton');if(b){b.hidden=!('wakeLock' in navigator);b.textContent=screenLock&&!screenLock.released?'☀ Écran maintenu allumé':'☀ Garder l’écran allumé';b.setAttribute('aria-pressed',String(screenRequested))}}
async function requestSessionWake(){if(!screenRequested||!isGuidedPage()||document.visibilityState!=='visible'||!navigator.wakeLock||screenLock&&!screenLock.released)return;try{const lock=await navigator.wakeLock.request('screen');if(!screenRequested||!isGuidedPage()){await lock.release();return}screenLock=lock;lock.addEventListener('release',()=>{if(screenLock===lock)screenLock=null;updateWakeButton()});updateWakeButton()}catch{screenRequested=false;updateWakeButton();toast('Le maintien de l’écran allumé est indisponible.')}} 
function releaseSessionWake(){screenRequested=false;const lock=screenLock;screenLock=null;if(lock&&!lock.released)lock.release().catch(()=>{});updateWakeButton()}
async function toggleSessionWake(){if(screenRequested){releaseSessionWake();return}screenRequested=true;await requestSessionWake();updateWakeButton()}
function mobileAfterRender(){document.body.classList.toggle('guided-mode',isGuidedPage());if(!isGuidedPage()&&screenRequested)releaseSessionWake();updateWakeButton();persistGuide()}
function openInstallHelp(){if(installPrompt){const e=installPrompt;installPrompt=null;Promise.resolve(e.prompt()).catch(()=>{});return}modal('Installer sur le téléphone','<div class="stack"><p><b>Android (Chrome)</b><br>Ouvre le menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p><p><b>iPhone (Safari)</b><br>Ouvre Partager, puis « Sur l’écran d’accueil ».</p><p class="muted">Même application, mêmes données. Connecte-toi avec le même compte Google et attends la synchronisation. Une connexion est nécessaire pour Firebase.</p><button class="btn primary" onclick="closeModal()">Compris</button></div>')}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
window.addEventListener('pagehide',persistGuide);
document.addEventListener('visibilitychange',()=>{persistGuide();if(document.visibilityState==='visible'){showTimer();requestSessionWake()}});
restoreGuide();mobileAfterRender();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('Mode hors ligne non installé',err));
if(new URLSearchParams(location.search).get('view')==='weight')goWeight();
