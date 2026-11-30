'use strict';
// Cache the public app shell only; no Firebase/auth requests or user data.
const ROOT=new URL('./',self.location.href),CACHE='sportquest-shell-v26-'+ROOT.pathname;
const FILES=['index.html','catalogue.js','app.js','v2.js','firebase-config.js','sync.js','mobile.js','mobile.css','manifest.webmanifest','icon-192.png','icon-512.png'];
const URLS=FILES.map(f=>new URL(f,ROOT).href),allowed=new Set(URLS);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(URLS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('sportquest-shell-')&&k.endsWith('-'+ROOT.pathname)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const r=event.request;if(r.method!=='GET')return;
 const url=new URL(r.url);if(url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
 const key=url.pathname===ROOT.pathname&&r.mode==='navigate'?new URL('index.html',ROOT).href:url.origin+url.pathname;
 if(!allowed.has(key))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const res=await fetch(r,{cache:'no-cache'});if(res.ok)await cache.put(key,res.clone());return res}catch{const cached=await cache.match(key);return cached||Response.error()}})());
});
