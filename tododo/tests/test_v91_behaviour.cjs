// V91 : micro-étape (valeur de tâche inchangée) et journée difficile (séries protégées, malus en pause).
// Usage : node tests/test_v91_behaviour.cjs <sauvegarde.json>
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..');
const snap=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
let api;const writes={'todo-quest-v65-test-isolated':JSON.stringify(snap)};let answer='Ouvrir le fichier';
const Vue={createApp:o=>({config:{},component(){return this},mount(){api=o.setup();return this}}),reactive:x=>x,ref:x=>({value:x}),computed:fn=>({get value(){return fn()}}),watch(){},nextTick:f=>Promise.resolve(),provide(){}};
const ctx={Vue,window:{TODO_SPORT_V67:[],location:{protocol:'http:',origin:'http://local'}},document:{getElementById:()=>null,querySelector:()=>null,addEventListener(){}},navigator:{onLine:true},console,localStorage:{getItem:k=>writes[k]||null,setItem:(k,v)=>writes[k]=v},setTimeout,clearTimeout,setInterval(){},structuredClone,confirm:()=>true,prompt:()=>answer,alert(){},Date,Math,Blob,URL};
vm.createContext(ctx);
for(const n of ['01-core.js','02-catalogue.js','03-storage.js','04-task-components.js','05-application.js'])vm.runInContext(fs.readFileSync(path.join(root,'js',n),'utf8'),ctx,{filename:n});
const TaskRow=vm.runInContext('TaskRow',ctx),taskValue=vm.runInContext('taskValue',ctx);
// Micro-étape
const t=api.data.tasks.find(x=>x.status!=='done'&&!x.malus&&x.scope!=='work'&&!(x.subtasks||[]).length);
const before=taskValue({...t,status:'done'});
TaskRow.methods.addMicroStep.call({task:t});
assert.equal(t.subtasks.length,1);assert.equal(t.subtasks[0].title,'Ouvrir le fichier');
t.subtasks[0].done=true;t.status='done';
assert.equal(taskValue(t),before,'valeur identique après découpage');
// Journée difficile
const balance=api.balance.value;
api.toggleLowEnergy();assert(api.lowEnergyToday.value);
const bad=api.data.goodBadActions.find(a=>a.kind==='bad'&&!a.archived);
if(bad){api.recordGoodBadAction(bad);assert.equal(api.balance.value,balance,'malus en pause');}
assert(api.lowEnergyItems.value.length<=3);
api.toggleLowEnergy();assert(!api.lowEnergyToday.value);
// Série quotidienne : un trou couvert par une journée difficile ne casse pas la série
const h={frequency:'daily',basePoints:1,comboPoints:1,maxPoints:10,history:['2026-01-01','2026-01-03'],startDate:'2026-01-01'};
assert.equal(api.habitAwards(h)[1].streak,1);
api.data.lowEnergyDays=['2026-01-02'];
assert.equal(api.habitAwards(h)[1].streak,2);
console.log('OK V91 : micro-étape ('+before+' pts conservés), journée difficile, série protégée');
