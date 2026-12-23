const app = createApp({
  setup() {
    /* ---------- Données + sauvegarde auto ---------- */
    const data = reactive(loadData());
    liveData = data;
    provide('app-data', data);   // les lignes de tâches y lisent les couleurs et les niveaux

    // Toute catégorie utilisée par une tâche / récompense / objet doit exister dans la liste
    function syncCategories() {
      data.categories = normalizeCategories(data.categories);

      const known = new Set(data.categories.map(c => c.name));
      data.tasks.filter(x => x.scope !== 'work').forEach(x => {
        if (x.category && !known.has(x.category)) {
          known.add(x.category);
          data.categories.push({ name: x.category, color: '' });
        }
      });
    }
    syncCategories();
    // V85 : une erreur de stockage ne doit plus etre silencieuse.
    const localSaveError=ref('');
    const localSaveAt=ref('');
    function saveLocalData(){
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data));localSaveError.value='';localSaveAt.value=new Date().toLocaleString('fr-FR'); }
      catch(e){localSaveError.value='Sauvegarde locale impossible : '+(e?.message||'stockage indisponible');console.error('Todo Quest stockage local',e);}
    }
    saveLocalData(); // migration enregistree immediatement
    watch(data, saveLocalData, {deep:true});

    // Remplace toutes les données (import de fichier, synchro cloud)
    function applyData(src) {
      data.dailyLists=normalizeDailyLists(src.dailyLists);
      for (const k of ['ingredients','dishes','shoppingItems','trash','projectMilestones','ingredientCategories','ingredientLocations']) data[k]=Array.isArray(src[k])?src[k]:[];
      data.dishes=data.dishes.filter(x=>x&&typeof x==='object').map(x=>({...x,ingredientIds:Array.isArray(x.ingredientIds)?x.ingredientIds:[]}));
      data.ingredients=data.ingredients.filter(x=>x&&typeof x==='object').map(x=>({...x,name:String(x.name||''),category:typeof x.category==='string'&&x.category.trim()?x.category:'Sans catégorie',owned:!!x.owned,location:typeof x.location==='string'?x.location:''}));
      data.ingredientCategories=[...new Set(['Sans catégorie',...data.ingredientCategories.filter(x=>typeof x==='string'&&x.trim()),...data.ingredients.map(i=>i.category)])];
      data.ingredientLocations=[...new Set([...(data.ingredientLocations||['Congélo','Frigo','Garde-manger','Placard']).filter(x=>typeof x==='string'&&x.trim()),...data.ingredients.map(i=>i.location).filter(Boolean)])];
      data.shoppingItems.forEach(x=>{x.store=String(x.store||'');x.category=String(x.category||'Sans catégorie');x.quantity=String(x.quantity??'');});
      data.weeklyMenus = src.weeklyMenus && typeof src.weeklyMenus === 'object' && !Array.isArray(src.weeklyMenus) ? src.weeklyMenus : {};
      data.menuRules = typeof src.menuRules === 'string' ? src.menuRules : '';
      data.achievements=Array.isArray(src.achievements)?src.achievements:[];
      data.customAchievements=Array.isArray(src.customAchievements)?src.customAchievements:[];
      data.appointments=Array.isArray(src.appointments)?src.appointments:[];
      data.testNotifications=Array.isArray(src.testNotifications)?src.testNotifications:[];
      data.reminderDismissals=src.reminderDismissals&&typeof src.reminderDismissals==='object'&&!Array.isArray(src.reminderDismissals)?clone(src.reminderDismissals):{};
      data.reminderSnoozes=src.reminderSnoozes&&typeof src.reminderSnoozes==='object'&&!Array.isArray(src.reminderSnoozes)?clone(src.reminderSnoozes):{};
      data.customReminders=Array.isArray(src.customReminders)?clone(src.customReminders):[];
      data.taskListTemplates=Array.isArray(src.taskListTemplates)?clone(src.taskListTemplates):[];
      data.budgetEnvelopes=src.budgetEnvelopes&&typeof src.budgetEnvelopes==='object'?src.budgetEnvelopes:{};
      data.plannedPurchases=Array.isArray(src.plannedPurchases)?clone(src.plannedPurchases):[];
      data.plannedPurchases=data.plannedPurchases.filter(p=>p&&typeof p==='object'&&String(p.name||'').trim()).map(p=>({...p,amount:Math.max(0,Number(p.amount)||0),status:p.status||'planned'}));
      data.customRoutines=Array.isArray(src.customRoutines)?clone(src.customRoutines):[];
      data.mealLeftovers=Array.isArray(src.mealLeftovers)?clone(src.mealLeftovers):[];
      data.moodQuestions=Array.isArray(src.moodQuestions)?clone(src.moodQuestions):[];
      data.testSettings=src.testSettings&&typeof src.testSettings==='object'?src.testSettings:{contextualDashboard:true,automationEnabled:true};
      for(const k of ['alters','alterReviews','moodTypes','moodEntries','alterActivities'])data[k]=Array.isArray(src[k])?src[k]:[];
      data.alterReviewQuestions=normalizeAlterReviewQuestions(src.alterReviewQuestions);
      data.alterDays=src.alterDays&&typeof src.alterDays==='object'&&!Array.isArray(src.alterDays)?src.alterDays:{};
      data.moodReminderHour=Number.isInteger(src.moodReminderHour)?src.moodReminderHour:19;
      data.appointmentCategories=Array.isArray(src.appointmentCategories)?src.appointmentCategories:[];
      data.dashboardWidgets=Array.isArray(src.dashboardWidgets)?[...src.dashboardWidgets]:['randomNotes','habits','meals','priorities','tasks'];
      if(!data.dashboardWidgets.includes('appointments'))data.dashboardWidgets.unshift('appointments');
      ensureDashboardActions(data,src.dashboardActionsV89);
      if(!src.dashboardRoutinesV63){if(!data.dashboardWidgets.includes('routines'))data.dashboardWidgets.splice(Math.max(0,data.dashboardWidgets.indexOf('habits')+1),0,'routines');}data.dashboardRoutinesV63=true;
      data.groceryBudget=Number.isFinite(Number(src.groceryBudget))?Number(src.groceryBudget):0;
      data.eveningNotes = typeof src.eveningNotes === 'string' ? src.eveningNotes : '';
      data.lowEnergyDays = Array.isArray(src.lowEnergyDays) ? src.lowEnergyDays.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)) : [];
      data.budgetCategories = Array.isArray(src.budgetCategories) ? [...new Set([...src.budgetCategories, ...[...(src.budgetEntries||[]),...(src.budgetRecurring||[]),...(src.budgetSwile||[])].map(x=>x.category)].filter(x=>typeof x==='string'&&x.trim()))] : [...new Set([...defaultData().budgetCategories, ...[...(src.budgetEntries||[]),...(src.budgetRecurring||[]),...(src.budgetSwile||[])].map(x=>x.category)].filter(x=>typeof x==='string'&&x.trim()))];
      data.budgetEntries = Array.isArray(src.budgetEntries) ? src.budgetEntries : [];
      data.budgetRecurring = Array.isArray(src.budgetRecurring) ? src.budgetRecurring : [];
      data.budgetOverrides = src.budgetOverrides && typeof src.budgetOverrides === 'object' && !Array.isArray(src.budgetOverrides) ? src.budgetOverrides : {};
      data.budgetSwile = Array.isArray(src.budgetSwile) ? src.budgetSwile.map(x => ({...x, amount: -Math.abs(Number(x.amount) || 0)})) : [];
      data.cashEntries = Array.isArray(src.cashEntries) ? src.cashEntries : [];
      data.textareas = Array.isArray(src.textareas) ? src.textareas : [];
      data.randomNotes=Array.isArray(src.randomNotes)?src.randomNotes:[];
      data.randomNoteTypes=Array.isArray(src.randomNoteTypes)?src.randomNoteTypes:[];
      data.rp=Array.isArray(src.rp)?src.rp:[];
      data.alterDays2=src.alterDays2&&typeof src.alterDays2==='object'&&!Array.isArray(src.alterDays2)?src.alterDays2:{};
      data.learning=normalizeLearning99(src.learning);
      data.rpMeta={characters:Array.isArray(src.rpMeta?.characters)?src.rpMeta.characters:[],partners:Array.isArray(src.rpMeta?.partners)?src.rpMeta.partners:[],forums:Array.isArray(src.rpMeta?.forums)?src.rpMeta.forums:[]};
      data.dishCategories=Array.isArray(src.dishCategories)?src.dishCategories:['Sans catégorie'];
      data.dishDifficulties=Array.isArray(src.dishDifficulties)?src.dishDifficulties:[];
      data.dishTimes=Array.isArray(src.dishTimes)?src.dishTimes:[];
      data.shoppingSessions=Array.isArray(src.shoppingSessions)?src.shoppingSessions:[];
      if (data.eveningNotes.trim()) { if (!data.textareas.length) data.textareas.push({id:uid(),title:'To do du soir',content:data.eveningNotes}); data.eveningNotes=''; }
      data.usualLists = Array.isArray(src.usualLists) ? src.usualLists : [];
      data.workTicketTypes = Array.isArray(src.workTicketTypes) ? src.workTicketTypes : [];
      data.workTicketTaskTemplates = Array.isArray(src.workTicketTaskTemplates) ? src.workTicketTaskTemplates : [];
      data.workTickets = (Array.isArray(src.workTickets) ? src.workTickets : []).filter(t=>t&&typeof t==='object').map(t=>{const items=Array.isArray(t.items)?t.items:[];return {...t,items,waiting:t.done?false:(items.some(i=>!i.done)?false:!!t.waiting)};});
      // Les tickets synchronisés doivent également disposer de champs de saisie locaux.
      if (typeof ticketInputs !== 'undefined') {
        data.workTickets.forEach(t => { if (!ticketInputs[t.id]) ticketInputs[t.id] = {name:'',points:10}; });
      }
      data.tasks        = Array.isArray(src.tasks) ? src.tasks : [];
      data.tasks.forEach(t => { if (!t.scope) t.scope = t.category === 'Travail' ? 'work' : 'personal'; if (t.scope === 'work') { t.projectId=''; if(t.category==='Travail') t.category=''; } });
      migrateWorkTags(data.tasks);
      data.projects     = Array.isArray(src.projects) ? src.projects : [];
      migrateProjectUrgencies(data);
      data.rewards      = Array.isArray(src.rewards) ? src.rewards : [];
      data.rewards.forEach(r => { r.saved = Math.max(0, Math.min(Number(r.cost)||0, Number(r.saved)||0)); });
      data.inventory    = Array.isArray(src.inventory) ? src.inventory : [];
      data.categories   = normalizeCategories(src.categories).filter(c=>c.name!=='Travail');
      data.categories = data.categories.filter(c=>c.name!=='Travail');
      data.rewardCategories = normalizeCategories(src.rewardCategories || [...(src.rewards || []), ...(src.inventory || [])].map(x => x.category).filter(Boolean));
      data.habits = Array.isArray(src.habits) ? src.habits : [];
      data.goodBadActions=Array.isArray(src.goodBadActions)?clone(src.goodBadActions):[];
      data.goodBadEvents=Array.isArray(src.goodBadEvents)?clone(src.goodBadEvents):[];
      data.activities = Array.isArray(src.activities) ? src.activities : [];
      data.inventory.forEach(i=>{if(i.used&&!i.usedAt)i.usedAt=i.date||todayStr();});
      data.challenges = Array.isArray(src.challenges) ? src.challenges : [];
      data.challengeAwards = Array.isArray(src.challengeAwards) ? src.challengeAwards : [];
      data.gratitude = Array.isArray(src.gratitude) ? src.gratitude : [];
      if (src.gratitudePointsVersion !== 3) migrateGratitudePoints(data.gratitude);
      data.gratitudePointsVersion = 3;
      data.workCategories = normalizeCategories(src.workCategories);
      data.workDifficulties = Array.isArray(src.workDifficulties) ? src.workDifficulties : clone(DEFAULT_DIFFICULTIES);
      data.workUrgencies = Array.isArray(src.workUrgencies) ? src.workUrgencies : clone(Array.isArray(src.urgencies) ? src.urgencies : DEFAULT_URGENCIES);
      // V52 : appliquer aussi les données Sport / bien-être reçues via Firebase/import.
      const fresh=defaultData();
      for (const k of ['sportExercises','sportSessions','sportLocations','weightEntries','foodContainers'])
        data[k]=Array.isArray(src[k])?clone(src[k]):clone(fresh[k]);
      // V71 : reconciliation APRES chaque import/chargement distant, independante du drapeau.
      ensureSportV67(data.sportExercises);
      data.sportCatalogV67 = true;
      for (const k of ['sportGoals','sportPoints','weightSettings','foodReviews','foodCategoriesHealth','foodReminderShown'])
        data[k]=src[k] && typeof src[k]==='object' && !Array.isArray(src[k])?clone(src[k]):clone(fresh[k]);
      if(data.sportPoints.long===undefined)data.sportPoints.long=20;
      if (!src.dashboardWidgetsV58) for (const id of ['sport','foodReview','weight','wellnessReport']) if(!data.dashboardWidgets.includes(id))data.dashboardWidgets.push(id);
      data.dashboardWidgetsV58=true;
      data.urgencies    = Array.isArray(src.urgencies) ? src.urgencies : clone(DEFAULT_URGENCIES);
      data.difficulties = Array.isArray(src.difficulties) ? src.difficulties : clone(DEFAULT_DIFFICULTIES);
      data.spent        = Number(src.spent) || 0;
      data.adjust       = Number(src.adjust) || 0;
      data.archived     = Number(src.archived) || 0;
      syncCategories();
    }

    /* ---------- Budget mensuel : chaque mois est indépendant ---------- */
    const budgetMonth = ref(todayStr().slice(0, 7));
    const budgetSection = ref('month');
    const budgetCategories = computed(()=>data.budgetCategories);
    const budgetCategoryName = ref('');
    function addBudgetCategory(){
      const name=budgetCategoryName.value.trim();
      if(!name||name==='Charge récurrente'||data.budgetCategories.some(c=>c.toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr')))return;
      data.budgetCategories.push(name);budgetCategoryName.value='';
    }
    function renameBudgetCategory(oldName){
      const name=prompt('Nouveau nom de la catégorie',oldName)?.trim();
      if(!name||name===oldName||name==='Charge récurrente'||data.budgetCategories.some(c=>c!==oldName&&c.toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr')))return;
      const i=data.budgetCategories.indexOf(oldName);if(i<0)return;
      data.budgetCategories[i]=name;
      for(const collection of [data.budgetEntries,data.budgetRecurring,data.budgetSwile,data.cashEntries]) collection.forEach(x=>{if(x.category===oldName)x.category=name;});
      for(const form of [budgetEntryForm,budgetRecurringForm,budgetSwileForm,cashForm])if(form.category===oldName)form.category=name;
    }
    function deleteBudgetCategory(name){
      if(data.budgetCategories.length<=1)return;
      const used=[...data.budgetEntries,...data.budgetRecurring,...data.budgetSwile,...data.cashEntries].some(x=>x.category===name);
      if(used){alert('Catégorie utilisée : renomme-la pour conserver son historique.');return;}
      if(!confirm('Supprimer la catégorie « '+name+' » ?'))return;
      data.budgetCategories=data.budgetCategories.filter(x=>x!==name);
      for(const form of [budgetEntryForm,budgetRecurringForm,budgetSwileForm,cashForm])if(form.category===name)form.category=data.budgetCategories[0];
    }
    function moveBudgetCategory(name, delta){
      const index=data.budgetCategories.indexOf(name);
      const next=index+delta;
      if(index<0||next<0||next>=data.budgetCategories.length)return;
      const categories=[...data.budgetCategories];
      [categories[index],categories[next]]=[categories[next],categories[index]];
      data.budgetCategories=categories;
    }
    const reorderDrag = ref(null);
    function startReorder(event, kind, id){
      reorderDrag.value={kind,id};
      if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',String(id));}
    }
    function dropReorder(event, kind, targetId){
      event.preventDefault();
      const drag=reorderDrag.value;
      if(!drag||drag.kind!==kind||drag.id===targetId){reorderDrag.value=null;return;}
      const keys={budget:'budgetCategories',ticket:'workTicketTypes',workUrgency:'workUrgencies',workDifficulty:'workDifficulties',urgencies:'urgencies',difficulties:'difficulties',recurring:'budgetRecurring',swile:'budgetSwile',cash:'cashEntries',manual:'budgetEntries'};
      const key=keys[kind];if(!key){reorderDrag.value=null;return;}
      const arr=data[key];if(!Array.isArray(arr))return;
      const idOf=item=>typeof item==='string'?item:item.id;
      const from=arr.findIndex(x=>String(idOf(x))===String(drag.id)),to=arr.findIndex(x=>String(idOf(x))===String(targetId));
      if(from>=0&&to>=0){const [v]=arr.splice(from,1);arr.splice(to,0,v);}
      reorderDrag.value=null;
    }
    const budgetEntryForm = reactive({date:todayStr(),label:'',amount:null,category:'Autres'});
    const budgetRecurringForm = reactive({label:'',amount:null,category:'Abonnements',start:todayStr().slice(0,7),end:''});
    const budgetSwileForm = reactive({date:todayStr(),label:'',amount:null,category:'Alimentation'});
    const cashForm = reactive({date:todayStr(),label:'',amount:null,category:'Autres'});
    const cashBalance = computed(() => data.cashEntries.reduce((sum,x)=>sum+(Number(x.amount)||0),0));
    const cashIncome = computed(() => data.cashEntries.reduce((sum,x)=>sum+Math.max(0,Number(x.amount)||0),0));
    const cashExpenses = computed(() => data.cashEntries.reduce((sum,x)=>sum+Math.min(0,Number(x.amount)||0),0));
    function addCashEntry(){
      const amount=Number(String(cashForm.amount).replace(',','.'));
      if(!cashForm.label.trim()||cashForm.amount===null||cashForm.amount===''||!Number.isFinite(amount)||!cashForm.date)return;
      data.cashEntries.push({id:uid(),date:cashForm.date,label:cashForm.label.trim(),amount,category:cashForm.category});
      cashForm.label='';cashForm.amount=null;
    }
    function removeCashEntry(id){if(confirm('Supprimer cette opération en espèces ?'))data.cashEntries=data.cashEntries.filter(x=>x.id!==id);}
    function money(v) { return (Number(v)||0).toLocaleString('fr-FR',{style:'currency',currency:'EUR'}); }
    function shiftMonth(month,offset){const match=/^(\d{4})-(\d{2})$/.exec(month||'');if(!match)return todayStr().slice(0,7);const n=Number(match[1])*12+Number(match[2])-1+offset;const year=Math.floor(n/12);return String(year).padStart(4,'0')+'-'+String(n-year*12+1).padStart(2,'0');}
    function monthBefore(month){return shiftMonth(month,-1);}
    function monthAfter(month){return shiftMonth(month,1);}
    function changeBudgetMonth(delta){budgetMonth.value=shiftMonth(budgetMonth.value,delta);budgetEntryForm.date=budgetMonth.value+'-01';budgetSwileForm.date=budgetMonth.value+'-01';}
    const recurringForMonth=computed(()=>data.budgetRecurring.filter(r=>r.active!==false&&r.start<=budgetMonth.value&&(!r.end||r.end>=budgetMonth.value)).map(r=>{
      const k=budgetMonth.value+'|'+r.id;
      return {...r,monthlyKey:k,amount:Object.prototype.hasOwnProperty.call(data.budgetOverrides,k)?Number(data.budgetOverrides[k]):Number(r.amount)};
    }));
    function overrideRecurring(rec,evt){const n=Number(evt.target.value);if(!evt.target.value.trim()||!Number.isFinite(n))return;data.budgetOverrides[rec.monthlyKey]=n;}
    function resetRecurringOverride(rec){delete data.budgetOverrides[rec.monthlyKey];}
    function addBudgetEntry(){
      const n=Number(String(budgetEntryForm.amount).replace(',','.'));
      if(!budgetEntryForm.label.trim()||budgetEntryForm.amount===null||budgetEntryForm.amount===''||!Number.isFinite(n))return;
      data.budgetEntries.push({id:uid(),date:budgetEntryForm.date||budgetMonth.value+'-01',label:budgetEntryForm.label.trim(),amount:n,category:budgetEntryForm.category});
      budgetEntryForm.label='';budgetEntryForm.amount=null;
    }
    function addBudgetRecurring(){
      const n=Number(String(budgetRecurringForm.amount).replace(',','.'));
      if(!budgetRecurringForm.label.trim()||budgetRecurringForm.amount===null||budgetRecurringForm.amount===''||!Number.isFinite(n)||!budgetRecurringForm.start||(budgetRecurringForm.end&&budgetRecurringForm.end<budgetRecurringForm.start))return;
      data.budgetRecurring.push({id:uid(),label:budgetRecurringForm.label.trim(),amount:n,category:budgetRecurringForm.category,start:budgetRecurringForm.start,end:budgetRecurringForm.end,active:true});
      budgetRecurringForm.label='';budgetRecurringForm.amount=null;
    }
    function addBudgetSwile(){
      const n=Number(String(budgetSwileForm.amount).replace(',','.'));
      if(!budgetSwileForm.label.trim()||budgetSwileForm.amount===null||budgetSwileForm.amount===''||!Number.isFinite(n)||n>=0)return;
      data.budgetSwile.push({id:uid(),date:budgetSwileForm.date||todayStr(),label:budgetSwileForm.label.trim(),amount:n,category:budgetSwileForm.category});
      budgetSwileForm.label='';budgetSwileForm.amount=null;
    }
    function removeBudgetEntry(id){if(confirm('Supprimer cette opération ?')){const x=data.budgetEntries.find(x=>x.id===id);if(x)data.trash.unshift({id:uid(),type:'budgetEntry',deletedAt:new Date().toISOString(),payload:clone(x)});data.budgetEntries=data.budgetEntries.filter(x=>x.id!==id);}}
    function removeBudgetRecurring(id){if(confirm('Supprimer cette charge récurrente ?')){data.budgetRecurring=data.budgetRecurring.filter(x=>x.id!==id);Object.keys(data.budgetOverrides).filter(k=>k.endsWith('|'+id)).forEach(k=>delete data.budgetOverrides[k]);}}
    function removeBudgetSwile(id){if(confirm('Supprimer cet achat Swile ?')){const x=data.budgetSwile.find(x=>x.id===id);if(x)data.trash.unshift({id:uid(),type:'budgetSwile',deletedAt:new Date().toISOString(),payload:clone(x)});data.budgetSwile=data.budgetSwile.filter(x=>x.id!==id);}}
    const budgetSwileSource=computed(()=>data.budgetSwile.filter(x=>x.date?.slice(0,7)===budgetMonth.value));
    const budgetSwileNext=computed(()=>data.budgetSwile.filter(x=>x.date?.slice(0,7)===monthBefore(budgetMonth.value)));
    const budgetItems=computed(()=>[
      ...data.budgetEntries.filter(x=>x.date?.slice(0,7)===budgetMonth.value).map(x=>({...x,kind:'manual'})),
      ...recurringForMonth.value.map(x=>({...x,id:'rec-'+x.monthlyKey,date:budgetMonth.value+'-01',category:'Charge récurrente',kind:'recurring'})),
      ...budgetSwileNext.value.map(x=>({...x,id:'swile-'+x.id,amount:-Math.abs(Number(x.amount)||0)/2,label:'Swile (50 %) : '+x.label,kind:'swile'}))
    ]);
    // Affichage en liste simple, sans regroupement par catégorie.
    // Les charges automatiques sont agrégées en une seule ligne datée au début du mois.
    // Les opérations manuelles conservent strictement leur ordre de création.
    const budgetDisplayItems=computed(()=>{
      const recurring=recurringForMonth.value;
      const recurringTotal=recurring.reduce((sum,r)=>sum+(Number(r.amount)||0),0);
      const automatic=recurring.length ? [{id:'recurring-total-'+budgetMonth.value,kind:'recurring-total',label:'Charges récurrentes',category:'Charge récurrente',date:budgetMonth.value+'-01',amount:recurringTotal}] : [];
      const manual=data.budgetEntries.filter(x=>x.date?.slice(0,7)===budgetMonth.value).map(x=>({...x,kind:'manual'}));
      const swile=budgetSwileNext.value.map(x=>({...x,id:'swile-'+x.id,amount:-Math.abs(Number(x.amount)||0)/2,label:'Swile (50 %) : '+x.label,kind:'swile'}));
      const swileGrouped=swile.length ? [{id:'swile-total-'+budgetMonth.value,kind:'swile-total',label:'Swile (50 % du mois précédent)',category:'Swile',date:budgetMonth.value+'-01',amount:swile.reduce((s,x)=>s+x.amount,0)}] : [];
      return [...automatic,...swileGrouped,...manual];
    });
    const budgetSummary=computed(()=>{
      const items=budgetItems.value;
      const income=items.reduce((v,x)=>v+Math.max(0,Number(x.amount)||0),0);
      const expenses=items.reduce((v,x)=>v+Math.max(0,-(Number(x.amount)||0)),0);
      const names=[...new Set([...budgetCategories.value,'Charge récurrente',...items.map(x=>x.category)])];
      const groups=names.map(category=>({category,amount:items.filter(x=>x.category===category).reduce((v,x)=>v+Math.max(0,-(Number(x.amount)||0)),0),items:items.filter(x=>x.category===category)}));
      const categoryTotal=name=>items.filter(x=>x.category?.toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr')).reduce((v,x)=>v+Math.max(0,-(Number(x.amount)||0)),0);
      return {income,expenses,balance:income-expenses,groups,food:categoryTotal('Alimentation'),fuel:categoryTotal('Essence'),leisure:categoryTotal('Loisirs'),swileTotal:budgetSwileSource.value.reduce((v,x)=>v-Math.abs(Number(x.amount)||0),0)};
    });

    /* ---------- Préférences d'affichage (mémorisées) ---------- */
    const ui = reactive(loadUi());
    watch(ui, () => {
      try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* stockage indisponible */ }
    }, { deep: true });

    // Onglet ouvert : mémorisé avec les autres préférences
    const view = computed({ get: () => ui.tab, set: v => { ui.tab = v; } });
    function setTab(id) { view.value = id; tq93OnTab(id); nextTick(() => window.scrollTo({top:0,left:0,behavior:'instant'})); }
    const pageTitle = computed(() => view.value === 'home' ? 'Tableau de bord' : (TABS.find(t => t.id === view.value) || {}).label);
    const today = ref(todayStr());
    setInterval(() => { today.value = todayStr(); }, 60 * 1000);

    /* ---------- Notifications ---------- */
    const toast = ref('');
    let toastTimer = null;
    function notify(msg) {
      toast.value = msg;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.value = ''; }, 3000);
    }

    /* ---------- Catégories (avec couleur) ---------- */
    const categories = computed(() => data.categories.map(c => c.name));   // noms, pour les menus déroulants

    const categoryForm = reactive({ open: false, oldName: '', name: '', color: '#6366f1' });

    function openCategoryForm(name = null) {
      const found = name ? data.categories.find(c => c.name === name) : null;
      Object.assign(categoryForm, {
        open: true, oldName: name || '', name: name || '',
        color: (found && found.color) || nextColor(data.categories.length),
      });
    }

    function saveCategory() {
      const name = categoryForm.name.trim();
      if (!name) return;
      if (name.toLowerCase() === 'sans catégorie') { alert("« Sans catégorie » existe déjà : c'est la catégorie par défaut."); return; }
      const clash = data.categories.some(c => c.name.toLowerCase() === name.toLowerCase() && c.name !== categoryForm.oldName);
      if (clash) { alert('Cette catégorie existe déjà.'); return; }

      if (categoryForm.oldName) {                       // renommer : on met à jour tout ce qui l'utilise
        const old = categoryForm.oldName;
        const cat = data.categories.find(c => c.name === old);
        if (cat) { cat.name = name; cat.color = categoryForm.color; }
        data.tasks.forEach(x => { if (x.category === old) x.category = name; });
        if (filters.category === old) filters.category = name;

      } else {
        data.categories.push({ name, color: categoryForm.color });
      }
      categoryForm.open = false;
    }

    function setCategoryColor(cat, color) { cat.color = color; }

    function categoryUsage(name) {
      return {
        tasks: data.tasks.filter(t => (t.category || '') === name).length,
        rewards: 0,
      };
    }

    function deleteCategory(name) {
      const u = categoryUsage(name);
      const used = u.tasks + u.rewards;
      const msg = used
        ? `Supprimer la catégorie « ${name} » ? ${u.tasks} tâche(s) et ${u.rewards} récompense(s) passeront en « Sans catégorie ».`
        : `Supprimer la catégorie « ${name} » ?`;
      if (!confirm(msg)) return;
      data.tasks.forEach(x => { if (x.category === name) x.category = ''; });
      data.categories = data.categories.filter(c => c.name !== name);
      if (filters.category === name) filters.category = '';

    }

    /* ---------- Urgences & difficultés (niveaux modifiables, avec couleur) ---------- */
    const newLevel = reactive({ urgencies: '', difficulties: '' });
    const levelField = kind => (kind === 'urgencies' ? 'urgency' : 'difficulty');

    function levelUsage(kind, id) {
      return data.tasks.filter(t => t[levelField(kind)] === id).length;
    }

    function addLevel(kind) {
      const name = newLevel[kind].trim();
      if (!name) return;
      if (data[kind].some(l => l.name.toLowerCase() === name.toLowerCase())) { alert('Ce niveau existe déjà.'); return; }
      data[kind].push({ id: uid(), name, color: nextColor(data[kind].length) });
      newLevel[kind] = '';
    }

    function renameLevel(level, event) {
      const name = event.target.value.trim();
      if (!name) { event.target.value = level.name; return; }
      level.name = name;
    }

    function setLevelColor(level, color) { level.color = color; }

    function moveLevel(kind, index, delta) {
      const j = index + delta;
      if (j < 0 || j >= data[kind].length) return;
      const [moved] = data[kind].splice(index, 1);
      data[kind].splice(j, 0, moved);
    }

    function deleteLevel(kind, level) {
      const n = levelUsage(kind, level.id);
      const msg = n ? `Supprimer « ${level.name} » ? ${n} tâche(s) n'auront plus de niveau.` : `Supprimer « ${level.name} » ?`;
      if (!confirm(msg)) return;
      data.tasks.forEach(t => { if (t[levelField(kind)] === level.id) t[levelField(kind)] = ''; });
      data[kind] = data[kind].filter(l => l.id !== level.id);
      const fkey = kind === 'urgencies' ? 'urgency' : 'difficulty';
      if (filters[fkey] === level.id) filters[fkey] = '';
    }

    // Les niveaux sont ordonnés du PLUS FORT (en haut) au PLUS FAIBLE (en bas).
    // Aucun niveau affecté = rang 0. Les noms et les bonus de points ne déterminent pas le tri.
    const levelRank = (list, id) => {
      const index = list.findIndex(l => l.id === id);
      return index < 0 ? 0 : list.length - index;
    };

    /* ---------- V87 : bonnes/mauvaises actions, independantes des habitudes ---------- */
    const actionDraft=reactive({id:'',name:'',kind:'good',base:3,step:1,maxPerUse:5,dailyCap:20});
    const actionPeriod=ref('30');
    const actionRound=n=>Math.round((Number(n)||0)*100)/100;
    const actionsActive=computed(()=>data.goodBadActions.filter(a=>!a.archived));
    const actionEntriesFor=(a,date)=>data.goodBadEvents.filter(e=>e.actionId===a.id && (!date||e.date===date));
    const actionSpentToday=a=>actionRound(actionEntriesFor(a,today.value).reduce((sum,e)=>sum+Math.abs(Number(e.points)||0),0));
    const actionCountToday=a=>actionEntriesFor(a,today.value).length;
    const actionAwardTotal=computed(()=>actionRound(data.goodBadEvents.reduce((s,e)=>s+(Number(e.points)||0),0)));
    const actionGoodToday=computed(()=>actionRound(data.goodBadEvents.filter(e=>e.date===today.value&&e.kind==='good').reduce((s,e)=>s+(Number(e.points)||0),0)));
    const actionBadToday=computed(()=>actionRound(data.goodBadEvents.filter(e=>e.date===today.value&&e.kind==='bad').reduce((s,e)=>s+Math.abs(Number(e.points)||0),0)));
    const actionRecent=computed(()=>[...data.goodBadEvents].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||''))).slice(0,35).map(e=>({...e,title:data.goodBadActions.find(a=>a.id===e.actionId)?.name||e.name||'Action archivée'})));
    const actionPeriodStats=computed(()=>{
      const length=Number(actionPeriod.value)||0;
      const start=length?dateAdd(today.value,-length+1):'';
      const events=data.goodBadEvents.filter(e=>!start||e.date>=start);
      const items=data.goodBadActions.map(a=>{
        const matching=events.filter(e=>e.actionId===a.id);
        return {id:a.id,name:a.name,kind:a.kind,occurrences:matching.length,points:actionRound(matching.reduce((s,e)=>s+(Number(e.points)||0),0))};
      }).sort((a,b)=>b.occurrences-a.occurrences);
      const good=events.filter(e=>e.kind==='good'); const bad=events.filter(e=>e.kind==='bad');
      return {good:good.length,bad:bad.length,gain:actionRound(good.reduce((s,e)=>s+(Number(e.points)||0),0)),loss:actionRound(bad.reduce((s,e)=>s+Math.abs(Number(e.points)||0),0)),items};
    });
    function editGoodBadAction(a=null,kind='good'){
      Object.assign(actionDraft,a?{id:a.id,name:a.name,kind:a.kind,base:a.base,step:a.step,maxPerUse:a.maxPerUse,dailyCap:a.dailyCap}:{id:'',name:'',kind,base:kind==='good'?3:2,step:1,maxPerUse:kind==='good'?5:4,dailyCap:kind==='good'?20:10});
      actionDraftSign();
      setTab('actions');
    }
    // Stockage compatible V87/V88 : valeurs absolues du barème, événements signés.
    function actionDraftSign(){
      const sign=actionDraft.kind==='bad'?-1:1;
      for(const key of ['base','step','maxPerUse','dailyCap']){
        if(actionDraft[key]!==''&&Number.isFinite(Number(actionDraft[key])))actionDraft[key]=sign*Math.abs(Number(actionDraft[key]));
      }
    }
    function saveGoodBadAction(){
      const name=String(actionDraft.name||'').trim().slice(0,120);
      const raw=['base','step','maxPerUse','dailyCap'].map(k=>actionDraft[k]);
      const nums=raw.map(Number);
      const bad=actionDraft.kind==='bad';
      if(!name||raw.some(v=>v===''||v===null)||!nums.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000&&(bad||n>=0))){notify('Vérifie le nom et les valeurs du barème.');return;}
      const [base,step,maxPerUse,dailyCap]=nums.map(n=>Math.abs(n));
      if(maxPerUse<base||dailyCap<base){notify('Les plafonds doivent être au moins égaux aux points de base en valeur absolue.');return;}
      const old=data.goodBadActions.find(x=>x.id===actionDraft.id);
      if(old){Object.assign(old,{name,base,step,maxPerUse,dailyCap});notify('Action modifiée : les points passés restent identiques.');}
      else {data.goodBadActions.push({id:uid(),name,kind:actionDraft.kind==='bad'?'bad':'good',base,step,maxPerUse,dailyCap,archived:false});notify('Action ajoutée, indépendante des habitudes.');}
      Object.assign(actionDraft,{id:'',name:'',kind:'good',base:3,step:1,maxPerUse:5,dailyCap:20});
    }
    function actionNextPoints(a){
      if(!a||a.archived)return 0;
      const count=actionCountToday(a);
      const base=Math.max(0,Number(a.base)||0),step=Math.max(0,Number(a.step)||0),maxPerUse=Math.max(0,Number(a.maxPerUse)||0),dailyCap=Math.max(0,Number(a.dailyCap)||0);
      const maxToday=Math.max(0,actionRound(dailyCap-actionSpentToday(a)));
      const amount=actionRound(Math.max(0,Math.min(base+count*step,maxPerUse,maxToday)));
      return a.kind==='bad'?actionRound(Math.min(amount,Math.max(0,balance.value))):amount;
    }
    function recordGoodBadAction(a){
      if(!a||a.archived)return;
      if(a.kind==='bad'&&lowEnergyToday.value){notify('Journée difficile : les malus sont en pause aujourd’hui.');return;}
      const maxToday=Math.max(0,actionRound((Number(a.dailyCap)||0)-actionSpentToday(a)));
      const amount=actionNextPoints(a);
      data.goodBadEvents.push({id:uid(),actionId:a.id,name:a.name,kind:a.kind,date:today.value,at:new Date().toISOString(),points:a.kind==='bad'?-amount:amount});
      notify((a.kind==='bad'?'':'+' )+(a.kind==='bad'?(-amount):amount)+' pts · '+a.name+(maxToday<=0?' (plafond atteint)':''));
    }
    function undoGoodBadAction(a){
      const items=actionEntriesFor(a,today.value);
      if(!items.length)return;
      const last=items[items.length-1];
      data.goodBadEvents=data.goodBadEvents.filter(e=>e.id!==last.id);
      notify('Dernière occurrence du jour annulée ('+(last.points>=0?'+':'')+last.points+' pts).');
    }
    function toggleGoodBadArchive(a){a.archived=!a.archived;notify(a.archived?'Action archivée ; historique et points conservés.':'Action réactivée.');}

    /* ---------- Points ---------- */
    // Points des tâches terminées (bonus en +, malus en −) + points des tâches terminées puis supprimées
    const earned = computed(() =>
      data.tasks.filter(t => t.status === 'done' || (t.subtasks||[]).some(s=>s.done)).reduce((s, t) => s + taskValue(t), 0)
      + data.workTickets.reduce((sum,ticket)=>sum+(ticket.items||[]).filter(x=>x.done).reduce((s,x)=>s+ticketItemValue(ticket,x),0),0)
      + data.projectMilestones.filter(m=>milestoneDone(m)).reduce((sum,m)=>sum+Math.max(0,Number(m.points)||0),0)
      + (Number(data.archived) || 0));
    const gratitudeTotal = computed(() => Math.round(data.gratitude.reduce((sum,g) => sum+(Number(g.points)||0),0)*100)/100);
    const savedTotal = computed(() => data.rewards.reduce((sum,r)=>sum+Math.max(0,Number(r.saved)||0),0));
    const habitTotal = computed(() => Math.round(data.habits.reduce((sum,h)=>sum+habitAwards(h).reduce((s,a)=>s+a.points,0) - (h.penalties||[]).reduce((s,a)=>s+Math.max(0,Number(a.points)||0),0),0)*100)/100);
    const challengeTotal = computed(() => Math.round(data.challengeAwards.reduce((sum,a) => sum + (Number(a.points)||0), 0)*100)/100);
    const balance = computed(() => Math.round((earned.value + gratitudeTotal.value + habitTotal.value + challengeTotal.value + actionAwardTotal.value + data.sportSessions.reduce((s,x)=>s+(Number(x.points)||0),0) + Object.values(data.foodReviews).reduce((s,x)=>s+(x&&x.completed?2:0),0) - data.spent - savedTotal.value + (Number(data.adjust) || 0))*100)/100);

    // Modification manuelle du solde : on règle "adjust" pour tomber pile sur la valeur voulue
    const balanceForm = reactive({ open: false, value: 0 });
    function openBalanceForm() {
      balanceForm.value = balance.value;
      balanceForm.open = !balanceForm.open;
    }
    function applyBalance() {
      const target = Number(balanceForm.value);
      if (!Number.isFinite(target)) return;
      data.adjust = actionRound((Number(data.adjust)||0) + target - balance.value);
      balanceForm.open = false;
      notify(`Solde réglé à ${Math.round(target)} pts`);
    }
    function resetBalance() {
      if (!confirm('Remettre le solde de points à 0 ?')) return;
      data.adjust = actionRound((Number(data.adjust)||0) - balance.value);
      balanceForm.open = false;
      notify('Solde remis à 0');
    }

    const rewardsByCost = computed(() => [...data.rewards].sort((a, b) => a.cost - b.cost));
    const nextReward = computed(() => rewardsByCost.value.find(r => r.cost > balance.value) || null);
    const favoriteReward = computed(() => data.rewards.find(r => r.favorite) || null);
    // Calculs en centièmes de point pour éviter 6.349999999999994.
    const pointsCents = value => Math.round((Number(value) || 0) * 100);
    const formatPoints = value => (Math.round((Number(value) || 0) * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    const rewardRemaining = r => Math.max(0, pointsCents(r.cost) - pointsCents(r.saved)) / 100;
    function toggleRewardFavorite(reward) {
      const wasFavorite=!!reward.favorite;
      data.rewards.forEach(r => {r.favorite=false;});
      reward.favorite=!wasFavorite;
    }
    const randomRewardCategory=ref('');
    const randomRewardExcludeFavorite=ref(false);
    function randomRewardEligible(r){
      return rewardRemaining(r)>0 &&
        (!randomRewardCategory.value || r.category===randomRewardCategory.value) &&
        (!randomRewardExcludeFavorite.value || !r.favorite);
    }
    function depositRandomReward() {
      const eligible=data.rewards.filter(randomRewardEligible);
      if (!eligible.length || balance.value<=0) {notify('Aucune récompense à financer ou aucun point disponible');return;}
      const reward=eligible[Math.floor(Math.random()*eligible.length)];
      depositReward(reward, true);
    }
    function depositReward(reward, random=false) {
      const maxCents = Math.min(pointsCents(balance.value), pointsCents(rewardRemaining(reward)));
      if (maxCents <= 0) { notify('Aucun point disponible à épargner'); return; }
      const max = maxCents / 100;
      const response = prompt(random ? ('Combien de points épargner sur une récompense surprise ? (max '+formatPoints(max)+')') : ('Points à épargner pour « '+reward.name+' » (max '+formatPoints(max)+') :'), formatPoints(Math.min(5,max)));
      if (response === null) return;
      const raw = Number(String(response).trim().replace(',','.'));
      const amountCents = Math.round(raw * 100);
      if (!Number.isFinite(raw) || amountCents <= 0 || amountCents > maxCents || Math.abs(raw * 100 - amountCents) > 0.000001) {
        alert('Montant invalide ou supérieur au solde disponible (2 décimales maximum).'); return;
      }
      reward.saved = (pointsCents(reward.saved) + amountCents) / 100;
      notify(formatPoints(amountCents / 100)+' pts réservés pour '+reward.name);
    }
    function withdrawReward(reward) {
      const savedCents = pointsCents(reward.saved);
      if (savedCents <= 0) return;
      const response = prompt('Points à retirer de cette épargne (max '+formatPoints(savedCents / 100)+') :',formatPoints(savedCents / 100));
      if(response===null)return;
      const raw=Number(String(response).trim().replace(',','.'));
      const amountCents=Math.round(raw * 100);
      if(!Number.isFinite(raw)||amountCents<=0||amountCents>savedCents || Math.abs(raw*100-amountCents)>0.000001) {alert('Montant invalide (2 décimales maximum).');return;}
      reward.saved=(savedCents-amountCents)/100;
    }
    const gratitudeDraft = ref('');
    const gratitudeMoment = ref('');
    const todayGratitude = computed(() => data.gratitude.find(g=>g.date===today.value));
    const sortedGratitude = computed(() => [...data.gratitude].sort((a,b)=>b.date.localeCompare(a.date)));
    function saveGratitude() {
      const value=gratitudeDraft.value.trim(); if(!value) return;
      if(todayGratitude.value) {notify('Tu as déjà enregistré ta gratitude aujourd’hui');return;}
      const yesterday=new Date(today.value+'T12:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);
      let run=0, cursor=yesterday.toISOString().slice(0,10);
      const dates=new Set(data.gratitude.map(g=>g.date));
      while(cursor.slice(0,7)===today.value.slice(0,7) && dates.has(cursor)) {run++; const d=new Date(cursor+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);cursor=d.toISOString().slice(0,10);}
      const points=1 + run * 0.25;
      data.gratitude.push({date:today.value,text:value,moment:gratitudeMoment.value.trim(),points});
      gratitudeDraft.value='';gratitudeMoment.value='';notify('Gratitude enregistrée : +'+points+' pt');
    }
    function deleteGratitude(g) {if(confirm('Supprimer cette gratitude et les points associés ?'))data.gratitude=data.gratitude.filter(x=>x.date!==g.date);}
    // Notes au pif : création rapide sur le dashboard et organisation dans un onglet dédié.
    const randomNoteDraft=ref('');
    const randomNoteTypeDraft=ref('');
    const randomNoteNewType=ref('');
    const randomNoteEditing=ref('');
    const randomNoteTypeDragged=ref('');
    const randomNoteDragged=ref('');
    const randomNoteTypeFilter=ref('');
    // V79 : favoris, recherche et archives restent dans le même objet Firebase.
    const randomNoteSearch=ref('');
    const randomNoteStatus=ref('active');
    const isRandomNoteVisible=(n)=>{
      if(randomNoteStatus.value==='archived'?!n.archived:randomNoteStatus.value==='favorites'?(n.archived||!n.favorite):!!n.archived)return false;
      const q=randomNoteSearch.value.trim().toLocaleLowerCase('fr');
      return !q||String(n.title||'').toLocaleLowerCase('fr').includes(q)||String(n.content||'').toLocaleLowerCase('fr').includes(q);
    };
    function toggleRandomNoteFavorite(n){n.favorite=!n.favorite;}
    function toggleRandomNoteArchive(n){n.archived=!n.archived;if(n.archived&&randomNoteEditing.value===n.id)randomNoteEditing.value='';}
    function randomNoteToTask(n){
      // Pas de creation tant que le formulaire n'a pas ete valide.
      openTaskForm();
      taskForm.scope='personal';
      taskForm.title=String(n.title||n.content||'Note au pif').trim().slice(0,120)||'Note au pif';
      taskForm.sourceNoteId=n.id;
      taskForm.sourceNoteContent=String(n.content||'');
      taskForm.due=''; // L'utilisateur choisit lui-meme son echeance.
    }

    const dashboardNewNoteType=ref('');
    function addRandomNote(fromDashboard=false){
      const created=fromDashboard?dashboardNewNoteType.value.trim():'';
      if(created){if(!data.randomNoteTypes.includes(created))data.randomNoteTypes.push(created);randomNoteNewType.value=created;}
      dashboardNewNoteType.value='';
      const content=randomNoteDraft.value.trim();
      if(!content){if(!fromDashboard) data.randomNotes.push({id:uid(),title:'Nouvelle note',content:'',type:randomNoteNewType.value||''});return;}
      data.randomNotes.push({id:uid(),title:content.split('\n')[0].slice(0,60)||'Note au pif',content,type:randomNoteNewType.value||''});
      randomNoteDraft.value='';notify('Note ajoutée');
    }
    function addRandomNoteType(){const n=randomNoteTypeDraft.value.trim();if(n&&!data.randomNoteTypes.includes(n))data.randomNoteTypes.push(n);randomNoteTypeDraft.value='';}
    function renameRandomNoteType(name){const v=prompt('Renommer ce type :',name);if(v===null||!v.trim()||v.trim()===name)return;if(data.randomNoteTypes.includes(v.trim()))return alert('Type déjà existant');data.randomNoteTypes.splice(data.randomNoteTypes.indexOf(name),1,v.trim());data.randomNotes.forEach(n=>{if(n.type===name)n.type=v.trim()});}
    function deleteRandomNoteType(name){if(!confirm('Supprimer le type « '+name+' » ? Les notes seront conservées.'))return;data.randomNoteTypes=data.randomNoteTypes.filter(x=>x!==name);data.randomNotes.forEach(n=>{if(n.type===name)n.type=''});if(randomNoteTypeFilter.value===name)randomNoteTypeFilter.value='';}
    function deleteRandomNote(note){if(confirm('Supprimer cette note ?'))data.randomNotes=data.randomNotes.filter(n=>n.id!==note.id);}
    function dropRandomNote(target){const from=data.randomNotes.findIndex(n=>n.id===randomNoteDragged.value),to=data.randomNotes.findIndex(n=>n.id===target.id);if(from>=0&&to>=0&&from!==to){const [n]=data.randomNotes.splice(from,1);data.randomNotes.splice(to,0,n);}randomNoteDragged.value='';}
    function reorderRandomNoteType(target){
      const from=data.randomNoteTypes.indexOf(randomNoteTypeDragged.value),to=data.randomNoteTypes.indexOf(target);
      if(from>=0&&to>=0&&from!==to){const [type]=data.randomNoteTypes.splice(from,1);data.randomNoteTypes.splice(to,0,type);}
      randomNoteTypeDragged.value='';
    }
    const randomNoteGroups=computed(()=>{
      const types=[...data.randomNoteTypes,''];
      for(const note of data.randomNotes) if(note.type&&!types.includes(note.type))types.splice(types.length-1,0,note.type);
      return types.filter(type=>!randomNoteTypeFilter.value||type===randomNoteTypeFilter.value)
        .map(type=>({type,title:type||'Sans type',notes:data.randomNotes.filter(note=>(note.type||'')===type&&isRandomNoteVisible(note))}))
        .filter(group=>group.notes.length);
    });
    const visibleRandomNotes=computed(()=>data.randomNotes.filter(n=>(!randomNoteTypeFilter.value||n.type===randomNoteTypeFilter.value)&&isRandomNoteVisible(n)));
    // Les listes de suggestions ne sont jamais affichées avant une saisie.
    const taskSuggestFocused=ref(false),ingredientSuggestFocused=ref(false);
    const taskSuggestions=computed(()=>{const q=filters.search.trim().toLocaleLowerCase();return q?data.tasks.filter(x=>String(x.title||'').toLocaleLowerCase().includes(q)).slice(0,5):[];});
    const ingredientSuggestions=computed(()=>{const q=ingredientQuery.value.trim().toLocaleLowerCase();return q?data.ingredients.filter(x=>String(x.name||'').toLocaleLowerCase().includes(q)).slice(0,5):[];});
    const shoppingSuggestions=computed(()=>{const q=shoppingIngredientSearch.value.trim().toLocaleLowerCase();return q?shoppingIngredientChoices.value.slice(0,5):[];});
    const workCategories = computed(()=>data.workCategories.map(c=>c.name));
    const newWorkCategory=ref('');
    function addWorkCategory(){const name=newWorkCategory.value.trim();if(name&&!workCategories.value.some(c=>c.toLowerCase()===name.toLowerCase()))data.workCategories.push({name,color:''});newWorkCategory.value='';}
    function deleteWorkCategory(name){
      if(!confirm('Supprimer la catégorie de travail « '+name+' » ?'))return;
      data.tasks.filter(t=>t.scope==='work').forEach(t=>{
        t.workCategoryNames=workTags(t).filter(c=>c!==name);
        t.category=t.workCategoryNames[0]||'';
      });
      data.workCategories=data.workCategories.filter(c=>c.name!==name);
    }
    function moveWorkLevel(kind,index,delta){const levels=kind==='urgency'?data.workUrgencies:data.workDifficulties;const dest=index+delta;if(dest<0||dest>=levels.length)return;const [v]=levels.splice(index,1);levels.splice(dest,0,v);}
    function addWorkUrgency(){data.workUrgencies.push({id:uid(),name:'Nouvelle urgence',color:'#6b7280',pointMode:'add',pointValue:0});}
    function deleteWorkUrgency(level){if(!confirm('Supprimer cette urgence de travail ?'))return;data.tasks.filter(t=>t.scope==='work'&&t.urgency===level.id).forEach(t=>t.urgency='');data.workUrgencies=data.workUrgencies.filter(x=>x.id!==level.id);}
    function addWorkDifficulty(){data.workDifficulties.push({id:uid(),name:'Nouveau niveau',color:'#6b7280',pointMode:'add',pointValue:0});}
    function deleteWorkDifficulty(level){if(!confirm('Supprimer ce niveau de difficulté ?'))return;data.tasks.filter(t=>t.scope==='work'&&t.difficulty===level.id).forEach(t=>t.difficulty='');data.workDifficulties=data.workDifficulties.filter(x=>x.id!==level.id);}

    // Filtre / tri des récompenses (le filtre de catégorie s'applique aussi à l'inventaire)
    const rewardCategories = computed(() => data.rewardCategories.map(c => c.name));
    const newRewardCategory = ref('');
    function addRewardCategory() {
      const name = newRewardCategory.value.trim();
      if (name && !data.rewardCategories.some(c => c.name.toLowerCase() === name.toLowerCase())) data.rewardCategories.push({name, color:''});
      newRewardCategory.value = '';
    }
    function deleteRewardCategory(name) {
      if (!confirm('Supprimer cette catégorie de récompenses ? Les récompenses seront conservées sans catégorie.')) return;
      [...data.rewards, ...data.inventory].forEach(x => { if (x.category === name) x.category = ''; });
      data.rewardCategories = data.rewardCategories.filter(c => c.name !== name);
      if (rewardFilters.category === name) rewardFilters.category = '';
    }
    const rewardFilters = reactive({ category: '', sort: 'cost-asc' });

    function matchesRewardCategory(item) {
      const c = rewardFilters.category;
      if (!c) return true;
      if (c === '__none') return !item.category;
      return item.category === c;
    }

    const visibleRewards = computed(() => {
      const list = data.rewards.filter(matchesRewardCategory);
      switch (rewardFilters.sort) {
        case 'cost-desc': list.sort((a, b) => b.cost - a.cost); break;
        case 'name':      list.sort((a, b) => a.name.localeCompare(b.name)); break;
        case 'category':  list.sort((a, b) => (a.category || '\uffff').localeCompare(b.category || '\uffff') || a.cost - b.cost); break;
        default:          list.sort((a, b) => a.cost - b.cost);
      }
      return list;
    });

    const groupedRewards = computed(() => {
      const groups = new Map();
      visibleRewards.value.forEach(r => { const key = r.category || 'Sans catégorie'; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(r); });
      return [...groups].map(([name, rewards]) => ({name, rewards}));
    });
    const visibleInventory = computed(() => data.inventory.filter(matchesRewardCategory));
    const unusedInventory = computed(()=>visibleInventory.value.filter(i=>!i.used));
    const usedInventory = computed(()=>visibleInventory.value.filter(i=>i.used).sort((a,b)=>(b.usedAt||'').localeCompare(a.usedAt||'')));
    const rewardClaimCount = r => data.inventory.filter(i=>i.rewardId===r.id || (!i.rewardId && i.name===r.name)).length;

    /* ---------- Filtres & tris des tâches ---------- */
    const FILTER_DEFAULTS = { alter: '', search: '', category: '', status: '', project: '', urgency: '', difficulty: '', kind: '', dueMode: 'any', dueExact: '', dueFrom: '', dueTo: '', sort: 'due' };
    const filters = reactive({ ...FILTER_DEFAULTS });

    function resetFilters() {
      Object.assign(filters, FILTER_DEFAULTS);
    }

    // Nombre de filtres actifs (affiché sur le bouton "Filtres / tri" quand le panneau est replié)
    const activeFilterCount = computed(() => {
      let n = 0;
      if (filters.search.trim()) n++;
      if (filters.category) n++;
      if (filters.alter) n++;
      if (filters.status) n++;
      if (filters.project) n++;
      if (filters.urgency) n++;
      if (filters.difficulty) n++;
      if (filters.kind) n++;
      if (filters.dueMode !== 'any') n++;
      if (filters.dueExact) n++;
      if (filters.dueFrom && !filters.dueExact) n++;
      if (filters.dueTo && !filters.dueExact) n++;
      if (filters.sort !== 'due') n++;
      return n;
    });

    // La date de la tâche prévaut ; à défaut, elle hérite dynamiquement de celle du jalon.
    function taskDue(t) {
      if (t.due) return t.due;
      const milestone = t.milestoneId && data.projectMilestones.find(m => m.id === t.milestoneId && m.projectId === t.projectId);
      return milestone?.due || '';
    }

    function applyFilters(list, withSort = true) {
      const q = filters.search.trim().toLowerCase();
      const res = list.filter(t => {
        if (filters.alter && (t.alterId||data.projects.find(p=>p.id===t.projectId)?.alterId||'') !== (filters.alter==='__none'?'':filters.alter)) return false;
        if (filters.status && t.status !== filters.status) return false;
        if (filters.dueMode==='none' && taskDue(t)) return false;
        if (filters.dueMode==='dated' && !taskDue(t)) return false;
        if (filters.dueExact && taskDue(t)!==filters.dueExact) return false;
        if (!filters.dueExact && filters.dueFrom && (!taskDue(t) || taskDue(t)<filters.dueFrom)) return false;
        if (!filters.dueExact && filters.dueTo && (!taskDue(t) || taskDue(t)>filters.dueTo)) return false;
        if (filters.category === '__none' && t.category) return false;
        if (filters.category && filters.category !== '__none' && t.category !== filters.category) return false;
        if (filters.project === '__none' && t.projectId) return false;
        if (filters.project && filters.project !== '__none' && t.projectId !== filters.project) return false;
        if (filters.urgency && effectiveUrgency(t) !== (filters.urgency === '__none' ? '' : filters.urgency)) return false;
        if (filters.difficulty && (t.difficulty || '') !== (filters.difficulty === '__none' ? '' : filters.difficulty)) return false;
        if (filters.kind === 'malus' && !t.malus) return false;
        if (filters.kind === 'bonus' && t.malus) return false;
        if (q && !milestoneTaskLabel(t).toLowerCase().includes(q)) return false;
        return true;
      });
      if (!withSort) return res;
      const byDue = (a, b) => (taskDue(a) || '9999').localeCompare(taskDue(b) || '9999');
      switch (filters.sort) {
        case 'points-desc':     res.sort((a, b) => taskValue(b) - taskValue(a) || byDue(a, b)); break;
        case 'points-asc':      res.sort((a, b) => taskValue(a) - taskValue(b) || byDue(a, b)); break;
        case 'urgency-asc':     res.sort((a, b) => levelRank(data.urgencies, effectiveUrgency(a)) - levelRank(data.urgencies, effectiveUrgency(b)) || byDue(a, b)); break;
        case 'difficulty-asc':  res.sort((a, b) => levelRank(data.difficulties, a.difficulty) - levelRank(data.difficulties, b.difficulty) || byDue(a, b)); break;
        case 'urgency-desc':    res.sort((a, b) => levelRank(data.urgencies, effectiveUrgency(b)) - levelRank(data.urgencies, effectiveUrgency(a)) || byDue(a, b)); break;
        case 'difficulty-desc': res.sort((a, b) => levelRank(data.difficulties, b.difficulty) - levelRank(data.difficulties, a.difficulty) || byDue(a, b)); break;
        case 'alter': res.sort((a,b)=>String(data.alters.find(z=>z.id===(a.alterId||data.projects.find(p=>p.id===a.projectId)?.alterId))?.name||'').localeCompare(String(data.alters.find(z=>z.id===(b.alterId||data.projects.find(p=>p.id===b.projectId)?.alterId))?.name||''),'fr')||byDue(a,b)); break;
        case 'title':           res.sort((a, b) => a.title.localeCompare(b.title)); break;
        default:                res.sort(byDue);
      }
      return res;
    }

    // Les tâches terminées ne sont plus dans ces listes : elles sont dans l'onglet "Terminés"
    const activeTasks   = computed(() => data.tasks.filter(t => t.scope !== 'work' && t.status !== 'done'));
    function taskIsDueOn(t,date) {
      const due=taskDue(t), start=t.startDate||'';
      if(start && start>date)return false;
      if(due && due<=date)return true;
      return !!(start && start<=date && (!due || due>=date));
    }
    function taskIsToday(t){return taskIsDueOn(t,today.value);}
    const todayTasks = computed(() => applyFilters(activeTasks.value.filter(taskIsToday)));
    const upcomingTasks = computed(() => applyFilters(activeTasks.value.filter(t => !taskIsToday(t) && ((t.startDate && t.startDate>today.value) || (taskDue(t) && taskDue(t)>today.value)))));
    // Sans échéance et sans date de début active, pas de doublon dans Aujourd'hui.
    const undatedTasks = computed(() => applyFilters(activeTasks.value.filter(t => !taskDue(t) && !taskIsToday(t))));
    const allTasks      = computed(() => applyFilters(activeTasks.value));
    const workTasks = computed(() => [...data.tasks.filter(t => t.scope === 'work' && t.status !== 'done')].sort((a,b)=>Number(a.status==='done')-Number(b.status==='done') || (a.due||'9999').localeCompare(b.due||'9999')));
    const copyForm = reactive({open:false});
    const copyText = computed(() => [...allTasks.value.map(t => t.title), ...data.habits.filter(h=>!h.malus&&!habitIsFinished(h)&&(habitDue(h)||habitLateDays(h)>0)&&!habitDoneToday(h)).map(h=>'[Habitude] '+h.title)].join('\n'));
    function copyTaskTitles() { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(copyText.value).then(() => notify('Liste copiée')).catch(() => notify('Sélectionne le texte pour le copier')); }
    // Terminées : triées par date de fin (la plus récente d'abord) ; les filtres s'appliquent aussi
    const doneTasks = computed(() => applyFilters(data.tasks.filter(t => t.scope !== 'work' && t.status === 'done'), false)
      .sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')));
    const doneWorkTasks = computed(() => data.tasks.filter(t => t.scope === 'work' && t.status === 'done')
      .sort((a,b) => (b.doneAt || '').localeCompare(a.doneAt || '')));

    /* ---------- Tickets professionnels (compatibles avec les tâches historiques) ---------- */
    function ticketItemValue(ticket, item) {
      let points = taskValue({scope:'work',points:Math.max(0,Number(item.points)||0),urgency:ticket.urgency||'',difficulty:ticket.difficulty||'',malus:false});
      const type = data.workTicketTypes.find(x => x.id === ticket.typeId);
      if (type && Number.isFinite(Number(type.pointValue))) {
        const value = Math.max(0, Number(type.pointValue));
        points = type.pointMode === 'multiply' ? points * value : points + value;
      }
      return Math.round(Math.max(0, points) * 100) / 100;
    }
    function moveTicketType(index, direction) {
      const next=index+direction;
      if(next<0 || next>=data.workTicketTypes.length)return;
      const [item]=data.workTicketTypes.splice(index,1);
      data.workTicketTypes.splice(next,0,item);
    }
    function addTicketType() { data.workTicketTypes.push({id:uid(),name:'Nouveau type',color:'#64748b',pointMode:'add',pointValue:0}); }
    function deleteTicketType(type) {
      if (!confirm('Supprimer ce type de ticket ?')) return;
      data.workTickets.forEach(t => { if(t.typeId===type.id) t.typeId=''; });
      data.workTicketTypes=data.workTicketTypes.filter(t=>t.id!==type.id);
    }
    function safeTicketUrl(url) {
      const value=String(url||'').trim();
      if(!value)return '';
      try { const u=new URL(value);return ['https:','http:'].includes(u.protocol) ? u.href : ''; }
      catch(e){return '';}
    }
    const ticketDraft = reactive({name:'',urgency:'',difficulty:'',startDate:'',ageHours:'',due:'',category:'',typeId:'',typeName:'',initialTaskName:'',initialTaskPoints:10,url:''});
    const collapsedTickets = reactive({});
    function isTicketCollapsed(id) { return collapsedTickets[id] !== false; }
    function toggleTicketCollapse(id) { collapsedTickets[id] = !isTicketCollapsed(id); }
    function renameTicket(ticket) {
      const value = prompt("Nouveau nom du ticket", ticket.name);
      if (value === null) return;
      const name = value.trim();
      if (!name) { notify("Le ticket doit avoir un nom"); return; }
      ticket.name = name;touchTicket(ticket);
    }
    function updateTicketItemPoints(ticket, item, event) {
      const raw = String(event.target.value).trim();
      const parsed = Number(raw);
      if (!raw || !Number.isFinite(parsed) || parsed < 0) {
        event.target.value = item.points;
        notify('Indique un nombre de points positif ou nul');
        return;
      }
      item.points = Math.round(parsed);
      event.target.value = item.points;
    }
    const ticketInputs = reactive({});
    data.workTickets.forEach(t=>{ticketInputs[t.id]={name:'',points:10};});
    const ticketQuickMode=ref(true);
    const ticketView=ref('active'); // active | cooling
    const ticketSort = ref('age-desc');
    const ticketSearch=ref('');
    const ticketTypeFilter=ref('');
    const ticketStatusFilter=ref('all');
    const hideWaitingTickets = ref(false);
    const ticketNow = ref(Date.now());
    const ticketActivityDate = t => { const raw=t.lastActivityAt; if(!raw)return NaN; const ms=new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw+'T00:00:00':raw).getTime();return ms; };
    const ticketStale = t => !!t.lastActivityAt && Number.isFinite(ticketActivityDate(t)) && ticketNow.value-ticketActivityDate(t)>=86400000;
    // V84 : cooling ne depend ni de la date Salesforce ni de la derniere activite.
    const ticketInCooling=t=>!t.done&&!!t.coolingAt&&!!t.coolingUntil;
    const coolingDaysLeft=t=>!ticketInCooling(t)?0:Math.max(0,Math.ceil((new Date(t.coolingUntil).getTime()-ticketNow.value)/86400000));
    const coolingTickets=computed(()=>data.workTickets.filter(ticketInCooling).sort((a,b)=>String(a.coolingUntil).localeCompare(String(b.coolingUntil))));
    const displayedTickets=computed(()=>ticketView.value==='cooling'?coolingTickets.value:openTickets.value);
    const filteredDisplayedTickets=computed(()=>displayedTickets.value.filter(t=>{
      const query=String(ticketSearch.value||'').trim().toLocaleLowerCase('fr');
      const content=[t.name,t.customStatus,t.waitingPerson,t.url,...(t.items||[]).map(i=>i.name)].join(' ').toLocaleLowerCase('fr');
      if(query&&!content.includes(query))return false;
      if(ticketTypeFilter.value && t.typeId!==ticketTypeFilter.value)return false;
      const state=ticketStatusFilter.value;
      return state==='all'||(state==='pending'&&ticketNeedsAction(t))||(state==='waiting'&&ticketWaiting(t))||
        (state==='stale'&&ticketStale(t)&&!ticketInCooling(t))||(state==='clear'&&!ticketNeedsAction(t)&&!ticketWaiting(t)&&!ticketInCooling(t))||
        (state==='expiring'&&ticketInCooling(t)&&coolingDaysLeft(t)<=2)||(state==='blocked'&&ticketInCooling(t)&&ticketNeedsAction(t));
    }));
    function addTicketEvent(t,label){
      if(!Array.isArray(t.activityHistory))t.activityHistory=[];
      t.activityHistory.push({id:uid(),at:new Date().toISOString(),label:String(label||'Action').slice(0,160)});
      if(t.activityHistory.length>120)t.activityHistory=t.activityHistory.slice(-120);
    }
    function extendCooling(t,days=7){
      if(!ticketInCooling(t))return;
      const n=Number(days);if(!Number.isInteger(n)||n<1||n>30)return;
      const base=Math.max(Date.now(),new Date(t.coolingUntil).getTime());
      if(!Number.isFinite(base))return;
      t.coolingUntil=new Date(base+n*86400000).toISOString();
      addTicketEvent(t,'Cooling prolongé de '+n+' jours');ticketNow.value=Date.now();
    }
    function stopCooling(t,reason='reopened'){
      if(!t.coolingAt&&!t.coolingUntil)return;
      if(!Array.isArray(t.coolingHistory))t.coolingHistory=[];
      t.coolingHistory.push({at:t.coolingAt||'',until:t.coolingUntil||'',endedAt:new Date().toISOString(),result:reason});
      t.coolingAt='';t.coolingUntil='';
    }
    function startCooling(t){
      if(t.done)return;
      const now=new Date();
      if(ticketInCooling(t))stopCooling(t,'restarted');
      t.coolingAt=now.toISOString();t.coolingUntil=new Date(now.getTime()+7*86400000).toISOString();
      addTicketEvent(t,'Passage en Cooling pour 7 jours');
      t.waiting=false;t.lastActivityAt=now.toISOString();ticketNow.value=now.getTime();
      if((t.items||[]).some(i=>!i.done))notify('Cooling actif : les actions inachevees bloqueront la cloture automatique.');
      ticketView.value='cooling';
    }
    function reopenCooling(t){stopCooling(t);t.done=false;t.doneAt='';t.waiting=false;touchTicket(t);addTicketEvent(t,'Réouverture depuis Cooling');ticketView.value='active';}
    function processCooling(){
      const now=Date.now();ticketNow.value=now;
      for(const t of data.workTickets){
        if(!ticketInCooling(t))continue;
        const due=new Date(t.coolingUntil).getTime();
        if(!Number.isFinite(due)||now<due||(t.items||[]).some(i=>!i.done))continue;
        stopCooling(t,'auto-closed');
        t.done=true;t.doneAt=today.value;t.waiting=false;t.coolingClosedAt=new Date(now).toISOString();
        addTicketEvent(t,'Clôture automatique après Cooling');
        t.lastActivityAt=new Date(now).toISOString();
      }
    }
    const ticketNeedsAction = t => (t.items||[]).some(i=>!i.done);
    const ticketWaiting = t => !!t.waiting && !ticketNeedsAction(t);
    const ticketColorState = t => ticketInCooling(t)?'cooling':ticketNeedsAction(t)?'pending':ticketWaiting(t)?'waiting':ticketStale(t)?'stale':'clear';
    const ticketStateRank = t => ({pending:0,stale:1,waiting:2,clear:3})[ticketColorState(t)];
    const ticketAgeHours = t => {const d=new Date(t.createdAtTime||t.createdAt||t.startDate);return Number.isNaN(d.getTime())?null:Math.max(0,Math.floor((ticketNow.value-d.getTime())/3600000));};
    function setTicketAgeHours(t,value){if(value===''||value===null)return;const hours=Number(value);if(!Number.isFinite(hours)||hours<0||hours>100000)return;const d=new Date(Date.now()-Math.round(hours*3600000));t.createdAtTime=d.toISOString();t.createdAt=d.toISOString().slice(0,10);t.startDate=t.createdAt;touchTicket(t);}
    const ticketCreatedLabel = t => {const raw=t.createdAtTime||t.createdAt; if(!raw)return 'Date inconnue'; const dt=new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw+'T00:00:00':raw);return Number.isNaN(dt.getTime())?String(raw):dt.toLocaleString('fr-FR',{dateStyle:'short',timeStyle: /^\d{4}-\d{2}-\d{2}$/.test(raw)?undefined:'short'});};
    function touchTicket(t){t.lastActivityAt=new Date().toISOString();ticketNow.value=Date.now();}
    // Rafraîchissement lorsqu'une interaction sur la page intervient, sans boucle de synchronisation.

    const ticketDragged = ref(null);
    const openTickets = computed(()=>{
      const list=data.workTickets.filter(t=>!t.done && !ticketInCooling(t) && (!hideWaitingTickets.value || !ticketWaiting(t)));
      const urgency=t=>levelRank(data.workUrgencies,t.urgency);
      const difficulty=t=>levelRank(data.workDifficulties,t.difficulty);
      switch(ticketSort.value){
        case 'age-desc': return [...list].sort((a,b)=>(ticketAgeHours(b)??-1)-(ticketAgeHours(a)??-1));
        case 'age-asc': return [...list].sort((a,b)=>(ticketAgeHours(a)??Infinity)-(ticketAgeHours(b)??Infinity));
        case 'action': return [...list].sort((a,b)=>ticketStateRank(a)-ticketStateRank(b));
        case 'inactive': return [...list].sort((a,b)=>(Number.isFinite(ticketActivityDate(a))?ticketActivityDate(a):-Infinity)-(Number.isFinite(ticketActivityDate(b))?ticketActivityDate(b):-Infinity));
        case 'urgency-desc': return [...list].sort((a,b)=>urgency(b)-urgency(a));
        case 'urgency-asc': return [...list].sort((a,b)=>urgency(a)-urgency(b));
        case 'difficulty-desc': return [...list].sort((a,b)=>difficulty(b)-difficulty(a));
        case 'difficulty-asc': return [...list].sort((a,b)=>difficulty(a)-difficulty(b));
        case 'start-asc': return [...list].sort((a,b)=>(a.startDate||a.createdAt||'9999').localeCompare(b.startDate||b.createdAt||'9999'));
        case 'start-desc': return [...list].sort((a,b)=>(b.startDate||b.createdAt||'0000').localeCompare(a.startDate||a.createdAt||'0000'));
        case 'due-asc': return [...list].sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
        case 'due-desc': return [...list].sort((a,b)=>(b.due||'0000').localeCompare(a.due||'0000'));
        case 'name': return [...list].sort((a,b)=>a.name.localeCompare(b.name));
        default: return list;
      }
    });
    function ticketDragStart(event,ticket){
      if(ticketSort.value!=='manual'){event.preventDefault();return;}
      ticketDragged.value=ticket.id;
      event.dataTransfer.effectAllowed='move';
      event.dataTransfer.setData('text/plain',ticket.id);
    }
    function ticketDrop(event,target){
      event.preventDefault();
      const from=data.workTickets.findIndex(t=>t.id===ticketDragged.value);
      const to=data.workTickets.findIndex(t=>t.id===target.id);
      if(from<0||to<0||from===to)return;
      const [moved]=data.workTickets.splice(from,1);
      data.workTickets.splice(to,0,moved);
      ticketDragged.value=null;
    }
    const closedTickets = computed(()=>[...data.workTickets.filter(t=>t.done)].sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||'')));
    // Suggestions : fusion des intitulés déjà utilisés et du petit catalogue synchronisé.
    const ticketTaskSuggestions = computed(() => {
      const names = [...(data.workTicketTaskTemplates||[]),...data.workTickets.flatMap(t=>(t.items||[]).map(i=>i.name))];
      return [...new Map(names.filter(x=>typeof x==='string'&&x.trim()).map(x=>[x.trim().toLocaleLowerCase('fr'),x.trim()])).values()].sort((a,b)=>a.localeCompare(b,'fr'));
    });
    const frequentTicketTasks=computed(()=>{
      const counts=new Map();
      for(const t of data.workTickets)for(const item of (t.items||[])){
        const name=String(item.name||'').trim();if(!name)continue;
        const key=name.toLocaleLowerCase('fr');
        const v=counts.get(key)||{name,n:0};v.n++;counts.set(key,v);
      }
      return [...counts.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'fr')).slice(0,6).map(x=>x.name);
    });
    function rememberTicketTask(name) {
      const clean=String(name||'').trim(); if(!clean)return;
      if(!Array.isArray(data.workTicketTaskTemplates))data.workTicketTaskTemplates=[];
      if(!data.workTicketTaskTemplates.some(x=>String(x).toLocaleLowerCase('fr')===clean.toLocaleLowerCase('fr')))data.workTicketTaskTemplates.push(clean);
    }
    function resolveTicketTypeName() {
      const name=String(ticketDraft.typeName||'').trim();
      if(!name)return ticketDraft.typeId||'';
      let item=data.workTicketTypes.find(t=>String(t.name||'').trim().toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr'));
      if(!item){item={id:uid(),name,color:'#64748b',pointMode:'add',pointValue:0};data.workTicketTypes.push(item);}
      return item.id;
    }
    function createTicket() {
      const name=ticketDraft.name.trim(); if(!name)return;
      const id=uid();ticketInputs[id]={name:'',points:10};
      const hours=ticketDraft.ageHours===''?0:Number(ticketDraft.ageHours);
      if(!Number.isFinite(hours)||hours<0||hours>100000){notify('Ancienneté invalide');return;}
      const opened=new Date(Date.now()-Math.round(hours*3600000));
      const firstTask=String(ticketDraft.initialTaskName||'').trim();
      const pts=Number(ticketDraft.initialTaskPoints);
      if(firstTask&&(!Number.isFinite(pts)||pts<0)){notify('Points invalides');return;}
      const typeId=resolveTicketTypeName();
      if(firstTask)rememberTicketTask(firstTask);
      data.workTickets.push({id,name,activityHistory:[{id:uid(),at:new Date().toISOString(),label:'Ticket créé'}],coolingAt:'',coolingUntil:'',coolingHistory:[],urgency:ticketQuickMode.value?'':ticketDraft.urgency,difficulty:ticketQuickMode.value?'':ticketDraft.difficulty,typeId,url:ticketQuickMode.value?'':ticketDraft.url.trim(),due:ticketQuickMode.value?'':ticketDraft.due,startDate:(ticketQuickMode.value?'':ticketDraft.startDate)||opened.toISOString().slice(0,10),category:ticketDraft.category,createdAt:opened.toISOString().slice(0,10),createdAtTime:opened.toISOString(),lastActivityAt:'',waiting:false,customStatus:'',done:false,doneAt:'',items:firstTask?[{id:uid(),name:firstTask,points:pts,done:false,doneAt:''}]:[]});
      ticketDraft.name='';ticketDraft.ageHours='';ticketDraft.startDate='';ticketDraft.due='';ticketDraft.category='';ticketDraft.url='';ticketDraft.typeName='';ticketDraft.typeId='';ticketDraft.initialTaskName='';ticketDraft.initialTaskPoints=10;ticketDraft.urgency='';ticketDraft.difficulty='';
    }
    function addTicketItem(ticket) {
      const draft=ticketInputs[ticket.id]||(ticketInputs[ticket.id]={name:'',points:10});const name=String(draft.name||'').trim();if(!name)return;
      stopCooling(ticket,'action-added');rememberTicketTask(name);ticket.items.push({id:uid(),name,points:Math.max(0,Number(draft.points)||0),done:false,doneAt:''});ticket.waiting=false;touchTicket(ticket);addTicketEvent(ticket,'Action ajoutée : '+name);
      ticketInputs[ticket.id]={name:'',points:10};
    }
    function ticketItemBlocker(ticket,item){const prev=(ticket.items||[]).find(x=>x.id===item.dependsOn);return prev&&!prev.done?prev:null;}
    function validateTicketDependency(ticket,item){let id=item.dependsOn;const seen=new Set([item.id]);while(id){if(seen.has(id)){item.dependsOn='';notify('Dépendance circulaire interdite');return;}seen.add(id);id=ticket.items.find(x=>x.id===id)?.dependsOn||'';}}
    function toggleTicketItem(ticket,item) {
      if(!item.done&&ticketItemBlocker(ticket,item)){notify('Termine la tâche précédente avant celle-ci');return;}
      item.done=!item.done;item.doneAt=item.done?today.value:'';if(!item.done){ticket.waiting=false;stopCooling(ticket,'action-reopened');}touchTicket(ticket);addTicketEvent(ticket,(item.done?'Action terminée : ':'Action rouverte : ')+item.name);
      if(!item.done&&ticket.done){ticket.done=false;ticket.doneAt='';}
    }
    function finishTicket(ticket) {
      if(!ticket.items.length){notify('Ajoute au moins une tâche avant de terminer le ticket');return;}
      if(ticket.items.some(x=>!x.done)){notify('Termine toutes les tâches avant de clôturer le ticket');return;}
      stopCooling(ticket,'manual-close');ticket.done=true;ticket.doneAt=today.value;ticket.waiting=false;touchTicket(ticket);addTicketEvent(ticket,'Ticket clôturé manuellement');
    }
    function reopenTicket(ticket){stopCooling(ticket,'reopened');ticket.done=false;ticket.doneAt='';ticket.waiting=false;touchTicket(ticket);addTicketEvent(ticket,'Ticket rouvert');}
    function removeTicket(ticket){
      if(!confirm(`Supprimer le ticket « ${ticket.name} » et toutes ses tâches ? Les points validés seront conservés.`))return;
      data.trash.unshift({id:uid(),type:'ticket',deletedAt:new Date().toISOString(),payload:clone(ticket)});
      data.archived+=(ticket.items||[]).filter(x=>x.done).reduce((s,x)=>s+ticketItemValue(ticket,x),0);
      data.workTickets=data.workTickets.filter(x=>x.id!==ticket.id);
    }
    function removeTicketItem(ticket,item){
      if(!confirm(`Supprimer « ${item.name} » ?`))return;
      if(item.done)data.archived+=ticketItemValue(ticket,item);
      stopCooling(ticket,'action-removed');ticket.items=ticket.items.filter(x=>x.id!==item.id);
      if(ticket.done){ticket.done=false;ticket.doneAt='';}
      if(ticketNeedsAction(ticket))ticket.waiting=false;
    }
    function ticketPoints(ticket){return (ticket.items||[]).filter(x=>x.done).reduce((s,x)=>s+ticketItemValue(ticket,x),0);}

    const mealEditing = reactive({});
    const mealEditKey = (date,kind) => date+'-'+kind;
    function isMealEditing(date,kind){return !!mealEditing[mealEditKey(date,kind)];}
    function toggleMealEditing(date,kind){const key=mealEditKey(date,kind);mealEditing[key]=!mealEditing[key];}
    function closeMealEditing(date,kind){mealEditing[mealEditKey(date,kind)]=false;}
    function chooseMealDish(date,kind,id){assignDish(date,kind,id);closeMealEditing(date,kind);}
    function clearMealChoice(date,kind){setMeal(date,kind,'dishId','');setMeal(date,kind,'name','');closeMealEditing(date,kind);}
    const mealModes = reactive({});
    const mealDishSearch = reactive({});
    function mealMode(date, kind) { const key=date+'-'+kind; return mealModes[key] || (mealSlot(date,kind).dishId ? 'saved' : 'manual'); }
    function setMealMode(date,kind,mode) { mealModes[date+'-'+kind]=mode; }
    const eveningPreview = ref(true);
    const noteEditing=ref(''), showArchivedNotes=ref(false), noteDragged=ref('');
    const visibleNotes=computed(()=>data.textareas.filter(n=>showArchivedNotes.value ? !!n.archived : !n.archived));
    function addTextarea(){const note={id:uid(),title:'Nouvelle note',content:'',archived:false};data.textareas.push(note);noteEditing.value=note.id;showArchivedNotes.value=false;nextTick(()=>{const el=document.getElementById('note-'+note.id);el?.scrollIntoView({behavior:'smooth',block:'center'});el?.querySelector('textarea')?.focus({preventScroll:true});});}
    function toggleNoteArchive(note){note.archived=!note.archived;if(noteEditing.value===note.id)noteEditing.value='';}
    function dropNote(target){const from=data.textareas.findIndex(n=>n.id===noteDragged.value), to=data.textareas.findIndex(n=>n.id===target.id);noteDragged.value='';if(from<0||to<0||from===to)return;data.textareas.splice(to,0,...data.textareas.splice(from,1));}
    function removeTextarea(note){if(confirm('Supprimer « '+(note.title||'Sans titre')+' » ?')){data.trash.unshift({id:uid(),type:'textarea',deletedAt:new Date().toISOString(),payload:clone(note)});data.textareas=data.textareas.filter(x=>x.id!==note.id);}}
    function renderEveningMarkdown(source) {
      const escape = text => String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
      const inline = text => escape(text).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>').replace(/`([^`]+)`/g,'<code>$1</code>');
      let result='', inList=false;
      const closeList=()=>{if(inList){result+='</ul>';inList=false;}};
      for(const line of String(source||'').split(/\r?\n/)) {
        const heading=line.match(/^(#{1,3})\s+(.+)$/);
        const checkbox=line.match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/);
        const bullet=line.match(/^\s*[-*]\s+(.+)$/);
        if(checkbox||bullet){
          if(!inList){result+='<ul>';inList=true;}
          result+='<li>'+(checkbox?(checkbox[1].toLowerCase()==='x'?'☑ ':'☐ ')+inline(checkbox[2]):inline(bullet[1]))+'</li>';
        }else {closeList();if(heading){const n=heading[1].length;result+='<h'+n+'>'+inline(heading[2])+'</h'+n+'>';}
          else if(line.trim())result+='<p>'+inline(line)+'</p>';else result+='<p></p>';}
      }
      closeList();return result;
    }
    /* Listes habituelles : aucun impact sur les points, sans remise à zéro automatique. */
    const usualDragged = ref(null);
    const usualNewItem = reactive({});
    function addUsualList() {
      data.usualLists.push({id:uid(),title:'Nouvelle liste',info:'',collapsed:false,items:[]});
    }
    function removeUsualList(list) {
      if(confirm(`Supprimer la liste « ${list.title} » ?`)) data.usualLists=data.usualLists.filter(x=>x.id!==list.id);
    }
    function addUsualHeading(list) {
      const title=prompt('Titre de la section :');
      if(title && title.trim())list.items.push({id:uid(),name:title.trim(),heading:true,done:false,doneAt:''});
    }
    function addUsualItem(list) {
      const name=String(usualNewItem[list.id]||'').trim();if(!name)return;
      list.items.push({id:uid(),name,done:false,doneAt:''});usualNewItem[list.id]='';
    }
    function toggleUsualItem(item) { if(item.heading)return; item.done=!item.done;item.doneAt=item.done?new Date().toISOString():''; }
    function resetUsualList(list) { list.items.forEach(item=>{item.done=false;item.doneAt='';}); }
    function deleteUsualItem(list,item) { list.items=list.items.filter(x=>x.id!==item.id); }
    const showArchivedUsualLists=ref(false);
    function toggleUsualListArchive(list){ list.archived=!list.archived; }
    function textToUsualList(note){
      const lines=String(note.content||'').split('\n').map(l=>l.trim()).filter(Boolean);
      if(!lines.length){ alert('Ce texte est vide.'); return; }
      if(!confirm(`Créer une liste habituelle « ${note.title||'Sans titre'} » avec ${lines.length} ligne(s) ? Le texte reste en place.`)) return;
      const items=lines.map(l=>{
        const h=l.match(/^#{1,6}\s+(.*)$/);
        if(h) return {id:uid(),name:h[1].trim(),heading:true,done:false,doneAt:''};
        const m=l.match(/^(?:[-*+]\s*)?(?:\[( |x|X)\]\s*)?(?:\d+[.)]\s*)?(.*)$/);
        const done=!!(m&&m[1]&&m[1].toLowerCase()==='x');
        return {id:uid(),name:((m?m[2]:l)||l).replace(/\*\*/g,'').trim()||l,done,doneAt:done?new Date().toISOString():''};
      });
      data.usualLists.push({id:uid(),title:note.title||'Nouvelle liste',info:'',collapsed:false,items});
      setTab('usual-lists');
    }
    function startUsualDrag(event,list,item) {
      usualDragged.value={listId:list.id,itemId:item.id};
      event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',item.id);
    }
    function dropUsualItem(event,list,target) {
      event.preventDefault();const source=usualDragged.value;usualDragged.value=null;
      if(!source||source.listId!==list.id)return;
      const from=list.items.findIndex(x=>x.id===source.itemId),to=list.items.findIndex(x=>x.id===target.id);
      if(from<0||to<0||from===to)return;
      const [item]=list.items.splice(from,1);list.items.splice(to,0,item);
    }

    /* ---------- Statistiques (données connues uniquement) ---------- */
    const completedEntries=computed(()=>[
      ...data.tasks.filter(t=>t.status==='done'&&t.doneAt).map(t=>({date:t.doneAt,scope:t.scope==='work'?'work':'personal',points:taskValue(t),ticket:false})),
      ...data.workTickets.flatMap(ticket=>(ticket.items||[]).filter(x=>x.done&&x.doneAt).map(x=>({date:x.doneAt,scope:'work',points:ticketItemValue(ticket,x),ticket:true})))
    ]);
    const doneStats=computed(()=>{
      const result={};for(const scope of ['personal','work']){
        const entries=completedEntries.value.filter(x=>x.scope===scope);
        const byDate={};for(const item of entries)byDate[item.date]=(byDate[item.date]||0)+item.points;
        const dates=Object.keys(byDate).sort().reverse();
        result[scope]={count:entries.length,total:entries.reduce((s,x)=>s+x.points,0),average:entries.length?Math.round(entries.reduce((s,x)=>s+x.points,0)/entries.length*100)/100:0,days:dates.map(date=>({date,points:Math.round(byDate[date]*100)/100}))};
      }return result;
    });
    const statistics=computed(()=>{
      const tasks=data.tasks;const tickets=data.workTickets;
      const done=completedEntries.value;const todayDone=done.filter(x=>x.date===today.value);
      const active=tasks.filter(t=>t.status!=='done');
      const perDay={};done.forEach(x=>{perDay[x.date]=(perDay[x.date]||0)+x.points;});
      const series=Object.keys(perDay).sort().reverse().map(date=>({date,points:Math.round(perDay[date]*100)/100,count:done.filter(x=>x.date===date).length}));
      const sum=done.reduce((s,x)=>s+x.points,0);
      const total=tickets.reduce((s,t)=>s+(t.items||[]).length,0);
      const ticketDone=tickets.reduce((s,t)=>s+(t.items||[]).filter(x=>x.done).length,0);
      const categories=Object.entries(tasks.reduce((acc,t)=>{const k=t.scope==='work'?'Travail':t.category||'Sans catégorie';acc[k]=(acc[k]||0)+1;return acc;},{})).sort((a,b)=>b[1]-a[1]);
      const trendDates=Array.from({length:14},(_,i)=>{const d=new Date(today.value+'T12:00:00');d.setDate(d.getDate()-(13-i));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
      const trend=trendDates.map(date=>({date,points:Math.round((perDay[date]||0)*100)/100,count:done.filter(x=>x.date===date).length}));
      const trendMax=Math.max(1,...trend.map(x=>Math.abs(x.points)));
      const statusTotal=Math.max(1,tasks.length);
      const categoryMax=Math.max(1,...categories.map(x=>x[1]));
      return {trend,trendMax,statusTotal,categoryMax,tasks:tasks.length,active:active.length,completed:done.length,overdue:active.filter(t=>t.due&&t.due<today.value).length,completionRate:tasks.length?Math.round(tasks.filter(t=>t.status==='done').length/tasks.length*100):0,points:Math.round(sum*100)/100,average:done.length?Math.round(sum/done.length*100)/100:0,todayPoints:todayDone.reduce((s,x)=>s+x.points,0),todayCount:todayDone.length,days:series,mostProductive:series.reduce((best,d)=>!best||d.points>best.points?d:best,null),tickets:tickets.length,ticketsOpen:tickets.filter(t=>!t.done).length,ticketsClosed:tickets.filter(t=>t.done).length,ticketItems:total,ticketItemsDone:ticketDone,projects:data.projects.length,habits:data.habits.length,challenges:data.challenges.length,rewards:data.rewards.length,inventory:data.inventory.length,gratitude:data.gratitude.length,spent:data.spent,saved:savedTotal.value,categories,byStatus:STATUSES.map(s=>({name:s.label,count:tasks.filter(t=>t.status===s.value).length}))};
    });

    /* ---------- Tâches ---------- */
    // V85 : modeles de VRAIES taches, independants des listes habituelles sans points.
    const taskTemplateDraft=reactive({name:'',projectId:'',category:'',points:5,lines:'',schedule:'manual',weekday:1});
    function saveTaskListTemplate(){
      const name=String(taskTemplateDraft.name||'').trim();
      const titles=[...new Set(String(taskTemplateDraft.lines||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean))].slice(0,60);
      if(!name||!titles.length){notify('Renseigne un nom de modèle et au moins une tâche.');return;}
      if(data.taskListTemplates.some(x=>String(x.name).toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr'))){notify('Un modèle porte déjà ce nom.');return;}
      data.taskListTemplates.push({id:uid(),name,projectId:taskTemplateDraft.projectId||'',category:taskTemplateDraft.category||'',points:Math.max(0,Number(taskTemplateDraft.points)||0),titles,schedule:taskTemplateDraft.schedule,weekday:Number(taskTemplateDraft.weekday)||1});
      taskTemplateDraft.name='';taskTemplateDraft.lines='';notify('Modèle enregistré');
    }
    function createTasksFromTemplate(model){
      if(!model||!Array.isArray(model.titles)||!model.titles.length)return;
      const titles=model.titles.filter(x=>typeof x==='string'&&x.trim()).slice(0,60);
      const projectId=data.projects.some(p=>p.id===model.projectId)?model.projectId:'';
      if(!confirm('Créer '+titles.length+' tâche(s) à faire depuis « '+model.name+' » ?'))return;
      for(const title of titles)data.tasks.push(newTask({title:title.trim(),scope:'personal',projectId,category:model.category||'',points:Math.max(0,Number(model.points)||0),status:'todo',doneAt:'',due:'',startDate:'',recurrence:'',subtasks:[],templateId:model.id}));
      notify(titles.length+' tâches ajoutées (aucun point attribué avant validation).');
    }
    // V87 : generation volontairement opt-in ; id deterministe = pas de doublon apres reouverture/synchro.
    // Les generation manuelles restent independantes. Aucun point n'est gagne avant validation.
    function processScheduledTaskTemplates(){
      if(data.testSettings?.automationEnabled===false)return 0;
      const day=today.value;
      const localWeekday=new Date(day+'T12:00:00').getDay()||7;
      let count=0;
      for(const model of data.taskListTemplates){
        if(!['daily','weekly'].includes(model.schedule))continue;
        if(model.schedule==='weekly'&&Number(model.weekday||1)!==localWeekday)continue;
        const projectId=data.projects.some(p=>p.id===model.projectId)?model.projectId:'';
        for(const [i,title] of (model.titles||[]).entries()){
          if(!String(title||'').trim()||i>=60)break;
          const id='v87-auto:'+model.id+':'+day+':'+i;
          if(data.tasks.some(t=>t.id===id))continue;
          data.tasks.push(newTask({id,title:String(title).trim(),scope:'personal',projectId,category:model.category||'',points:Math.max(0,Number(model.points)||0),status:'todo',doneAt:'',due:day,startDate:day,recurrence:'',subtasks:[],templateId:model.id,autoTemplateDate:day}));
          count++;
        }
      }
      if(count)notify(count+' tâches prévues générées (sans attribution de points).');
      return count;
    }
    nextTick(()=>processScheduledTaskTemplates());
    setInterval(()=>{today.value=todayStr();processScheduledTaskTemplates();},60000);
    function removeTaskListTemplate(model){if(confirm('Supprimer ce modèle ? Les tâches créées restent intactes.'))data.taskListTemplates=data.taskListTemplates.filter(x=>x.id!==model.id);}
    function fillTaskTemplateFromProject(){
      if(!taskTemplateDraft.projectId)return;
      taskTemplateDraft.lines=[...new Set(data.tasks.filter(t=>t.projectId===taskTemplateDraft.projectId&&t.scope!=='work').map(t=>String(t.title||'').trim()).filter(Boolean))].slice(0,60).join('\n');
    }

    const taskForm = reactive({
      open: false, id: null, title: '', category: '', points: 10, malus: false, status: 'todo', projectId: '', due: '', estimatedMinutes: null, estimatedEffort: '',
      urgency: '', difficulty: '', doneAt: '', scope:'personal', workCategoryNames: [], ticketName: '', dependsOn: '', milestoneId: '',alterId:'',startDate:'',recurrence:'',recurrenceEnd:'',subtaskBonusMode:'add',subtaskBonusPoints:10,subtaskBonusMultiplier:1.5,subtasks:[],subtaskDraft:'',sourceNoteId:'',sourceNoteContent:'',
    });

    const DRAFT_KEY='todo-quest-form-drafts-v62-test';
    let persistedDrafts={};
    try{persistedDrafts=JSON.parse(localStorage.getItem(DRAFT_KEY)||'{}')||{};}catch(e){}
    function saveDrafts(){try{localStorage.setItem(DRAFT_KEY,JSON.stringify({task:persistedDrafts.task,quick:persistedDrafts.quick,ticket:clone(ticketDraft)}));}catch(e){}}
    function clearDraft(key){delete persistedDrafts[key];saveDrafts();}
    Object.assign(ticketDraft,persistedDrafts.ticket||{});
    function openTaskForm(task = null, projectId = '') {
      if (task) {
        Object.assign(taskForm, {
          id: task.id, title: task.title, category: task.category || '', points: task.points, malus: !!task.malus, scope:task.scope||'personal', estimatedMinutes: task.estimatedMinutes ?? null, estimatedEffort: task.estimatedEffort || '',
          status: task.status, projectId: task.projectId || '', due: task.due || '',
          urgency: task.urgency || '', difficulty: task.difficulty || '', doneAt: task.doneAt || '', workCategoryNames: workTags(task), ticketName: task.ticketName || '', dependsOn: task.dependsOn || '', milestoneId:task.milestoneId||'',alterId:task.alterId||'',startDate:task.startDate||'',recurrence:task.recurrence||'',recurrenceEnd:task.recurrenceEnd||'',subtaskBonusMode:task.subtaskBonusMode||'add',subtaskBonusPoints:task.subtaskBonusPoints??task.points??10,subtaskBonusMultiplier:task.subtaskBonusMultiplier||1.5,subtasks:clone(task.subtasks||[]).map(s=>({...s,points:Number.isFinite(Number(s.points))?Number(s.points):5})),subtaskDraft:'',sourceNoteId:task.sourceNoteId||'',sourceNoteContent:task.sourceNoteContent||'',
        });
      } else {
        Object.assign(taskForm, {
          id: null, title: '', category: '', points: 10, malus: false, status: 'todo', projectId, scope: view.value==='work'?'work':'personal', estimatedMinutes: null, estimatedEffort: '',
          due: today.value, urgency: '', difficulty: '', doneAt: '', workCategoryNames: [], ticketName: '', dependsOn: '', milestoneId: '',startDate:'',recurrence:'',recurrenceEnd:'',subtaskBonusMode:'add',subtaskBonusPoints:10,subtaskBonusMultiplier:1.5,subtasks:[],subtaskDraft:'',sourceNoteId:'',sourceNoteContent:'',
        });
      }
      if(!task && persistedDrafts.task && persistedDrafts.task.scope===taskForm.scope)Object.assign(taskForm,persistedDrafts.task,{open:false,id:null});
      if(!task){taskForm.sourceNoteId='';taskForm.sourceNoteContent='';}
      quickForm.open = false;
      taskForm.open = true;
    }

    // Un 2e clic sur le bouton referme le formulaire (sauf si on est en train de modifier une tâche)
    function toggleTaskForm() {
      if (taskForm.open && !taskForm.id) taskForm.open = false;
      else openTaskForm();
    }

    function openWorkQuickPaste(){openQuickForm();quickForm.mode='paste';}
    function toggleQuickForm() {
      if (quickForm.open) quickForm.open = false;
      else openQuickForm();
    }

    // Change le statut d'une tâche en gérant la date de fin (doneAt)
    function setStatus(task, newStatus, doneAt = '') {
      if(newStatus==='done' && (task.subtasks||[]).some(s=>!s.done)){notify('Valide les sous-tâches avant de terminer la tâche principale');return;}
      if(newStatus==='done'&&task.dependsOn){const dep=data.tasks.find(x=>x.id===task.dependsOn);if(dep&&dep.status!=='done'){notify('Tâche bloquée par « '+dep.title+' »');return;}}
      const old = task.status;
      task.status = newStatus;
      if (newStatus === 'done') { task.doneAt = doneAt || (old === 'done' && task.doneAt) || today.value; if(old!=='done')recurrenceNext(task); }
      else task.doneAt = '';
    }

    function addFormSubtask(){const title=String(taskForm.subtaskDraft||'').trim();if(!title)return;taskForm.subtasks.push({id:uid(),title,done:false,points:5});taskForm.subtaskDraft='';}
    function removeFormSubtask(id){taskForm.subtasks=taskForm.subtasks.filter(x=>x.id!==id);}
    function toggleTaskSubtask(task,sub){sub.done=!sub.done;if(!sub.done && task.status==='done'){task.status='doing';task.doneAt='';}}
    function setSubtaskPoints(task,sub,value){const amount=Number(value);if(!Number.isFinite(amount)||amount<0){notify('Le nombre de points doit être positif ou nul');return;}sub.points=Math.round(amount*100)/100;}

    // Les sous-tâches servent au suivi : seuls les points de la tâche principale sont attribués.
    function recurrenceNext(task){
      const freq=task.recurrence||'';if(!freq)return;
      const base=task.due && task.due>today.value?task.due:today.value;
      let d=new Date(base+'T12:00:00');
      if(freq==='daily')d.setDate(d.getDate()+1);
      else if(freq==='weekly')d.setDate(d.getDate()+7);
      else if(freq==='monthly'){const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+1);const max=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,max));}
      else return;
      const iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      if(task.recurrenceEnd && iso>task.recurrenceEnd)return;
      if(data.tasks.some(x=>x.recurringPreviousId===task.id))return;
      const next=newTask({...clone(task),id:uid(),due:iso,startDate:task.startDate?iso:'',status:'todo',doneAt:'',recurringPreviousId:task.id,subtasks:(task.subtasks||[]).map(x=>({...x,done:false}))});
      data.tasks.push(next);notify('Prochaine occurrence créée pour le '+formatDate(iso));
    }
    function saveTask() {
      if(taskForm.dependsOn&&taskForm.dependsOn===taskForm.id){notify('Dépendance sur soi impossible');return;}
      if(taskForm.id&&taskForm.dependsOn){let cur=taskForm.dependsOn,seen=new Set([taskForm.id]);while(cur){if(seen.has(cur)){notify('Dépendance circulaire impossible');return;}seen.add(cur);cur=data.tasks.find(t=>t.id===cur)?.dependsOn||'';}}
      const title = taskForm.title.trim();
      if (!title) return;
      if(taskForm.recurrenceEnd && taskForm.recurrenceEnd<(taskForm.due||taskForm.startDate||today.value)){notify('La fin de récurrence précède la première échéance');return;}
      const rawDuration = taskForm.estimatedMinutes;
      const durationIsBlank = rawDuration === null || rawDuration === '' || rawDuration === undefined;
      const duration = durationIsBlank ? null : Number(rawDuration);
      if (!durationIsBlank && (!Number.isFinite(duration) || duration <= 0 || duration > 100000 || Math.abs(duration * 100 - Math.round(duration * 100)) > 1e-7)) {
        notify('La durée approximative doit être supérieure à 0, avec au maximum 2 décimales (ex : 2,5 min).');
        return;
      }
      const fields = {
        title,
        estimatedMinutes: duration,
        estimatedEffort: ['light','medium','high'].includes(taskForm.estimatedEffort) ? taskForm.estimatedEffort : '',
        category: taskForm.scope === 'work' ? (taskForm.workCategoryNames[0] || '') : (taskForm.category || ''),
        workCategoryNames: taskForm.scope === 'work' ? [...taskForm.workCategoryNames] : [],
        ticketName: '',
        scope:taskForm.scope==='work'?'work':'personal',
        points: Math.max(0, Number(taskForm.points) || 0),
        malus: !!taskForm.malus,
        projectId: taskForm.scope==='work'?'':(taskForm.projectId || ''),
        due: taskForm.due || '',
        startDate: taskForm.startDate || '',
        recurrence: taskForm.recurrence || '',
        recurrenceEnd: taskForm.recurrenceEnd || '',
        subtaskBonusMode: taskForm.subtaskBonusMode || 'add',
        subtaskBonusPoints: Math.max(0,Number(taskForm.subtaskBonusPoints)||0),
        subtaskBonusMultiplier: Math.max(1,Number(taskForm.subtaskBonusMultiplier)||1.5),
        subtasks: clone(taskForm.subtasks || []),
        ...(taskForm.sourceNoteId?{sourceNoteId:taskForm.sourceNoteId,sourceNoteContent:taskForm.sourceNoteContent||''}:{}),
        urgency: taskForm.urgency || '',
        difficulty: taskForm.difficulty || '',
        dependsOn: taskForm.dependsOn || '',
        alterId:taskForm.alterId||'',
        milestoneId:taskForm.projectId?(taskForm.milestoneId||''):'',
      };
      let becameDone = false;
      let value = 0;
      if (taskForm.id) {
        const t = data.tasks.find(x => x.id === taskForm.id);
        if (t) {
          const was = t.status;
          Object.assign(t, fields);
          if(taskForm.status==='done'&&blockingTask(t)){notify('Termine la tâche préalable avant celle-ci');return;}
          setStatus(t, taskForm.status, taskForm.doneAt);
          becameDone = was !== 'done' && t.status === 'done';
          value = taskValue(t);
        }
      } else {
        const t = newTask({ ...fields });
        setStatus(t, taskForm.status, taskForm.doneAt);
        data.tasks.push(t);
        becameDone = t.status === 'done';
        value = taskValue(t);
      }
      if (becameDone) notify(`${fmtPts(value)} · tâche déplacée dans Terminés`);
      taskForm.open = false;clearDraft('task');
    }

    /* ---------- To do rapide (plusieurs tâches d'un coup) ---------- */
    const quickForm = reactive({
      open: false, mode: 'rows', scope: 'personal', due: '', rows: [],
      paste: { text: '', points: 10, malus: false, category: '', workCategoryNames: [], ticketName: '', urgency: '', difficulty: '', due: '', project: '' },
    });
    const pastePreview = computed(() => parsePastedList(quickForm.paste.text));

    function openQuickForm() {
      taskForm.open = false;
      quickForm.mode = 'paste';
      quickForm.scope = view.value === 'work' ? 'work' : 'personal';
      quickForm.paste = { text: '', points: 10, malus: false, category: '', workCategoryNames: [], ticketName: '', urgency: '', difficulty: '', due: today.value, project: '' };
      quickForm.due = today.value;
      quickForm.rows = [0, 1, 2].map(() => ({ title: '', points: 10, due: today.value, urgency: '', difficulty: '', workCategoryNames: [], ticketName: '' }));
      if(persistedDrafts.quick&&persistedDrafts.quick.scope===quickForm.scope)Object.assign(quickForm,persistedDrafts.quick,{open:false});
      quickForm.mode = 'paste';
      quickForm.open = true;
      focusLastQuickRow(0);
    }

    function focusLastQuickRow(index) {
      nextTick(() => {
        const inputs = document.querySelectorAll('.quick-name');
        const el = inputs[index === undefined ? inputs.length - 1 : index];
        if (el) el.focus();
      });
    }

    function addQuickRow() {
      const last = quickForm.rows[quickForm.rows.length - 1];
      quickForm.rows.push({ title: '', points: last ? last.points : 10, due: last ? last.due : '', urgency: last ? last.urgency || '' : '', difficulty: last ? last.difficulty || '' : '', workCategoryNames: last ? [...(last.workCategoryNames || [])] : [], ticketName: last ? last.ticketName || '' : '' });
      focusLastQuickRow();
    }

    function removeQuickRow(i) {
      quickForm.rows.splice(i, 1);
      if (!quickForm.rows.length) quickForm.rows.push({ title: '', points: 10, due: quickForm.due, urgency: '', difficulty: '', workCategoryNames: [], ticketName: '' });
    }

    // Applique la date "pour toutes" à chaque ligne
    function applyQuickDue() {
      quickForm.rows.forEach(r => { r.due = quickForm.due; });
    }

    function saveQuick() {
      const rows = quickForm.rows.filter(r => r.title.trim());
      rows.forEach(r => data.tasks.push(newTask({
        title: r.title.trim(),
        points: Math.max(0, Number(r.points) || 0),
        scope: quickForm.scope,
        urgency: r.urgency || '',
        difficulty: quickForm.scope === 'work' ? (r.difficulty || '') : '',
        workCategoryNames: quickForm.scope === 'work' ? [...(r.workCategoryNames || [])] : [],
        ticketName: '',
        category: quickForm.scope === 'work' ? ((r.workCategoryNames || [])[0] || '') : '',
        due: r.due || '',
      })));
      notify(rows.length ? `${rows.length} tâche(s) ajoutée(s)` : 'Aucune tâche à ajouter');
      quickForm.open = false;clearDraft('quick');
    }

    function savePaste() {
      const { header, items } = pastePreview.value;
      if (!items.length) { notify('Aucune tâche détectée'); return; }

      let projectId = quickForm.scope === 'work' ? '' : quickForm.paste.project;
      if (projectId === '__header') {
        if (header) {
          const project = { id: uid(), name: header, description: '', color: nextColor(data.projects.length) };
          data.projects.push(project);
          projectId = project.id;
        } else {
          projectId = '';
        }
      }

      const points = Math.max(0, Number(quickForm.paste.points) || 0);
      items.forEach(title => data.tasks.push(newTask({
        title, points, projectId, scope: quickForm.scope,
        malus: !!quickForm.paste.malus,
        category: quickForm.scope === 'work' ? (quickForm.paste.workCategoryNames[0] || '') : (quickForm.paste.category || ''),
        workCategoryNames: quickForm.scope === 'work' ? [...quickForm.paste.workCategoryNames] : [],
        ticketName: '',
        urgency: quickForm.paste.urgency || '',
        difficulty: quickForm.paste.difficulty || '',
        due: quickForm.paste.due || '',
      })));
      notify(`${items.length} tâche(s) ajoutée(s)`);
      quickForm.open = false;clearDraft('quick');
    }

    /* ---------- Sélection (clic sur le bloc d'une tâche) ---------- */
    const quickWord=ref('');
    const quickWordPoints=ref(10);
    function addQuickWord(){const title=quickWord.value.trim();if(!title)return;const pts=Number(quickWordPoints.value);if(!Number.isFinite(pts)||pts<0){notify('Points invalides');return;}data.tasks.push(newTask({title,scope:'personal',points:pts,due:'',startDate:'',status:'done',doneAt:today.value}));quickWord.value='';notify(`${pts} points ajoutés (tâche terminée)`);}
    const selection = ref([]);   // ids des tâches sélectionnées

    function toggleSelect(id) {
      const i = selection.value.indexOf(id);
      if (i >= 0) selection.value.splice(i, 1); else selection.value.push(id);
    }
    function selectMany(ids) {
      ids.forEach(id => { if (!selection.value.includes(id)) selection.value.push(id); });
    }
    function deselectMany(ids) {
      selection.value = selection.value.filter(id => !ids.includes(id));
    }

    // "Modifier" sur la sélection : 1 tâche = popup complète, plusieurs = popup de modification groupée
    // '__keep' = ne rien changer
    const bulkForm = reactive({
      open: false, ids: [], category: '__keep', points: '', kind: '__keep', status: '', projectId: '__keep',
      urgency: '__keep', difficulty: '__keep', startDate: '', clearStartDate: false, due: '', clearDue: false, workCategoryNames: [], editWorkCategories: false,
    });

    function editSelected(ids) {
      if (ids.length === 1) {
        const t = data.tasks.find(x => x.id === ids[0]);
        if (t) openTaskForm(t);
        return;
      }
      Object.assign(bulkForm, {
        open: true, ids: [...ids], category: '__keep', points: '', kind: '__keep', status: '', projectId: '__keep',
        urgency: '__keep', difficulty: '__keep', startDate: '', clearStartDate: false, due: '', clearDue: false, workCategoryNames: [], editWorkCategories: false, workCategoryNames: [], editWorkCategories: false,
      });
    }

    function saveBulk() {
      let gained = 0;
      bulkForm.ids.forEach(id => {
        const t = data.tasks.find(x => x.id === id);
        if (!t) return;
        const was = t.status;
        if (t.scope === 'work') {
          if (bulkForm.editWorkCategories) {
            t.workCategoryNames = [...bulkForm.workCategoryNames];
            t.category = t.workCategoryNames[0] || '';
          }
        } else if (bulkForm.category !== '__keep') t.category = bulkForm.category;
        if (bulkForm.points !== '' && bulkForm.points !== null && Number.isFinite(Number(bulkForm.points))) {
          t.points = Math.max(0, Math.round(Number(bulkForm.points)));
        }
        if (bulkForm.kind !== '__keep') t.malus = bulkForm.kind === 'malus';
        if (bulkForm.status) setStatus(t, bulkForm.status);
        if (was !== 'done' && t.status === 'done') gained += taskValue(t);
        if (t.scope !== 'work' && bulkForm.projectId !== '__keep') t.projectId = bulkForm.projectId;
        if (bulkForm.urgency !== '__keep') t.urgency = bulkForm.urgency;
        if (bulkForm.difficulty !== '__keep') t.difficulty = bulkForm.difficulty;
        if (bulkForm.clearStartDate) t.startDate = '';
        else if (bulkForm.startDate) t.startDate = bulkForm.startDate;
        if (bulkForm.clearDue) t.due = '';
        else if (bulkForm.due) t.due = bulkForm.due;
      });
      notify(gained ? `${bulkForm.ids.length} tâches modifiées · ${fmtPts(gained)}` : `${bulkForm.ids.length} tâches modifiées`);
      bulkForm.open = false;
    }

    // Supprime des tâches. Les points des tâches TERMINÉES supprimées sont conservés (data.archived).
    function removeTasks(ids) {
      const set = new Set(ids);
      data.tasks.filter(t=>set.has(t.id)).forEach(t=>data.trash.unshift({id:uid(),type:'task',deletedAt:new Date().toISOString(),payload:clone(t)}));
      data.tasks.filter(t => set.has(t.id) && t.status === 'done').forEach(t => {
        data.archived = (Number(data.archived) || 0) + taskValue(t);
      });
      data.tasks = data.tasks.filter(t => !set.has(t.id));
    }

    function deleteSelected(ids) {
      if (!ids.length) return;
      const done = data.tasks.filter(t => ids.includes(t.id) && t.status === 'done');
      const keep = done.reduce((s, t) => s + taskValue(t), 0);
      let msg = ids.length === 1 ? 'Supprimer la tâche sélectionnée ?' : `Supprimer les ${ids.length} tâches sélectionnées ?`;
      if (done.length) msg += `\n\nLes points des tâches terminées (${fmtPts(keep)}) sont conservés.`;
      if (!confirm(msg)) return;
      removeTasks(ids);
    }

    function deleteTask(task) {
      const keep = task.status === 'done' ? `\n\nSes points (${fmtPts(taskValue(task))}) sont conservés.` : '';
      if (!confirm(`Supprimer la tâche « ${task.title} » ?${keep}`)) return;
      removeTasks([task.id]);
    }

    // On oublie les tâches sélectionnées qui n'existent plus
    watch(() => data.tasks.length, () => {
      selection.value = selection.value.filter(id => data.tasks.some(t => t.id === id));
    });

    // Brouillons enregistrés localement, indépendamment des synchronisations Firebase.
    watch(taskForm,()=>{if(taskForm.open&&!taskForm.id){persistedDrafts.task=clone(taskForm);saveDrafts();}},{deep:true});
    watch(quickForm,()=>{if(quickForm.open){persistedDrafts.quick=clone(quickForm);saveDrafts();}},{deep:true});
    watch(ticketDraft,()=>saveDrafts(),{deep:true});
    // Échap ferme les popups
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      // Ne jamais fermer accidentellement un formulaire avec des données en cours.
      if (e.target && e.target.closest && e.target.closest('.modal')) return;
      // Fermeture par Échap désactivée pour préserver toute saisie en cours.
    });

    // Points à gagner dans les listes Aujourd'hui / À venir (les malus comptent en négatif)
    const sumToEarn = list => list.filter(t => t.status !== 'done').reduce((s, t) => s + taskValue(t), 0);
    const todayPoints    = computed(() => sumToEarn(todayTasks.value));
    const upcomingPoints = computed(() => sumToEarn(upcomingTasks.value));

    function changeStatus(task, newStatus) {
      if(newStatus==='done'&&blockingTask(task)){notify('Tâche bloquée : termine d’abord « '+blockingTask(task).title+' »');return;}
      const old = task.status;
      if (old === newStatus) return;
      setStatus(task, newStatus);
      const v = taskValue(task);
      if (old !== 'done' && newStatus === 'done') notify(`${fmtPts(v)} · tâche déplacée dans Terminés`);
      if (old === 'done' && newStatus !== 'done') notify(`${fmtPts(-v)} (tâche rouverte)`);
    }

    function duplicateTask(task,mode='tomorrow') {
      const copy=newTask({...task,id:uid(),title:task.title,status:'todo',doneAt:'',scope:task.scope||'personal'});
      if(mode==='tomorrow'){
        const d=new Date(today.value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);copy.due=d.toISOString().slice(0,10);
      } else {
        const title=prompt('Nom de la tâche suivante :',task.title+' (suite)');
        if(!title||!title.trim())return;
        copy.title=title.trim();copy.previousTaskId=task.id;copy.due=task.due||today.value;
      }
      data.tasks.push(copy);
      notify('Nouvelle tâche créée : '+copy.title);
    }

    function changePoints(task, value) {
      task.points = Math.max(0, Number(value) || 0);
    }

    function changeDue(task, value) {
      task.due = value || '';
    }

    // Modification directe depuis les tags : catégorie, projet, urgence, difficulté, bonus/malus, titre
    function updateTask(task, field, value) {
      if(field==='subtaskToggle'){const s=(task.subtasks||[]).find(x=>x.id===value);if(s)toggleTaskSubtask(task,s);return;}
      if(field==='subtaskPoints'){const s=(task.subtasks||[]).find(x=>x.id===value?.id);if(s)setSubtaskPoints(task,s,value.points);return;}
      if (field === 'title') {
        const v = String(value).trim();
        if (v) task.title = v;
      } else if (field === 'ticketName' && task.scope === 'work') {
        task.ticketName = String(value || '').trim();
      } else if (field === 'malus') {
        task.malus = value === true || value === 'true';
      } else if (field === 'workCategoryToggle' && task.scope === 'work') {
        const tags = workTags(task);
        task.workCategoryNames = tags.includes(value) ? tags.filter(c=>c!==value) : [...tags,value];
        task.category = task.workCategoryNames[0] || '';
      } else if (field === 'estimatedMinutes') {
        const raw = String(value ?? '').trim().replace(',', '.');
        const duration = raw === '' ? null : Number(raw);
        if (raw !== '' && (!Number.isFinite(duration) || duration <= 0 || duration > 100000 || Math.abs(duration * 100 - Math.round(duration * 100)) > 1e-7)) { notify('Durée invalide (maximum deux décimales)'); return; }
        task.estimatedMinutes = duration;
      } else if (field === 'estimatedEffort') {
        task.estimatedEffort = ['light','medium','high'].includes(value) ? value : '';
      } else if (['category', 'projectId', 'urgency', 'difficulty'].includes(field)) {
        if(task.scope==='work' && field==='projectId')return;
        task[field] = value || '';
      }
    }

    function projectName(id) {
      const p = data.projects.find(x => x.id === id);
      return p ? p.name : '';
    }

    /* ---------- Projets ---------- */
    const projectForm = reactive({ open: false, id: null, name: '', description: '', color: '#6366f1', tasks: [],startDate:'',endDate:'' });

    function openProjectForm(project = null) {
      if (project) {
        Object.assign(projectForm, {
          id: project.id, name: project.name, description: project.description || '',
          color: project.color || nextColor(data.projects.length), tasks: [],alterId:project.alterId||'',startDate:project.startDate||'',endDate:project.endDate||'',
        });
      } else {
        Object.assign(projectForm, {
          id: null, name: '', description: '', color: nextColor(data.projects.length),
          tasks: [{ title: '', category: '', points: 10, due: '' }],alterId:'',startDate:'',endDate:'',
        });
      }
      projectForm.open = true;
    }

    function addDraftTask() {
      projectForm.tasks.push({ title: '', category: '', points: 10, due: '' });
    }

    function saveProject() {
      const name = projectForm.name.trim();
      if (!name) return;
      if(projectForm.startDate && projectForm.endDate && projectForm.endDate<projectForm.startDate){notify('La fin du projet précède son début');return;}
      if (projectForm.id) {
        const p = data.projects.find(x => x.id === projectForm.id);
        if (p) { p.name = name; p.description = projectForm.description.trim(); p.color = projectForm.color;p.alterId=projectForm.alterId||'';p.startDate=projectForm.startDate||'';p.endDate=projectForm.endDate||''; }
      } else {
        const project = { id: uid(), name, description: projectForm.description.trim(), color: projectForm.color,alterId:projectForm.alterId||'',startDate:projectForm.startDate||'',endDate:projectForm.endDate||'' };
        data.projects.push(project);
        projectForm.tasks
          .filter(d => d.title.trim())
          .forEach(d => data.tasks.push(newTask({
            title: d.title.trim(),
            category: d.category || '',
            points: Math.max(0, Number(d.points) || 0),
            projectId: project.id,
            due: d.due || '',
          })));
      }
      projectForm.open = false;
    }

    function setProjectColor(project, color) { project.color = color; }

    function removeProject(project) {
      data.trash.unshift({id:uid(),type:'project',deletedAt:new Date().toISOString(),payload:clone(project),milestones:clone(data.projectMilestones.filter(m=>m.projectId===project.id))});
      data.projectMilestones=data.projectMilestones.filter(m=>m.projectId!==project.id);
      removeTasks(data.tasks.filter(t => t.projectId === project.id).map(t => t.id));
      data.projects = data.projects.filter(p => p.id !== project.id);
    }

    function projectTasks(project) {
      return data.tasks
        .filter(t => t.projectId === project.id && t.status !== 'done')
        .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    }

    function projectStats(project) {
      const list = data.tasks.filter(t => t.projectId === project.id);
      return {
        total: list.length,
        done: list.filter(t => t.status === 'done').length,
        points: list.reduce((s, t) => s + taskValue(t), 0) + data.projectMilestones.filter(m=>m.projectId===project.id).reduce((sum,m)=>sum+Math.max(0,Number(m.points)||0),0),
        milestonesTotal:data.projectMilestones.filter(m=>m.projectId===project.id).length,
        milestonesDone:data.projectMilestones.filter(m=>m.projectId===project.id&&milestoneDone(m)).length,
      };
    }

    // Urgence maximale des tâches d'un projet, uniquement pour le tri des projets.
    function projectTopUrgency(project) {
      const tasks = data.tasks.filter(t => t.projectId === project.id && t.scope !== 'work');
      const rank = id => levelRank(data.urgencies, id);
      const top = tasks.reduce((best, t) => rank(t.urgency) > rank(best) ? t.urgency : best, '');
      return data.urgencies.find(u => u.id === top) || null;
    }

    // Tri des projets : ordre manuel (glisser-déposer) ou par urgence
    const projectAlterFilter=ref('');
    const activeProjects = computed(() => sortedProjects.value.filter(p=>!p.completed));
    const finishedProjects = computed(() => sortedProjects.value.filter(p=>p.completed));
    function setProjectCompleted(project,completed){ project.completed=!!completed; project.completedAt=completed?today.value:''; }
    const sortedProjects = computed(() => {
      const filtered=data.projects.filter(p=>!projectAlterFilter.value||(projectAlterFilter.value==='__none'?!p.alterId:p.alterId===projectAlterFilter.value));
      if(ui.projectSort==='alter')return [...filtered].sort((a,b)=>String(data.alters.find(z=>z.id===a.alterId)?.name||'').localeCompare(String(data.alters.find(z=>z.id===b.alterId)?.name||''),'fr'));
      if (ui.projectSort !== 'urgency') return filtered;
      const rank = p => { const u = projectTopUrgency(p); return u ? levelRank(data.urgencies, u.id) : 0; };
      return [...filtered].sort((a, b) => rank(b) - rank(a));   // tri stable : à égalité, l'ordre manuel est gardé
    });

    // Replier / déplier les tâches d'un projet (mémorisé sur cet appareil)
    const isProjectOpen = id => !ui.collapsedProjects.includes(id);
    function toggleProjectOpen(id) {
      const i = ui.collapsedProjects.indexOf(id);
      if (i >= 0) ui.collapsedProjects.splice(i, 1); else ui.collapsedProjects.push(id);
    }
    function setAllProjectsOpen(open) {
      ui.collapsedProjects = open ? [] : data.projects.map(p => p.id);
    }

    // Sélection des projets : Modifier / Supprimer n'apparaissent qu'une fois un projet sélectionné
    const projectSelection = ref([]);

    function toggleProjectSelect(id) {
      const i = projectSelection.value.indexOf(id);
      if (i >= 0) projectSelection.value.splice(i, 1); else projectSelection.value.push(id);
    }
    function onProjectClick(event, project) {
      if (event.target.closest('select, input, button, label, a, option, textarea, .drag-handle, .project-task')) return;
      if (window.getSelection && String(window.getSelection())) return;
      toggleProjectSelect(project.id);
    }
    function selectAllProjects() { projectSelection.value = data.projects.map(p => p.id); }
    function clearProjectSelection() { projectSelection.value = []; }

    function editSelectedProject() {
      if (projectSelection.value.length !== 1) return;
      const p = data.projects.find(x => x.id === projectSelection.value[0]);
      if (p) openProjectForm(p);
    }

    function deleteSelectedProjects() {
      const projects = data.projects.filter(p => projectSelection.value.includes(p.id));
      if (!projects.length) return;
      const nTasks = data.tasks.filter(t => projects.some(p => p.id === t.projectId)).length;
      const names = projects.length === 1 ? `le projet « ${projects[0].name} »` : `les ${projects.length} projets sélectionnés`;
      const msg = nTasks
        ? `Supprimer ${names} et ses ${nTasks} tâche(s) ? (Les points des tâches terminées sont conservés.)`
        : `Supprimer ${names} ?`;
      if (!confirm(msg)) return;
      projects.forEach(removeProject);
      projectSelection.value = [];
    }

    watch(() => data.projects.length, () => {
      projectSelection.value = projectSelection.value.filter(id => data.projects.some(p => p.id === id));
    });

    // Réorganiser les projets : glisser-déposer (poignée) ou boutons monter / descendre
    const dragProject = reactive({ from: -1, over: -1 });

    function onProjectDragStart(event, index) {
      dragProject.from = index;
      try {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));   // requis par Firefox
        const card = event.target.closest('.project');
        if (card && event.dataTransfer.setDragImage) event.dataTransfer.setDragImage(card, 20, 20);
      } catch (e) { /* navigateur sans dataTransfer complet */ }
    }
    function onProjectDragOver(index) {
      if (dragProject.from >= 0) dragProject.over = index;
    }
    function onProjectDrop(index) {
      const from = dragProject.from;
      if (from >= 0 && from !== index && ui.projectSort === 'manual') {
        const [moved] = data.projects.splice(from, 1);
        data.projects.splice(index, 0, moved);
      }
      onProjectDragEnd();
    }
    function onProjectDragEnd() {
      dragProject.from = -1;
      dragProject.over = -1;
    }
    function moveProject(index, delta) {
      const j = index + delta;
      if (j < 0 || j >= data.projects.length) return;
      const [moved] = data.projects.splice(index, 1);
      data.projects.splice(j, 0, moved);
    }

    /* ---------- Récompenses ---------- */
    const rewardForm = reactive({ open: false, id: null, name: '', cost: 50, category: '', conditions: [] });
    function addRewardCondition() { rewardForm.conditions.push({id:uid(),text:'',done:false}); }
    function rewardConditionsMet(r) { return (r.conditions||[]).every(c=>c.done); }
    function canClaimReward(r) { return balance.value + (Number(r.saved)||0) >= r.cost && rewardConditionsMet(r); }

    function openRewardForm(reward = null) {
      if (reward) Object.assign(rewardForm, { id: reward.id, name: reward.name, cost: reward.cost, category: reward.category || '', conditions:clone(reward.conditions||[]) });
      else Object.assign(rewardForm, { id: null, name: '', cost: 50, category: '', conditions:[] });
      rewardForm.open = true;
    }

    function saveReward() {
      const name = rewardForm.name.trim();
      if (!name) return;
      const payload = { name, cost: Math.max(1, Number(rewardForm.cost) || 1), category: rewardForm.category || '', conditions:rewardForm.conditions.filter(c=>String(c.text||'').trim()).map(c=>({id:c.id||uid(),text:String(c.text).trim(),done:!!c.done})) };
      if (rewardForm.id) {
        const r = data.rewards.find(x => x.id === rewardForm.id);
        if (r) { if(Number(r.saved)>payload.cost) {r.saved=payload.cost;} Object.assign(r, payload); }
      } else {
        data.rewards.push({ id: uid(), ...payload });
      }
      rewardForm.open = false;
    }

    function deleteReward(reward) {
      if (!confirm(`Supprimer la récompense « ${reward.name} » ? (Celles déjà gagnées restent dans l'inventaire.)`)) return;
      data.trash.unshift({id:uid(),type:'reward',deletedAt:new Date().toISOString(),payload:clone(reward)});
      data.rewards = data.rewards.filter(r => r.id !== reward.id);
    }

    function claimReward(reward) {
      const reserved = Number(reward.saved)||0;
      if (!canClaimReward(reward)) { notify("Points insuffisants ou conditions non validées"); return; }
      data.spent += reward.cost;
      reward.saved=0;
      const achievedConditions = clone(reward.conditions||[]);
      (reward.conditions||[]).forEach(c=>{c.done=false;});
      data.inventory.unshift({
        id: uid(), rewardId:reward.id, name: reward.name, category: reward.category || '', cost: reward.cost, conditions:achievedConditions, date: todayStr(), used: false, usedAt:'',
      });
      notify(`Récompense gagnée : ${reward.name} ! Elle est dans l'Inventaire`);
    }

    /* ---------- Inventaire ---------- */
    const invForm = reactive({ id: null, name: '', category: '' });

    function startEditInv(item) {
      Object.assign(invForm, { id: item.id, name: item.name, category: item.category || '' });
    }

    function saveInv() {
      const item = data.inventory.find(i => i.id === invForm.id);
      if (item && invForm.name.trim()) {
        item.name = invForm.name.trim();
        item.category = invForm.category || '';
      }
      invForm.id = null;
    }

    function setInventoryUsed(item,used){item.used=!!used;item.usedAt=used?todayStr():'';}

    function deleteInv(item) {
      if (!confirm(`Retirer « ${item.name} » de l'inventaire ? (Les points ne sont pas rendus.)`)) return;
      data.trash.unshift({id:uid(),type:'inventory',deletedAt:new Date().toISOString(),payload:clone(item),refunded:false});
      data.inventory = data.inventory.filter(i => i.id !== item.id);
    }

    function refundInv(item) {
      if (!confirm(`Retirer « ${item.name} » et rendre ${item.cost} pts ?`)) return;
      data.spent = Math.max(0, data.spent - item.cost);
      data.trash.unshift({id:uid(),type:'inventory',deletedAt:new Date().toISOString(),payload:clone(item),refunded:true});
      data.inventory = data.inventory.filter(i => i.id !== item.id);
      notify(`+${item.cost} pts remboursés`);
    }

    /* ---------- Habitudes et routines ---------- */
    // V64 : paliers manuels. Le plan est conservé dans chaque habitude et ne modifie
    // jamais les points des réalisations passées. Activation explicite uniquement.
    function addHabitProgressionStep(){
      const target=Math.floor(Number(habitForm.progressionNewTarget));
      if(!Number.isFinite(target)||target<1||target>7){notify('Objectif hebdomadaire de 1 à 7 nécessaire');return;}
      habitForm.progressionSteps.push({id:uid(),weeklyTarget:target});
      habitForm.progressionNewTarget=target;
    }
    function removeHabitProgressionStep(index){habitForm.progressionSteps.splice(index,1);}
    function activateHabitProgression(h,index){
      const steps=Array.isArray(h.progressionSteps)?h.progressionSteps:[];
      const step=steps[index];if(!step)return;
      const target=Math.floor(Number(step.weeklyTarget));if(!(target>=1&&target<=7))return;
      const msg=h.frequency==='weekly'
        ? 'Activer le palier '+target+' fois/semaine pour « '+h.title+' » ?'
        : 'Ce palier utilisera une fréquence hebdomadaire de '+target+' fois/semaine pour « '+h.title+' ». Confirmer ?';
      if(!confirm(msg))return;
      // Les validations et les points déjà enregistrés sont préservés.
      h.frequency='weekly';h.weeklyTarget=target;h.activeProgressionStep=index;
      h.progressionHistory=Array.isArray(h.progressionHistory)?h.progressionHistory:[];
      h.progressionHistory.push({date:today.value,index,target});
      notify('Palier activé : '+target+' fois/semaine');
    }
    function habitProgressionCompleted(h){
      const k=monday(today.value);return (h.history||[]).filter(d=>d>=k&&d<=today.value).length;
    }
    const habitForm = reactive({open:false,id:null,title:'',frequency:'daily',weekdays:[],every:2,weeklyTarget:3,startDate:'',endDate:'',completed:false,basePoints:1,comboPoints:0.25,maxPoints:10,malus:false,quantityEnabled:false,quantityMax:3,quantityBonus:0.10,pausedUntil:'',progressionSteps:[],progressionNewTarget:3});
    const habitWeekdays = [{id:1,label:'Lun'},{id:2,label:'Mar'},{id:3,label:'Mer'},{id:4,label:'Jeu'},{id:5,label:'Ven'},{id:6,label:'Sam'},{id:0,label:'Dim'}];
    function openHabitForm(habit = null) {
      Object.assign(habitForm, habit ? {open:true,id:habit.id,title:habit.title,frequency:habit.frequency,weekdays:[...(habit.weekdays||[])],every:habit.every||2,weeklyTarget:habit.weeklyTarget||3,startDate:habit.startDate||habit.createdAt||todayStr(),endDate:habit.endDate||'',completed:!!habit.completed,basePoints:habit.basePoints??0,malus:!!habit.malus,comboPoints:habit.comboPoints??0,maxPoints:habit.maxPoints??'',quantityEnabled:!!habit.quantityEnabled,quantityMax:habit.quantityMax||3,quantityBonus:habit.quantityBonus??0.10,pausedUntil:habit.pausedUntil||'',progressionSteps:clone(habit.progressionSteps||[]),progressionNewTarget:3} : {open:true,id:null,title:'',frequency:'daily',weekdays:[],every:2,weeklyTarget:3,startDate:todayStr(),endDate:'',completed:false,basePoints:1,comboPoints:0.25,maxPoints:10,malus:false,quantityEnabled:false,quantityMax:3,quantityBonus:0.10,pausedUntil:'',progressionSteps:[],progressionNewTarget:3});
    }
    function saveHabit() {
      const title = habitForm.title.trim(); if (!title) return;
      if(habitForm.endDate && habitForm.endDate < habitForm.startDate) { notify("La date de fin doit être après la date de début"); return; }
      if((habitForm.progressionSteps||[]).some(step=>!Number.isInteger(Number(step.weeklyTarget))||Number(step.weeklyTarget)<1||Number(step.weeklyTarget)>7)){notify('Chaque palier doit être compris entre 1 et 7 fois/semaine');return;}
      const fields = {title,frequency:habitForm.frequency,weekdays:[...habitForm.weekdays],every:Math.max(1,Number(habitForm.every)||2),weeklyTarget:Math.max(1,Math.min(7,Number(habitForm.weeklyTarget)||3)),startDate:habitForm.startDate||todayStr(),endDate:habitForm.endDate||'',completed:!!habitForm.completed,malus:!!habitForm.malus,basePoints:Math.max(0,Number(habitForm.basePoints)||0),comboPoints:Math.max(0,Number(habitForm.comboPoints)||0),maxPoints:habitForm.maxPoints === '' || habitForm.maxPoints === null ? null : Math.max(0,Number(habitForm.maxPoints)||0),quantityEnabled:!!habitForm.quantityEnabled,quantityMax:Math.max(1,Number(habitForm.quantityMax)||1),quantityBonus:Math.max(0,Number(habitForm.quantityBonus)||0),pausedUntil:habitForm.pausedUntil||'',progressionSteps:clone(habitForm.progressionSteps||[])};
      if (habitForm.id) {const h=data.habits.find(x=>x.id===habitForm.id);if(h) { if (!h.pointAwards) h.pointAwards = Object.fromEntries(habitAwards(h).map(a=>[a.date,a.points])); Object.assign(h,fields); }}
      else data.habits.push({id:uid(),...fields,createdAt:todayStr(),history:[],postponed:[]});
      habitForm.open=false;
    }
    const dayDiff = (a,b) => Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
    const monday = date => {const d=new Date(date+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
    /* V91 : journée difficile. Malus en pause ce jour-là, et un jour difficile ne casse pas une série quotidienne. */
    const lowEnergyToday = computed(() => (data.lowEnergyDays||[]).includes(today.value));
    function isLowEnergyDay(date){return (data.lowEnergyDays||[]).includes(date);}
    function gapIsLowEnergy(from,to){for(let i=1;i<dayDiff(from,to);i++){const d=new Date(from+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);if(!isLowEnergyDay(d.toISOString().slice(0,10)))return false;}return true;}
    function toggleLowEnergy(){
      if(!Array.isArray(data.lowEnergyDays))data.lowEnergyDays=[];
      if(lowEnergyToday.value){data.lowEnergyDays=data.lowEnergyDays.filter(d=>d!==today.value);notify('Journée normale');}
      else {data.lowEnergyDays.push(today.value);notify('Journée difficile : 3 choses max, malus en pause, séries protégées 💛');}
    }
    const lowEnergyItems = computed(() => {
      const items=[];
      for(const t of todayTasks.value){if(items.length>=3)break;if(t.status!=='done')items.push({kind:'task',id:t.id,title:t.title,ref:t});}
      for(const h of dashboardHabits.value){if(items.length>=3)break;if(!h.malus&&!habitDoneToday(h))items.push({kind:'habit',id:h.id,title:h.title,ref:h});}
      return items;
    });
    function habitPenaltiesToday(h) {return (h.penalties||[]).filter(x=>x.date===today.value).length;}
    function penalizeHabit(h) {
      if(!h.malus || habitIsFinished(h) || (h.startDate||h.createdAt||today.value)>today.value)return;
      if(lowEnergyToday.value){notify('Journée difficile : les malus sont en pause aujourd’hui.');return;}
      const points=Math.max(0,Number(h.basePoints)||0);
      if(!points)return notify('Définis un malus supérieur à zéro');
      if(!Array.isArray(h.penalties))h.penalties=[];
      h.penalties.push({id:uid(),date:today.value,points});
      notify('−'+points+' pts · '+h.title);
    }
    function undoHabitPenalty(h) {
      const i=(h.penalties||[]).map((p,i)=>({p,i})).filter(x=>x.p.date===today.value).pop();
      if(i && confirm('Annuler le dernier malus du jour ?'))h.penalties.splice(i.i,1);
    }
    function habitAwards(h) {
      const dates=[...new Set(h.history||[])].filter(d=>d && d>=(h.startDate||h.createdAt||'0000')).sort();
      let streak=0,previous='';
      return dates.map(date=>{
        // Une série quotidienne est rompue si un jour manque. Les autres fréquences
        // comptent les réalisations consécutives du planning, sans jour obligatoire entre deux.
        if(h.frequency==='daily' && previous && dayDiff(previous,date)!==1 && !gapIsLowEnergy(previous,date))streak=0;
        streak++;previous=date;
        const calculated=Math.max(0,Number(h.basePoints)||0)+Math.max(0,Number(h.comboPoints)||0)*(streak-1);
        const limit = h.maxPoints === undefined || h.maxPoints === null || h.maxPoints === '' ? Infinity : Math.max(0,Number(h.maxPoints)||0);
        const awarded = h.pointAwards && Object.prototype.hasOwnProperty.call(h.pointAwards,date) ? h.pointAwards[date] : Math.round(Math.min(calculated,limit)*100)/100;
        return {date,points:awarded,streak};
      });
    }
    function habitIsFinished(h) { return !!h.completed || !!(h.endDate && h.endDate < today.value); }
    function markHabitFinished(h) { if(!confirm('Marquer cette routine comme terminée ?'))return; h.completed=true; h.endDate=h.endDate||today.value; }
    function habitLateDays(h){
      if(h.malus || habitIsFinished(h) || (h.lateDeferredUntil && h.lateDeferredUntil>today.value))return 0;
      const start=h.startDate||h.createdAt||today.value;
      if(start>today.value || habitDoneToday(h))return 0;
      const last=[...(h.history||[])].filter(d=>d<today.value).sort().pop();
      const from=last||start;
      let n=0;
      for(let i=last?1:0;i<=Math.min(3650,dayDiff(from,today.value));i++){
        const d=new Date(from+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);
        const day=d.toISOString().slice(0,10);
        if(day>=today.value||day<start||(h.postponed||[]).includes(day)||isLowEnergyDay(day))continue;
        const dow=d.getUTCDay();
        if(h.frequency==='daily'||h.frequency==='weekdays'&&(h.weekdays||[]).includes(dow)||h.frequency==='interval'&&dayDiff(start,day)%Math.max(1,h.every||2)===0)n++;
      }
      return h.frequency==='weekly'?Math.max(0,Math.floor(dayDiff(start,today.value)/7)*(h.weeklyTarget||3)-(h.history||[]).length):n;
    }
    function habitQuantity(h){
      if(!h.quantityEnabled)return null;
      const day=(h.dailyQuantities||{})[today.value]||{};
      return {done:day.done??0,max:day.max??h.quantityMax??1};
    }
    function setHabitQuantity(h,field,value){
      if(!h.dailyQuantities)h.dailyQuantities={};
      const day=h.dailyQuantities[today.value]||{done:0,max:h.quantityMax||1};
      day[field]=Math.max(field==='max'?1:0,Number(value)||0);
      if(day.done>day.max)day.done=day.max;
      h.dailyQuantities[today.value]=day;
    }
    function habitDoneToday(h) {return (h.history||[]).includes(today.value);}
    function habitDueOn(h,date) {
      if(h.completed||(h.endDate&&h.endDate<date)||(h.pausedUntil&&h.pausedUntil>=date))return false;
      if(h.lateDeferredUntil && h.lateDeferredUntil>date)return false;
      const start=h.startDate||h.createdAt||today.value;
      if(h.malus)return start<=date;
      if(start>date)return false;
      if((h.history||[]).includes(date))return true;
      if(h.forceDue===date)return true;
      if((h.postponed||[]).includes(date))return false;
      const dow=new Date(date+'T12:00:00Z').getUTCDay();
      if(h.frequency==='weekdays')return (h.weekdays||[]).includes(dow);
      if(h.frequency==='interval')return dayDiff(start,date)%Math.max(1,h.every||2)===0;
      if(h.frequency==='weekly')return (h.history||[]).filter(d=>monday(d)===monday(date)).length<(h.weeklyTarget||3);
      return true;
    }
    function habitDue(h){return habitDueOn(h,today.value);}
    const dashboardHabits = computed(() => data.habits.filter(h=>(!h.pausedUntil||h.pausedUntil<today.value)&&(habitDue(h)||habitLateDays(h)>0)));
    const pausedDashboardHabits = computed(() => data.habits.filter(h=>!habitIsFinished(h)&&h.pausedUntil&&h.pausedUntil>=today.value));
    function completeHabit(h) {
      if(h.malus || habitIsFinished(h)||(h.pausedUntil&&h.pausedUntil>=today.value))return;
      if ((h.startDate||h.createdAt||today.value)>today.value || habitDoneToday(h)) return;
      if (!confirm('Confirmer la réalisation de « '+h.title+' » aujourd’hui ?')) return;
      if (!Array.isArray(h.history)) h.history=[];
      h.history.push(today.value);
      if (!h.pointAwards) h.pointAwards={};
      const baseAward=habitAwards(h).find(a=>a.date===today.value)?.points ?? 0;
      const q=habitQuantity(h);
      // Bonus proportionnel aux unités effectuées, même si l'objectif n'est pas atteint.
      h.pointAwards[today.value]=Math.round((baseAward+(q ? q.done*Math.max(0,Number(h.quantityBonus)||0) : 0))*100)/100;
      h.postponed=(h.postponed||[]).filter(d=>d!==today.value);
      notify('Habitude enregistrée');
    }
    function missedHabitDates(h) {
      if (h.malus || habitIsFinished(h)) return [];
      const start=h.startDate||h.createdAt||today.value;
      const result=[];
      for(let i=1;i<=Math.min(90,Math.max(0,dayDiff(start,today.value)));i++) {
        const d=new Date(today.value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-i);
        const date=d.toISOString().slice(0,10);
        if(date<start)break;
        if((h.history||[]).includes(date)||(h.postponed||[]).includes(date))continue;
        if(h.pausedUntil && date<=h.pausedUntil && date>=start)continue;
        const dow=d.getUTCDay();
        if(h.frequency==='daily' ||
          h.frequency==='weekdays'&&(h.weekdays||[]).includes(dow) ||
          h.frequency==='interval' && dayDiff(start,date)%Math.max(1,h.every||2)===0)
          result.push(date);
      }
      return result;
    }
    function completeHabitPast(h) {
      const dates=missedHabitDates(h);
      if(!dates.length){notify('Aucune occurrence quotidienne passée à régulariser (90 jours)');return;}
      const date=prompt('Date réellement effectuée (AAAA-MM-JJ) :\n'+dates.slice(0,10).join(', '),dates[0]);
      if(date===null)return;
      if(!dates.includes(date)){notify('Date non prévue, déjà validée ou hors période');return;}
      if(!confirm('Enregistrer « '+h.title+' » comme effectuée le '+date+' ?'))return;
      if(!Array.isArray(h.history))h.history=[];
      if(!h.pointAwards)h.pointAwards=Object.fromEntries(habitAwards(h).map(a=>[a.date,a.points]));
      h.history.push(date);h.history.sort();
      const award=habitAwards(h).find(a=>a.date===date);
      h.pointAwards[date]=award?.points??0;
      notify('Habitude validée rétroactivement le '+date);
    }
    function undoHabitPast(h,date) {
      if (h.malus || !(h.history||[]).includes(date)) return;
      if (!confirm('Annuler la validation du '+date+' pour « '+h.title+' » ? Les points correspondants seront retirés.')) return;
      h.history=h.history.filter(d=>d!==date);
      if (h.pointAwards) delete h.pointAwards[date];
      notify('Validation du '+date+' annulée');
    }
    function habitPeriodStats(h,days=28) {
      const end=today.value;
      const from=dateAddSafe(end,-days+1);
      const start=[from,h.startDate||h.createdAt||from].sort().pop();
      const stop=[end,h.endDate||end].sort()[0];
      if(start>stop) return {expected:0,done:0,postponed:0,rate:null};
      let expected=0,done=0,postponed=0;
      const history=new Set(h.history||[]),reports=new Set(h.postponed||[]);
      if(h.frequency==='weekly') {
        const weeks=new Map();
        for(let d=start;d<=stop;d=dateAddSafe(d,1)){
          if(h.pausedUntil && d<=h.pausedUntil && d>=start)continue;
          const w=monday(d);if(!weeks.has(w))weeks.set(w,[]);weeks.get(w).push(d);
        }
        for(const dates of weeks.values()){
          const target=Math.min(Math.max(1,Number(h.weeklyTarget)||3),dates.length);
          expected+=target;
          done+=Math.min(target,dates.filter(d=>history.has(d)).length);
        }
      } else {
        for(let d=start;d<=stop;d=dateAddSafe(d,1)){
          if(h.pausedUntil&&d<=h.pausedUntil)continue;
          const dow=new Date(d+'T12:00:00Z').getUTCDay();
          const scheduled=h.frequency==='daily'||h.frequency==='weekdays'&&(h.weekdays||[]).includes(dow)||h.frequency==='interval'&&dayDiff(h.startDate||h.createdAt||start,d)%Math.max(1,Number(h.every)||2)===0;
          if(!scheduled&&!history.has(d))continue;
          if(reports.has(d)){postponed++;continue;}
          expected++;if(history.has(d))done++;
        }
      }
      return {expected,done,postponed,rate:expected?Math.round(done/expected*100):null};
    }
    function dateAddSafe(value,days){const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
    function postponeLateHabit(h) {
      const dates=missedHabitDates(h);
      if(!dates.length){notify('Aucune occurrence passée à reporter (90 jours)');return;}
      const date=prompt('Occurrence à reporter (AAAA-MM-JJ) :',dates[0]);
      if(date===null)return;
      if(!dates.includes(date)){notify('Date non admissible');return;}
      if(!confirm('Reporter l’occurrence du '+date+' à demain ?'))return;
      if(!Array.isArray(h.postponed))h.postponed=[];
      if(!h.postponed.includes(date))h.postponed.push(date);
      const tomorrow=dateAddSafe(today.value,1);
      h.forceDue=tomorrow;
      // Masquer le retard ET la proposition du jour jusqu'à demain.
      // Les autres occurrences en retard ne sont pas effacées silencieusement.
      h.lateDeferredUntil=tomorrow;
      notify('Occurrence du '+date+' reportée au '+tomorrow+'. Reprise demain.');
    }
    function postponeHabit(h) {
      if (!confirm('Reporter « '+h.title+' » à demain ?')) return;
      const d=new Date(today.value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);
      const tomorrow=d.toISOString().slice(0,10);
      if (!Array.isArray(h.postponed)) h.postponed=[];
      if (!h.postponed.includes(today.value)) h.postponed.push(today.value);
      h.forceDue=tomorrow;
      h.lateDeferredUntil=tomorrow;
    }
    function undoHabit(h) { if(!confirm('Annuler la réalisation du jour ?'))return; h.history=(h.history||[]).filter(d=>d!==today.value); if(h.pointAwards)delete h.pointAwards[today.value]; }
    function deleteHabit(h) {if(confirm('Supprimer cette habitude et son historique ?')) {data.trash.unshift({id:uid(),type:'habit',deletedAt:new Date().toISOString(),payload:clone(h)});data.habits=data.habits.filter(x=>x.id!==h.id);}}
    const habitCount = h => (h.history||[]).length;

    /* ---------- Idées d'activités ---------- */
    const randomActivity=ref(null);
    function pickRandomActivity(){if(!data.activities.length){randomActivity.value=null;return;}randomActivity.value=data.activities[Math.floor(Math.random()*data.activities.length)];}
    const activityForm=reactive({open:false,id:null,title:'',points:10});
    function openActivityForm(a=null){Object.assign(activityForm,a?{open:true,id:a.id,title:a.title,points:a.points??10}:{open:true,id:null,title:'',points:10});}
    function saveActivity(){const title=activityForm.title.trim();if(!title)return;const payload={title,points:Math.max(0,Number(activityForm.points)||0)};
      const existing=data.activities.find(a=>a.id===activityForm.id);if(existing)Object.assign(existing,payload);else data.activities.push({id:uid(),...payload});activityForm.open=false;}
    function deleteActivity(a){if(confirm('Supprimer cette idée ?')){data.trash.unshift({id:uid(),type:'activity',deletedAt:new Date().toISOString(),payload:clone(a)});data.activities=data.activities.filter(x=>x.id!==a.id);}}
    function createFromActivity(a){data.tasks.push(newTask({title:a.title,points:a.points||0,scope:'personal',due:today.value}));notify('Tâche créée : '+a.title);view.value='all';}

    /* ---------- Défis personnalisables ---------- */
    // Les défis attribuent des points à la première réussite d'une période.
    // Les récompenses déjà attribuées ne changent pas lors de la modification d'un défi.
    const CHALLENGE_KINDS = [
      {id:'task-count',label:'Terminer X tâches'},
      {id:'all-tasks',label:'Terminer toutes les tâches prévues'},
      {id:'habit-count',label:'Effectuer X habitudes'},
      {id:'single-habit',label:'Réaliser X fois une habitude précise'},
      {id:'all-habits',label:'Effectuer toutes les habitudes prévues'},
      {id:'project-count',label:'Terminer X tâches d’un projet'},
      {id:'selected-tasks',label:'Terminer les tâches sélectionnées'},
      {id:'level-deadline',label:'Terminer les tâches d’une urgence / difficulté avant une date'}
    ];
    const challengeForm = reactive({open:false,id:null,name:'',kind:'task-count',scope:'personal',projectId:'',target:5,period:'daily',points:10,enabled:true,selectedTaskIds:[],urgency:'',difficulty:'',deadline:'',habitId:''});
    function openChallengeForm(ch = null) {
      Object.assign(challengeForm, ch ? {
        open:true,id:ch.id,name:ch.name,kind:ch.kind,scope:ch.scope||'personal',
        projectId:ch.projectId||'',target:ch.target||1,period:ch.period||'daily',
        points:ch.points||0,enabled:ch.enabled!==false,selectedTaskIds:[...(ch.selectedTaskIds||[])],urgency:ch.urgency||'',difficulty:ch.difficulty||'',deadline:ch.deadline||'',habitId:ch.habitId||''
      } : {open:true,id:null,name:'',kind:'task-count',scope:'personal',projectId:'',target:5,period:'daily',points:10,enabled:true,selectedTaskIds:[],urgency:'',difficulty:'',deadline:'',habitId:''});
    }
    function saveChallenge() {
      const name=String(challengeForm.name||'').trim();
      const target=Math.floor(Number(challengeForm.target));
      const points=Number(challengeForm.points);
      if (!name || !Number.isFinite(points) || points<0 || !Number.isFinite(target) || target<1 || target>100000) {notify('Nom, objectif et points invalides');return;}
      if (challengeForm.kind==='selected-tasks' && !challengeForm.selectedTaskIds.length) {notify('Sélectionne au moins une tâche');return;}
      if (challengeForm.kind==='level-deadline' && (!challengeForm.deadline || (!challengeForm.urgency && !challengeForm.difficulty))) {notify('Indique une date et au moins un niveau');return;}
      if (challengeForm.kind==='single-habit' && !data.habits.some(h=>h.id===challengeForm.habitId&&!h.malus)) {notify('Choisis une habitude active');return;}
      if (challengeForm.kind==='project-count' && !data.projects.some(p=>p.id===challengeForm.projectId)) {notify('Sélectionne un projet');return;}
      const targetHabit=data.habits.find(h=>h.id===challengeForm.habitId);
      const baselineFrom=today.value;
      const baseline=(challengeForm.kind==='single-habit'&&targetHabit)
        ?(targetHabit.history||[]).filter(d=>d>=baselineFrom&&d<=today.value).length:0;
      const fields={activationBaseline:baseline,baselinePeriodKey:challengeForm.period==='once'?'once':challengeForm.period==='weekly'?weekStart(today.value):today.value,name,kind:challengeForm.kind,habitId:challengeForm.kind==='single-habit'?challengeForm.habitId:'',scope:challengeForm.scope,projectId:challengeForm.kind==='project-count'?challengeForm.projectId:'',target,period:['selected-tasks','level-deadline'].includes(challengeForm.kind)?'once':challengeForm.period,points:Math.round(points*100)/100,enabled:challengeForm.enabled,selectedTaskIds:[...challengeForm.selectedTaskIds],urgency:challengeForm.urgency,difficulty:challengeForm.difficulty,deadline:challengeForm.deadline,deadlineTaskIds:challengeForm.kind==='level-deadline'?data.tasks.filter(t=>(!challengeForm.urgency||t.urgency===challengeForm.urgency)&&(!challengeForm.difficulty||t.difficulty===challengeForm.difficulty)).map(t=>t.id):[]};
      if (challengeForm.id) {
        const item=data.challenges.find(c=>c.id===challengeForm.id);
        if(item) Object.assign(item,fields,{activationDate:today.value,hiddenHome:false});
      } else data.challenges.push({id:uid(),...fields,activationDate:today.value});
      challengeForm.open=false;
      evaluateChallenges();
    }
    function newChallengeFromHabit(h){
      if(!h||h.malus){notify('Choisis une bonne habitude');return;}
      openChallengeForm();
      Object.assign(challengeForm,{name:'Défi : '+h.title,kind:'single-habit',habitId:h.id,
        target:Math.max(1,Math.min(7,Number(h.weeklyTarget)||3)),period:'weekly',points:5});
      view.value='challenges';
    }
    function deleteChallenge(c) {
      if(!confirm('Supprimer ce défi ? Les points déjà gagnés seront conservés.'))return;
      data.challenges=data.challenges.filter(x=>x.id!==c.id);
    }
    function hideChallengeHome(c) { const original=data.challenges.find(x=>x.id===c.id); if(original) original.hiddenHome=true; }
    function toggleChallenge(c) {c.enabled=!c.enabled;if(c.enabled){c.activationDate=today.value;evaluateChallenges();}}
    const weekStart = date => {
      const d=new Date(date+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
      return d.toISOString().slice(0,10);
    };
    const challengePeriodKey = (c,date) => c.period==='once'?'once':c.period==='weekly'?weekStart(date):date;
    function challengeProgress(c, date=today.value) {
      const start=c.period==='weekly'?weekStart(date):date;
      const end=c.period==='weekly' ? (()=>{const d=new Date(start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+6);return d.toISOString().slice(0,10);})() : date;
      const scopeOk=t=>c.scope==='both'||(c.scope==='work'?t.scope==='work':t.scope!=='work');
      const completed=t=>t.status==='done'&&t.doneAt>=start&&t.doneAt<=end;
      if(c.kind==='selected-tasks') {
        const ids=c.selectedTaskIds||[];
        const tasks=ids.map(id=>data.tasks.find(t=>t.id===id));
        const done=tasks.filter(t=>t&&t.status==='done').length;
        return {current:done,target:ids.length,complete:ids.length>0&&done===ids.length};
      }
      if(c.kind==='level-deadline') {
        const tasks=data.tasks.filter(t=>!Array.isArray(c.deadlineTaskIds)||c.deadlineTaskIds.includes(t.id)).filter(t=>
          (!c.urgency||t.urgency===c.urgency)&&(!c.difficulty||t.difficulty===c.difficulty));
        const done=tasks.filter(t=>t.status==='done'&&t.doneAt && t.doneAt<=c.deadline).length;
        return {current:done,target:tasks.length,complete:tasks.length>0&&done===tasks.length && today.value<=c.deadline};
      }
      if(c.kind==='single-habit'){
        const habit=data.habits.find(h=>h.id===c.habitId);
        const base=c.period==='once'?(c.activationDate||today.value):start;
        const from=base>(c.activationDate||base)?base:(c.activationDate||base);
        const raw=habit?(habit.history||[]).filter(d=>d>=from&&d<=end).length:0;
        const current=Math.max(0,raw-(challengePeriodKey(c,date)===(c.baselinePeriodKey||'')?(Number(c.activationBaseline)||0):0));
        const goal=Math.max(1,Number(c.target)||1);
        return {current,target:goal,complete:!!habit&&current>=goal};
      }
      if(c.kind==='all-habits'||c.kind==='habit-count') {
        // Une habitude prévue aujourd'hui compte dans le dénominateur.
        // Pour la semaine, les réalisations de la semaine sont comptées par habitude.
        const valid=data.habits.filter(h=> c.period==='weekly' ? true : habitDue(h));
        const done=valid.filter(h=>(h.history||[]).some(d=>d>=start&&d<=end)).length;
        const goal=c.kind==='all-habits'?valid.length:c.target;
        return {current:done,target:goal,complete:goal>0&&done>=goal};
      }
      if(c.kind==='project-count') {
        const n=data.tasks.filter(t=>t.projectId===c.projectId&&completed(t)).length;
        return {current:n,target:c.target,complete:n>=c.target};
      }
      const relevant=data.tasks.filter(scopeOk);
      if(c.kind==='all-tasks') {
        // Toutes les tâches dont l'échéance est dans la période, plus les retards
        // à terminer pendant cette période. Aucune tâche = défi non validé.
        const due=relevant.filter(t=>t.due&&t.due<=end && (t.status!=='done'||t.doneAt>=start));
        const done=due.filter(t=>t.status==='done'&&t.doneAt<=end).length;
        return {current:done,target:due.length,complete:due.length>0&&done===due.length};
      }
      const n=relevant.filter(completed).length;
      return {current:n,target:c.target,complete:n>=c.target};
    }
    const currentChallenges = computed(()=>data.challenges.map(c=>{
      const progress=challengeProgress(c);
      const award=data.challengeAwards.find(a=>a.challengeId===c.id&&a.periodKey===challengePeriodKey(c,today.value));
      return {...c,...progress,awarded:!!award};
    }));
    const challengeHistory = computed(()=>[...data.challengeAwards].sort((a,b)=>(b.date||'').localeCompare(a.date||'')));
    let evaluatingChallenges=false;
    function evaluateChallenges() {
      if(evaluatingChallenges) return;
      evaluatingChallenges=true;
      try {
        for(const c of data.challenges) {
          if(c.enabled===false)continue;
          const key=challengePeriodKey(c,today.value);
          // Un nouveau défi ne peut pas accorder des points pour les périodes passées.
          if(key < challengePeriodKey(c,c.activationDate||today.value))continue;
          if(data.challengeAwards.some(a=>a.challengeId===c.id&&a.periodKey===key))continue;
          if(!challengeProgress(c).complete)continue;
          data.challengeAwards.push({id:uid(),challengeId:c.id,challengeName:c.name,periodKey:key,date:today.value,points:Number(c.points)||0});
          notify('Défi réussi : '+c.name+' (+'+c.points+' pts)');
        }
      } finally {evaluatingChallenges=false;}
    }
    watch(data,()=>evaluateChallenges(),{deep:true,flush:'post'});
    watch(today,()=>evaluateChallenges());
    // Un défi peut devenir validé lors du chargement des données distantes.
    // On attend la première synchronisation pour évaluer lors de l'ouverture.

    /* ---------- Export / import / reset ---------- */
    function exportData() {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `todo-quest-${todayStr()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    function importData(event) {
      const input = event.target;
      const file = input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const json = JSON.parse(reader.result);
          const ok = ['tasks', 'projects', 'rewards', 'inventory'].every(k => Array.isArray(json[k]));
          if (!ok) throw new Error('format');
          const preview='Sauvegarde : '+json.tasks.length+' tâches, '+(json.workTickets||[]).length+' tickets, '+json.projects.length+' projets.';
          if (!confirm(preview+'\n\nCette opération REMPLACERA les données locales et pourra se propager à Firebase. Exporte tes données actuelles avant de continuer. Continuer ?')) return;
          applyData(json);
          notify(user.value ? 'Import réussi : synchronisation Firebase en cours' : 'Import réussi');
        } catch (e) {
          alert("Fichier invalide : ce n'est pas une sauvegarde Todo Quest.");
        } finally {
          input.value = '';
        }
      };
      reader.readAsText(file);
    }

    function resetAll() {
      const cloudNote = user.value ? ' Cela effacera aussi tes données dans le cloud.' : '';
      if (!confirm('Tout effacer (tâches, projets, catégories, récompenses, inventaire) ?' + cloudNote + ' Pense à exporter avant !')) return;
      Object.assign(data, defaultData());
      notify('Données réinitialisées');
    }

    /* ---------- Synchro cloud (Firebase) ---------- */
    // Actif seulement si firebase-config.js est rempli et que le SDK est chargé.
    const cfg = window.FIREBASE_CONFIG || {};
    const firebaseReady = Boolean(cfg.apiKey && cfg.projectId && window.firebase && firebase.apps); // synchronisation Firebase réactivée

    const user = ref(null);
    const syncState = ref(firebaseReady ? 'signedout' : 'local');
    const networkOnline=ref(typeof navigator==='undefined'||navigator.onLine!==false);
    if(typeof window.addEventListener==='function'){
      window.addEventListener('online',()=>{networkOnline.value=true;});
      window.addEventListener('offline',()=>{networkOnline.value=false;});
    }
    const syncLabel = computed(() => !networkOnline.value ? 'Signalé hors ligne : synchro non confirmée' : ({
      local:     'Firebase indisponible : données locales',
      signedout: 'Non connecté : données sur cet appareil uniquement',
      syncing:   'Synchronisation…',
      synced:    'Synchronisé',
      error:     'Erreur de synchro',
      conflict:  'Conflit : exporte tes données, puis recharge la page',
    }[syncState.value]));

    const clientId = uid();           // identifie cet onglet / appareil
    let auth = null, db = null, docRef = null;
    let unsubscribe = null, saveTimer = null, lastSyncedJson = '', firstSnapshot = true;
    let cloudInitialized = false; // aucune écriture avant lecture du premier état serveur
    let baseSnapshot = null; // dernier document distant connu
    let writingCloud = false;
    let hasConflict = false;

    async function pushToCloud() {
      if (!docRef || !cloudInitialized || hasConflict || writingCloud) return;
      writingCloud = true;
      syncState.value = 'syncing';
      const localCopy = JSON.parse(JSON.stringify(data));
      const localJson = JSON.stringify(localCopy);
      const clean = obj => Object.fromEntries(Object.entries(obj || {}).filter(([key]) => key !== '_by' && key !== '_savedAt'));
      const originalBase = clean(baseSnapshot);
      try {
        const merged = await db.runTransaction(async tx => {
          const doc = await tx.get(docRef);
          const latest = clean(doc.exists ? doc.data() : {});
          const result = window.TodoQuestMerge.threeWay(originalBase, localCopy, latest);
          if (result.conflicts.length) {
            const err = new Error('Conflit sur : ' + result.conflicts.slice(0, 8).join(', '));
            err.isSyncConflict = true;
            throw err;
          }
          const payload = { ...result.result, _by: clientId,
            _savedAt: firebase.firestore.FieldValue.serverTimestamp() };
          tx.set(docRef, payload);
          return result.result;
        });
        baseSnapshot = JSON.parse(JSON.stringify(merged));
        if (JSON.stringify(data) === localJson) {
          applyRemote(merged);
          syncState.value = 'synced';
        } else {
          // Une saisie a continue pendant la transaction: ne pas la perdre.
          lastSyncedJson = JSON.stringify(merged);
          syncState.value = 'syncing';
        }
      } catch (err) {
        console.error('Firestore V72 :', err);
        if (err.isSyncConflict) {
          hasConflict = true;
          syncState.value = 'conflict';
          notify('Conflit entre appareils : aucune donnee distante ecrasee. Exporte un JSON avant de recharger.');
        } else syncState.value = 'error';
      } finally {
        writingCloud = false;
        if (!hasConflict && docRef && cloudInitialized &&
            JSON.stringify(data) !== lastSyncedJson) {
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => { saveTimer = null; pushToCloud(); }, 1000);
        }
      }
    }

    function flushNow() {
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; return pushToCloud(); }
      return Promise.resolve();
    }

    function applyRemote(remote) {
      applyData(remote);
      lastSyncedJson = JSON.stringify(data);
    }

    function startSync(u) {
      docRef = db.collection('users').doc(u.uid);
      firstSnapshot = true;
      cloudInitialized = false;
      hasConflict = false;
      baseSnapshot = null;
      syncState.value = 'syncing';

      unsubscribe = docRef.onSnapshot(snap => {
        if (snap.metadata.hasPendingWrites) return;        // écho de nos propres écritures
        if (firstSnapshot && snap.metadata.fromCache) return; // on attend la vraie réponse du serveur
        const remote = snap.exists ? snap.data() : null;

        if (firstSnapshot) {
          firstSnapshot = false;
          if (!remote) {
            // Jamais de création du document cloud sans accord explicite.
            if (!confirm('Aucune sauvegarde Firebase trouvée pour ce compte. Envoyer les données locales dans le cloud ?\n\nOK = créer la sauvegarde cloud\nAnnuler = rester en lecture seule (aucune écriture Firebase).')) {
              syncState.value = 'error';
              notify('Envoi cloud annulé : déconnecte-toi pour continuer en local');
              return;
            }
            lastSyncedJson = JSON.stringify(data);
            baseSnapshot = {};
            cloudInitialized = true;
            pushToCloud();
            return;
          }
          // Toujours charger le document distant existant : aucun écrasement du cloud par
          // des données de test importées ou conservées localement, sans action explicite.
          applyRemote(remote);
          baseSnapshot = JSON.parse(JSON.stringify(remote));
          cloudInitialized = true;
          // Sauvegarde une seule fois le catalogue ajouté au cloud, sans toucher aux autres valeurs.
          const remoteIds = new Set((Array.isArray(remote.sportExercises) ? remote.sportExercises : []).filter(x=>x && x.id).map(x=>x.id));
          const catalogueMigration = (window.TODO_SPORT_V67 || []).some(ex => ex && ex.id && !remoteIds.has(ex.id));
          if(catalogueMigration) {
            pushToCloud();
            notify('Catalogue sportif enrichi et synchronisé.');
          } else {
            syncState.value = 'synced';
            notify('Données Firebase chargées. Pense à exporter un JSON avant les tests.');
          }
          return;
        }

        // Mises à jour venant d'un autre appareil
        if (cloudInitialized && remote && remote._by !== clientId && !hasConflict) {
          // Si une saisie locale attend, ne pas remplacer cette saisie par le cloud.
          if (saveTimer || writingCloud || JSON.stringify(data) !== lastSyncedJson) {
            if (!writingCloud && !saveTimer) {
              saveTimer = setTimeout(() => { saveTimer = null; pushToCloud(); }, 1000);
            }
          } else {
            applyRemote(remote);
            baseSnapshot = JSON.parse(JSON.stringify(remote));
            syncState.value = 'synced';
          }
        }
      }, err => { console.error('Firestore :', err); syncState.value = 'error'; });
    }

    if (firebaseReady) {
      firebase.initializeApp(cfg);
      auth = firebase.auth();
      db = firebase.firestore();

      auth.onAuthStateChanged(u => {
        if (unsubscribe) { unsubscribe(); unsubscribe = null; }
        cloudInitialized = false;
        hasConflict = false;
        baseSnapshot = null;
        if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
        docRef = null;
        user.value = u ? { name: u.displayName, email: u.email } : null;
        if (u) startSync(u); else syncState.value = 'signedout';
      });

      // Envoi vers le cloud dès que les données changent (avec un petit délai)
      watch(data, () => {
        if (!docRef || !cloudInitialized || hasConflict) return;
        const json = JSON.stringify(data);
        if (json === lastSyncedJson) return;
        lastSyncedJson = json;
        syncState.value = 'syncing';
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { saveTimer = null; pushToCloud(); }, 800);
      }, { deep: true });

      // Si l'onglet passe en arrière-plan / se ferme, on envoie tout de suite
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushNow();
      });
    }

    async function signIn() {
      if (!firebaseReady) return;
      const provider = new firebase.auth.GoogleAuthProvider();
      try {
        await auth.signInWithPopup(provider);
      } catch (e) {
        if (e.code === 'auth/popup-blocked') return auth.signInWithRedirect(provider);
        if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
        if (e.code === 'auth/unauthorized-domain') {
          alert("Ce domaine n'est pas autorisé : ajoute-le dans Firebase → Authentication → Settings → Authorized domains.");
          return;
        }
        alert('Connexion impossible : ' + (e.message || e.code));
      }
    }

    async function signOut() {
      if (!auth) return;
      await flushNow();
      await auth.signOut();
      notify('Déconnecté (tes données restent sur cet appareil)');
    }

    // Planning repas : 7 jours, lundi à dimanche. Les déplacements échangent les deux cases.
    const menuSimple=ref(true);
    function updateSimpleMeal(date,kind,name){
      const previous=mealSlot(date,kind).name||'';
      if(previous===name)return;
      const key=date+'|'+kind;
      if(data.foodReviews[key]?.quick)delete data.foodReviews[key];
      setMeal(date,kind,'dishId','');setMeal(date,kind,'name',name);
    }
    const menuWeekOffset = ref(0);
    const menuDragged = ref(null);
    const menuDays = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
    const menuWeekStart = computed(() => {
      const d=new Date(today.value+'T12:00:00');
      d.setDate(d.getDate()-((d.getDay()+6)%7)+7*menuWeekOffset.value);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    });
    const menuWeekDays = computed(() => menuDays.map((label,i)=>{
      const d=new Date(menuWeekStart.value+'T12:00:00');d.setDate(d.getDate()+i);
      const date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      return {date,label};
    }));
    function mealSlot(date,kind) {
      return data.weeklyMenus[date]?.[kind] || {name:'',state:''};
    }
    function setMeal(date,kind,field,value){
      if(!data.weeklyMenus[date])data.weeklyMenus[date]={};
      if(!data.weeklyMenus[date][kind])data.weeklyMenus[date][kind]={name:'',state:''};
      data.weeklyMenus[date][kind][field]=value;
      if(field==='name') data.weeklyMenus[date][kind].state='';
    }
    function dragMeal(event,date,kind){menuDragged.value={date,kind};event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',date+':'+kind);}
    function dropMeal(event,date,kind){
      event.preventDefault();const from=menuDragged.value;menuDragged.value=null;
      if(!from||(from.date===date&&from.kind===kind))return;
      const a=clone(mealSlot(from.date,from.kind)),b=clone(mealSlot(date,kind));
      if(!data.weeklyMenus[from.date])data.weeklyMenus[from.date]={};
      if(!data.weeklyMenus[date])data.weeklyMenus[date]={};
      data.weeklyMenus[from.date][from.kind]=b;
      data.weeklyMenus[date][kind]=a;
    }
    function setMealState(date,kind,state){openFoodReview(date,kind,state==='missed'?'changed':'taken');}
    // Catalogue repas, ingrédients et courses
    const menuTab=ref('planning');
    const dishQuery=ref(''), ingredientQuery=ref(''), dishIngredientQuery=ref(''), shoppingQuery=ref('');
    const dishDraft=reactive({name:'',ingredientIds:[],category:'Sans catégorie',categories:['Sans catégorie'],difficulty:'',time:''});
    const dishCategoryFilter=ref(''),dishFoodTypeFilter=ref(''),dishDifficultyFilter=ref(''),dishTimeFilter=ref(''),dishSort=ref('name'),suggestDishCategory=ref(''),suggestFoodType=ref(''),suggestPage=ref(1),suggestPageSize=ref(10);
    const dishEditing=ref(''),dishCategoryNew=ref(''),dishDragged=ref(''),dishCategoryDragged=ref(''),ingredientDragged=ref(''),menuRulesEditing=ref(false);
    // Difficulté et temps sont des listes de niveaux configurables dont l'ordre sert aux tris.
    const dishLevelDraft=reactive({difficulty:'',time:''});
    function dishLevels(kind){return kind==='difficulty'?data.dishDifficulties:data.dishTimes;}
    function addDishLevel(kind){const list=dishLevels(kind),name=String(dishLevelDraft[kind]||'').trim();if(name&&!list.some(x=>x.toLocaleLowerCase()===name.toLocaleLowerCase()))list.push(name);dishLevelDraft[kind]='';}
    function renameDishLevel(kind,name){const list=dishLevels(kind),next=prompt('Renommer :',name)?.trim();if(!next||next===name||list.includes(next))return;const index=list.indexOf(name);if(index<0)return;list.splice(index,1,next);data.dishes.forEach(d=>{if(d[kind]===name)d[kind]=next;});if(dishDraft[kind]===name)dishDraft[kind]=next;if(kind==='difficulty'&&dishDifficultyFilter.value===name)dishDifficultyFilter.value=next;if(kind==='time'&&dishTimeFilter.value===name)dishTimeFilter.value=next;}
    function deleteDishLevel(kind,name){if(!confirm('Supprimer « '+name+' » ? Les plats seront conservés, mais sans cette valeur.'))return;const list=dishLevels(kind),index=list.indexOf(name);if(index>=0)list.splice(index,1);data.dishes.forEach(d=>{if(d[kind]===name)d[kind]='';});if(dishDraft[kind]===name)dishDraft[kind]='';if(kind==='difficulty'&&dishDifficultyFilter.value===name)dishDifficultyFilter.value='';if(kind==='time'&&dishTimeFilter.value===name)dishTimeFilter.value='';}
    const dishLevelDragged=reactive({kind:'',name:''});
    function reorderDishLevel(kind,target){if(dishLevelDragged.kind!==kind)return;const list=dishLevels(kind),a=list.indexOf(dishLevelDragged.name),b=list.indexOf(target);if(a>=0&&b>=0&&a!==b){const [item]=list.splice(a,1);list.splice(b,0,item);}dishLevelDragged.kind='';dishLevelDragged.name='';}
    function dishLevelRank(kind,value){const rank=dishLevels(kind).indexOf(value);return rank<0?Number.MAX_SAFE_INTEGER:rank;}
    const dishCategoryOpen=reactive({});
    function dishCats(d){return [...new Set((Array.isArray(d.categories)?d.categories:(d.category?[d.category]:['Sans catégorie'])).filter(Boolean))];}
    function setDishCats(d,cats){d.categories=[...new Set(cats.filter(Boolean))];d.category=d.categories[0]||'Sans catégorie';}
    const dishFoodTypes=computed(()=>[...new Set(data.ingredients.map(i=>i.category||'Sans catégorie'))]);
    function dishMatchesFood(d,type){return !type||(d.ingredientIds||[]).some(id=>data.ingredients.some(i=>i.id===id&&(i.category||'Sans catégorie')===type));}
    function dishCategoryIsOpen(c){return dishCategoryOpen[c]!==false || !!dishQuery.value.trim();}
    function toggleDishCategory(c){dishCategoryOpen[c]=!dishCategoryIsOpen(c);}
    function reorderDishCategory(to){const from=dishCategoryDragged.value;dishCategoryDragged.value='';if(!from||from===to||from==='Sans catégorie'||to==='Sans catégorie')return;const list=data.dishCategories;const i=list.indexOf(from),k=list.indexOf(to);if(i<0||k<0)return;list.splice(i,1);list.splice(k,0,from);}
    const dishCategoryList=computed(()=>[...new Set(['Sans catégorie',...(data.dishCategories||[]),...data.dishes.flatMap(d=>dishCats(d))])]);
    function addDishCategory(){const n=dishCategoryNew.value.trim();if(n&&!dishCategoryList.value.some(c=>c.toLowerCase()===n.toLowerCase()))data.dishCategories.push(n);dishCategoryNew.value='';}
    function renameDishCategory(c){if(c==='Sans catégorie')return;const n=prompt('Nouveau nom de la catégorie',c)?.trim();if(!n||n===c||dishCategoryList.value.includes(n))return;data.dishCategories.splice(data.dishCategories.indexOf(c),1,n);data.dishes.forEach(d=>{if(dishCats(d).includes(c))setDishCats(d,dishCats(d).map(x=>x===c?n:x));});}
    function deleteDishCategory(c){if(c==='Sans catégorie'||!confirm('Supprimer la catégorie et déplacer ses plats dans Sans catégorie ?'))return;data.dishCategories=data.dishCategories.filter(x=>x!==c);data.dishes.forEach(d=>{if(dishCats(d).includes(c))setDishCats(d,dishCats(d).filter(x=>x!==c));});}
    function dropDishCategory(c){const d=data.dishes.find(x=>x.id===dishDragged.value);if(d)setDishCats(d,[...dishCats(d).filter(x=>x!=='Sans catégorie'),c]);dishDragged.value='';}
    function dropIngredientCategory(c){const i=data.ingredients.find(x=>x.id===ingredientDragged.value);if(i){i.category=c;data.shoppingItems.filter(x=>x.ingredientId===i.id).forEach(x=>x.category=c);}ingredientDragged.value='';}
    const ingredientCategoryOpen=reactive({});
    const ingredientCategoryDragged=ref('');
    function ingredientIsOpen(c){return ingredientCategoryOpen[c]!==false || !!ingredientQuery.value.trim();}
    function toggleIngredientCategory(c){ingredientCategoryOpen[c]=!ingredientIsOpen(c);}
    function reorderIngredientCategory(to){const from=ingredientCategoryDragged.value;ingredientCategoryDragged.value='';if(!from||from===to||from==='Sans catégorie'||to==='Sans catégorie')return;const list=data.ingredientCategories;const i=list.indexOf(from),j=list.indexOf(to);if(i<0||j<0)return;list.splice(i,1);list.splice(j,0,from);}
    function deleteIngredientCategory(c){if(c==='Sans catégorie')return;if(!confirm('Supprimer cette catégorie ? Ses ingrédients seront conservés dans Sans catégorie.'))return;data.ingredients.filter(i=>(i.category||'Sans catégorie')===c).forEach(i=>i.category='Sans catégorie');data.shoppingItems.filter(i=>i.category===c).forEach(i=>i.category='Sans catégorie');data.ingredientCategories=data.ingredientCategories.filter(x=>x!==c);if(ingredientCategoryDraft.value===c)ingredientCategoryDraft.value='Sans catégorie';delete ingredientCategoryOpen[c];}
    function renameIngredientCategory(c){if(c==='Sans catégorie')return;const n=prompt('Renommer la catégorie',c)?.trim();if(!n||n===c||ingredientCategoryList.value.includes(n))return;const idx=data.ingredientCategories.indexOf(c);if(idx>=0)data.ingredientCategories.splice(idx,1,n);data.ingredients.filter(i=>i.category===c).forEach(i=>i.category=n);data.shoppingItems.filter(i=>i.category===c).forEach(i=>i.category=n);if(ingredientCategoryDraft.value===c)ingredientCategoryDraft.value=n;}
    const dishEditSearch=ref('');
    function toggleDishIngredient(d,id){if(!Array.isArray(d.ingredientIds))d.ingredientIds=[];const k=d.ingredientIds.indexOf(id);if(k>=0)d.ingredientIds.splice(k,1);else d.ingredientIds.push(id);}
    function saveDishEdit(d){d.name=String(d.name||'').trim();if(!d.name){notify('Nom de plat obligatoire');return;}if(!d.time||!d.difficulty){notify('Renseigne le temps et la difficulté');return;}d.ingredientIds=[...new Set(d.ingredientIds||[])];dishEditing.value='';}
    const ingredientDraft=ref(''), ingredientCategoryDraft=ref('Sans catégorie'), newIngredientCategory=ref('');
    const ingredientLocationDraft=ref(''), newIngredientLocation=ref('');
    const ingredientEditId=ref(''),ingredientEditName=ref(''),shoppingEditId=ref('');
    function startIngredientEdit(i){ingredientEditId.value=i.id;ingredientEditName.value=i.name;}
    function saveIngredientEdit(i){const name=ingredientEditName.value.trim();if(!name){notify('Nom obligatoire');return;}if(data.ingredients.some(x=>x.id!==i.id&&x.name.toLocaleLowerCase()===name.toLocaleLowerCase())){notify('Nom déjà utilisé');return;}i.name=name;data.shoppingItems.filter(x=>x.ingredientId===i.id).forEach(x=>x.name=name);ingredientEditId.value='';}
    function money(value){return (Number(value)||0).toFixed(2);}
    const ingredientLocationList=computed(()=>[...new Set([...(data.ingredientLocations||[]),...data.ingredients.map(i=>i.location).filter(Boolean)])]);
    function addIngredientLocation(){const name=newIngredientLocation.value.trim();if(!name)return;if(!data.ingredientLocations.some(x=>x.toLocaleLowerCase()===name.toLocaleLowerCase()))data.ingredientLocations.push(name);ingredientLocationDraft.value=name;newIngredientLocation.value='';}
    const shoppingEstimatedDraft=ref(null), shoppingPriceItem=ref(null), shoppingPriceInput=ref(null);
    const shoppingDraft=ref(''), shoppingQuantityDraft=ref(''), shoppingIngredientId=ref(''), shoppingAddMode=ref('free'), shoppingIngredientSearch=ref('');
    const shoppingCategoryDraft=ref('Sans catégorie'),shoppingStoreDraft=ref(''),shoppingStoreFilter=ref('');
    const shoppingStores=computed(()=>[...new Set(data.shoppingItems.map(i=>String(i.store||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr')));
    const shoppingIngredientChoices=computed(()=>data.ingredients.filter(i=>String(i.name||'').toLocaleLowerCase().includes(shoppingIngredientSearch.value.trim().toLocaleLowerCase())).sort((a,b)=>a.name.localeCompare(b.name,'fr')));
    watch(shoppingAddMode,()=>{shoppingIngredientId.value='';shoppingDraft.value='';});
    const pendingMeal=ref(null), shoppingCategoryDragged=ref('');
    const normalizeIngredientCategory = i => i?.category || 'Sans catégorie';
    const ingredientCategoryList=computed(()=>[...new Set(['Sans catégorie',...(Array.isArray(data.ingredientCategories)?data.ingredientCategories:[]).filter(c=>typeof c==='string'&&c.trim()),...(Array.isArray(data.ingredients)?data.ingredients:[]).filter(Boolean).map(normalizeIngredientCategory)])]);
    const groupedDishIngredients=computed(()=>ingredientCategoryList.value.map(name=>({name,items:dishIngredientChoices.value.filter(i=>normalizeIngredientCategory(i)===name)})).filter(g=>g.items.length));
    const groupedIngredients=computed(()=>ingredientCategoryList.value.map(name=>({name,items:filteredIngredients.value.filter(i=>normalizeIngredientCategory(i)===name)})).filter(g=>g.items.length));
    const shoppingView=ref('todo'),shoppingGroupBy=ref('category');
    const shoppingCatOf=x=>{const i=data.ingredients.find(i=>i.id===x.ingredientId);return i?normalizeIngredientCategory(i):(x.category||'Sans catégorie')};
    const groupedShopping=computed(()=>{
      if(shoppingGroupBy.value==='store'){const names=[...new Set(shoppingVisible.value.map(x=>x.store||'Sans magasin'))].sort((a,b)=>a==='Sans magasin'?1:b==='Sans magasin'?-1:a.localeCompare(b,'fr'));return names.map(name=>({name,items:shoppingVisible.value.filter(x=>(x.store||'Sans magasin')===name)}));}
      if(shoppingGroupBy.value==='price'){const items=[...shoppingVisible.value].sort((a,b)=>Number(b.estimatedPrice||0)-Number(a.estimatedPrice||0));const total=items.reduce((s,x)=>s+Number(x.estimatedPrice||0),0);return items.length?[{name:'Du plus cher au moins cher · '+total.toFixed(2)+' € prévus',items,flat:true}]:[];}
      return ingredientCategoryList.value.map(name=>({name,items:shoppingVisible.value.filter(x=>shoppingCatOf(x)===name)})).filter(g=>g.items.length);
    });
    const shoppingVisible=computed(()=>data.shoppingItems.filter(x=>(shoppingView.value==='all'||(shoppingView.value==='cart'?!!x.checked:!x.checked)) && String(x.name||'').toLocaleLowerCase().includes(shoppingQuery.value.toLocaleLowerCase()) && (!shoppingStoreFilter.value || (shoppingStoreFilter.value==='__none'?!x.store:x.store===shoppingStoreFilter.value))));
    const filteredDishes=computed(()=>data.dishes.filter(x=>String(x.name||'').toLocaleLowerCase().includes(dishQuery.value.toLocaleLowerCase())&&(!dishCategoryFilter.value||dishCats(x).includes(dishCategoryFilter.value))&&dishMatchesFood(x,dishFoodTypeFilter.value)&&(!dishDifficultyFilter.value||x.difficulty===dishDifficultyFilter.value)&&(!dishTimeFilter.value||x.time===dishTimeFilter.value)).sort((a,b)=>{const order=dishSort.value;if(order==='difficulty-asc'||order==='difficulty-desc'||order==='time-asc'||order==='time-desc'){const kind=order.startsWith('difficulty')?'difficulty':'time',sign=order.endsWith('desc')?-1:1;const av=dishLevelRank(kind,a[kind]),bv=dishLevelRank(kind,b[kind]);if(av!==bv)return sign*(av-bv);}return Number(!!b.favorite)-Number(!!a.favorite)||String(a.name||'').localeCompare(String(b.name||''),'fr');}));
    const dishIngredientChoices=computed(()=>(Array.isArray(data.ingredients)?data.ingredients:[]).filter(x=>x&&String(x.name||'').toLocaleLowerCase().includes(dishIngredientQuery.value.toLocaleLowerCase())));
    const ingredientOwnedFilter=ref('all');
    const shiftISODate=(date,days)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
    const pantryExpiring=computed(()=>data.ingredients.filter(i=>i.owned&&i.expiry&&i.expiry>=today.value&&i.expiry<=shiftISODate(today.value,7)).sort((a,b)=>a.expiry.localeCompare(b.expiry)));
    const pantryOverdue=computed(()=>data.ingredients.filter(i=>i.owned&&i.expiry&&i.expiry<today.value).sort((a,b)=>a.expiry.localeCompare(b.expiry)));
    const filteredIngredients=computed(()=>(Array.isArray(data.ingredients)?data.ingredients:[]).filter(x=>x&&(ingredientOwnedFilter.value==='all'||!!x.owned===(ingredientOwnedFilter.value==='owned'))&&String(x.name||'').toLocaleLowerCase().includes(ingredientQuery.value.toLocaleLowerCase())).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'fr')));
    function addIngredientCategory(){const name=newIngredientCategory.value.trim();if(!name)return;if(!data.ingredientCategories.some(x=>x.toLocaleLowerCase()===name.toLocaleLowerCase()))data.ingredientCategories.push(name);ingredientCategoryDraft.value=name;newIngredientCategory.value='';}
    function addIngredient(){const name=ingredientDraft.value.trim();if(!name)return; if(data.ingredients.some(i=>i.name.toLocaleLowerCase()===name.toLocaleLowerCase())){notify('Ingrédient déjà présent');return;}data.ingredients.push({id:uid(),name,category:ingredientCategoryDraft.value||'Sans catégorie',owned:false,location:ingredientLocationDraft.value,expiry:'',stockNote:''});ingredientDraft.value='';}
    function setIngredientOwned(i,owned){i.owned=owned;if(owned)data.shoppingItems=data.shoppingItems.filter(x=>x.ingredientId!==i.id);}
    function moveShoppingCategory(target){const from=shoppingCategoryDragged.value;shoppingCategoryDragged.value='';if(!from||from===target)return;const order=data.ingredientCategories;const src=order.indexOf(from),dest=order.indexOf(target);if(src<0||dest<0)return;order.splice(src,1);order.splice(dest,0,from);}
    function favoriteDish(d){d.favorite=!d.favorite;}
    function addReplacedMealToCatalogue(x){
      if(!x?.completed||x.status!=='changed'||!String(x.actual||'').trim())return;
      const title=String(x.actual).trim();
      if(data.dishes.some(d=>String(d.name).toLowerCase()===title.toLowerCase())){notify('Ce plat existe déjà : complète ses ingrédients dans le catalogue');return;}
      data.dishes.push({id:uid(),name:title,category:x.category||'Sans catégorie',categories:[x.category||'Sans catégorie'],ingredientIds:[],difficulty:'',time:'',favorite:false});
      menuTab.value='dishes';dishQuery.value=title;dishEditing.value=data.dishes[data.dishes.length-1].id;setTab('menu');notify('Complète ingrédients, difficulté et temps avant de valider le plat');
    }
    function addDish(){const name=dishDraft.name.trim();if(!name)return;if(!dishDraft.difficulty||!dishDraft.time){notify('Difficulté et temps obligatoires');return;}data.dishes.push({id:uid(),name,category:dishDraft.categories[0]||'Sans catégorie',categories:[...dishDraft.categories],ingredientIds:[...new Set(dishDraft.ingredientIds)],difficulty:dishDraft.difficulty,time:dishDraft.time});dishDraft.difficulty='';dishDraft.time='';dishDraft.name='';dishDraft.ingredientIds=[];dishDraft.categories=['Sans catégorie'];}
    function dishName(id){return data.dishes.find(d=>d.id===id)?.name||'';}
    function dishIngredients(dish){return (dish?.ingredientIds||[]).map(id=>data.ingredients.find(i=>i.id===id)).filter(Boolean);}
    function assignDish(date,kind,dishId){
      if(!dishId){setMeal(date,kind,'dishId','');setMeal(date,kind,'name','');return;}
      const dish=data.dishes.find(d=>d.id===dishId);if(!dish)return;
      const missing=dishIngredients(dish).filter(i=>!i.owned);
      if(missing.length){pendingMeal.value={date,kind,dishId,missingIds:missing.map(i=>i.id)};return;}
      commitDish(date,kind,dish);
    }
    function commitDish(date,kind,dish){setMeal(date,kind,'name',dish.name);setMeal(date,kind,'dishId',dish.id);}
    function confirmDishMissing(){
      const p=pendingMeal.value;if(!p)return;
      const dish=data.dishes.find(d=>d.id===p.dishId);if(!dish){pendingMeal.value=null;return;}
      const key=p.date+':'+p.kind;
      dishIngredients(dish).filter(i=>!i.owned).forEach(i=>{
        let item=data.shoppingItems.find(s=>s.ingredientId===i.id&&!s.checked&&!s.store);
        if(item){item.sourceKeys=[...new Set([...(item.sourceKeys||[]),key])];}
        else data.shoppingItems.push({id:uid(),name:i.name,ingredientId:i.id,manual:false,checked:false,quantity:'',store:'',category:normalizeIngredientCategory(i),sourceKeys:[key],estimatedPrice:0,finalPrice:null});
      });
      commitDish(p.date,p.kind,dish);pendingMeal.value=null;
    }
    function addShoppingItem(){
      const selected=shoppingAddMode.value==='ingredient'?data.ingredients.find(i=>i.id===shoppingIngredientId.value):null;
      const name=shoppingAddMode.value==='ingredient'?selected?.name:shoppingDraft.value.trim();
      if(!name){notify(shoppingAddMode.value==='ingredient'?'Sélectionne un ingrédient':'Saisis le nom de l’article');return;}
      const store=shoppingStoreDraft.value.trim();
      // Plusieurs lignes du même ingrédient sont permises pour des magasins différents.
      const existing=selected?data.shoppingItems.find(x=>x.ingredientId===selected.id && String(x.store||'').toLocaleLowerCase()===store.toLocaleLowerCase() && !x.checked):null;
      if(existing){if(shoppingQuantityDraft.value.trim())existing.quantity=shoppingQuantityDraft.value.trim();notify('Ingrédient déjà présent pour ce magasin : quantité mise à jour');}
      else data.shoppingItems.push({id:uid(),name,ingredientId:selected?.id||'',category:selected?normalizeIngredientCategory(selected):shoppingCategoryDraft.value,store,manual:true,checked:false,quantity:shoppingQuantityDraft.value.trim(),sourceKeys:[],estimatedPrice:Math.max(0,Number(shoppingEstimatedDraft.value)||0),finalPrice:null});
      shoppingDraft.value='';shoppingEstimatedDraft.value=null;shoppingQuantityDraft.value='';shoppingIngredientId.value='';
    }
    function addIngredientToShopping(i){const existing=data.shoppingItems.find(s=>s.ingredientId===i.id&&!s.store&&!s.checked);if(!existing)data.shoppingItems.push({id:uid(),name:i.name,ingredientId:i.id,category:normalizeIngredientCategory(i),store:'',manual:true,checked:false,quantity:'',sourceKeys:[],estimatedPrice:0,finalPrice:null});else notify('Déjà présent sans magasin : ajoute-le depuis les courses pour choisir un magasin');}
    function commitShoppingCheck(item){item.checked=true;if(item.ingredientId){const i=data.ingredients.find(x=>x.id===item.ingredientId);if(i)i.owned=true;}}
    function checkShoppingItem(item){if(item.checked){item.checked=false;return;}if(item.finalPrice===null||item.finalPrice===undefined||item.finalPrice===''){shoppingPriceItem.value=item;shoppingPriceInput.value=item.estimatedPrice>0?item.estimatedPrice:null;return;}commitShoppingCheck(item);}
    function confirmShoppingPrice(){const item=shoppingPriceItem.value;if(!item)return;const n=Number(shoppingPriceInput.value);if(shoppingPriceInput.value===null||shoppingPriceInput.value===''||!Number.isFinite(n)||n<0){notify('Indique le prix définitif (0 € est possible)');return;}item.finalPrice=n;commitShoppingCheck(item);shoppingPriceItem.value=null;shoppingPriceInput.value=null;}
    function finishShopping(){const checked=data.shoppingItems.filter(i=>i.checked);if(!checked.length){notify('Aucun article validé');return;}const missing=checked.filter(i=>i.finalPrice===null||i.finalPrice===undefined||i.finalPrice==='');if(missing.length){notify('Renseigne les prix définitifs manquants');return;}if(!confirm('Terminer les courses ? Les articles achetés seront archivés et les articles non cochés resteront dans la liste.'))return;data.shoppingSessions.unshift({id:uid(),date:new Date().toISOString(),items:clone(checked),total:checked.reduce((s,i)=>s+Number(i.finalPrice||0),0)});data.shoppingItems=data.shoppingItems.filter(i=>!i.checked);notify('Courses terminées : achats archivés, articles restants conservés.');}
    function removeShoppingItem(item){data.trash.unshift({id:uid(),type:'shopping',deletedAt:new Date().toISOString(),payload:clone(item)});data.shoppingItems=data.shoppingItems.filter(x=>x.id!==item.id);}
    function removeDish(dish){if(!confirm('Supprimer le plat « '+dish.name+' » ? Les menus déjà planifiés conservent leur libellé.'))return;data.trash.unshift({id:uid(),type:'dish',deletedAt:new Date().toISOString(),payload:clone(dish)});data.dishes=data.dishes.filter(x=>x.id!==dish.id);}
    function removeIngredient(item){if(!confirm('Supprimer cet ingrédient du catalogue ?'))return;data.trash.unshift({id:uid(),type:'ingredient',deletedAt:new Date().toISOString(),payload:clone(item),dishIds:data.dishes.filter(d=>(d.ingredientIds||[]).includes(item.id)).map(d=>d.id)});data.ingredients=data.ingredients.filter(x=>x.id!==item.id);data.dishes.forEach(d=>d.ingredientIds=d.ingredientIds.filter(id=>id!==item.id));}
    function restoreTrash(item){
      const p=clone(item.payload);
      const maps={task:'tasks',project:'projects',ticket:'workTickets',dish:'dishes',ingredient:'ingredients',shopping:'shoppingItems',milestone:'projectMilestones',habit:'habits',activity:'activities',reward:'rewards',inventory:'inventory',textarea:'textareas',budgetEntry:'budgetEntries',budgetSwile:'budgetSwile'};
      const k=maps[item.type];if(!k)return;
      if(item.type==='milestone'&&!data.projects.some(x=>x.id===p.projectId)){notify('Restaure d’abord le projet parent');return;}
      if(item.type==='task'&&p.projectId&&!data.projects.some(x=>x.id===p.projectId)){notify('Restaure d’abord le projet parent');return;}
      if(item.type==='shopping'&&p.ingredientId&&!data.ingredients.some(x=>x.id===p.ingredientId)){notify('Restaure d’abord l’ingrédient');return;}
      const already=data[k].some(x=>x.id===p.id);
      if(!already)data[k].push(p);
      if(item.type==='project'&&item.milestones)(item.milestones||[]).forEach(m=>{if(!data.projectMilestones.some(x=>x.id===m.id))data.projectMilestones.push(m);});
      if(item.type==='ingredient'&&item.dishIds)(item.dishIds||[]).forEach(id=>{const dish=data.dishes.find(d=>d.id===id);if(dish){dish.ingredientIds=dish.ingredientIds||[];if(!dish.ingredientIds.includes(p.id))dish.ingredientIds.push(p.id);}});
      if(!already&&item.type==='task'&&p.status==='done')data.archived=(Number(data.archived)||0)-taskValue(p);
      if(!already&&item.type==='ticket')data.archived=(Number(data.archived)||0)-(p.items||[]).filter(x=>x.done).reduce((s,x)=>s+ticketItemValue(p,x),0);
      if(!already&&item.type==='inventory'&&item.refunded)data.spent=(Number(data.spent)||0)+(Number(p.cost)||0);
      data.trash=data.trash.filter(x=>x.id!==item.id);
    }
    function emptyTrash(){if(confirm('Vider définitivement la corbeille ?'))data.trash=[];}
    const todayMeals=computed(()=>({lunch:mealSlot(today.value,'lunch'),dinner:mealSlot(today.value,'dinner')}));
    const mealStats=computed(()=>{const v=Object.values(data.weeklyMenus).flatMap(day=>Object.values(day));const done=v.filter(x=>x.state==='done').length,missed=v.filter(x=>x.state==='missed').length;return {done,missed,rate:done+missed?Math.round(done/(done+missed)*100):0};});
    const habitStats=computed(()=>{
      const end=today.value, since=new Date(end+'T12:00:00Z');since.setUTCDate(since.getUTCDate()-27);
      const start=since.toISOString().slice(0,10), good=[],bad=[];
      for(const h of data.habits){const begin=[start,h.startDate||h.createdAt||start].sort().pop();const finish=[end,h.endDate||end].sort()[0];if(begin>finish)continue;
        const dates=[];for(let d=begin;d<=finish;){dates.push(d);const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+1);d=x.toISOString().slice(0,10);}
        if(h.malus){const incidents=(h.penalties||[]).filter(p=>p.date>=begin&&p.date<=finish).length;bad.push({title:h.title,expected:dates.length,achieved:Math.max(0,dates.length-new Set((h.penalties||[]).filter(p=>p.date>=begin&&p.date<=finish).map(p=>p.date)).size),incidents});continue;}
        const completed=new Set((h.history||[]).filter(d=>d>=begin&&d<=finish));const postponed=new Set(h.postponed||[]);let expected=0,achieved=0;
        if(h.frequency==='weekly'){const weeks=new Map();for(const d of dates){const k=monday(d);weeks.set(k,(weeks.get(k)||0)+1);}for(const [week,count] of weeks){const target=Math.min(Number(h.weeklyTarget)||3,count);expected+=target;achieved+=Math.min(target,[...completed].filter(d=>monday(d)===week).length);}}
        else for(const d of dates){const date=new Date(d+'T12:00:00Z'),dow=date.getUTCDay();const scheduled=h.frequency==='weekdays'?(h.weekdays||[]).includes(dow):h.frequency==='interval'?dayDiff(h.startDate||h.createdAt||begin,d)%Math.max(1,Number(h.every)||2)===0:true;if((scheduled&&!postponed.has(d))||completed.has(d)){expected++;if(completed.has(d))achieved++;}}
        good.push({title:h.title,expected,achieved,incidents:0});
      }
      const summarize=items=>{const expected=items.reduce((s,x)=>s+x.expected,0),achieved=items.reduce((s,x)=>s+x.achieved,0);return {items,expected,achieved,rate:expected?Math.round(100*achieved/expected):null};};
      return {good:summarize(good),bad:summarize(bad),period:'28 derniers jours (jusqu’à aujourd’hui)'};
    });
    // Priorisation par échéance avant toute pondération : retard > aujourd'hui > futur > sans date.
    // Les tâches à échéance égale sont classées par urgence puis difficulté.
    const suggestedTasks=computed(()=>data.tasks.filter(t=>t.status!=='done'&&t.scope!=='work'&&!blockingTask(t)).map(t=>{
      const urgencyRank=levelRank(data.urgencies,t.urgency);
      const difficultyRank=levelRank(data.difficulties,t.difficulty);
      const due=taskDue(t);const hasDue=typeof due==='string' && /^\d{4}-\d{2}-\d{2}$/.test(due);
      const delta=hasDue?Math.round((new Date(due+'T12:00:00')-new Date(today.value+'T12:00:00'))/86400000):Infinity;
      const category=delta<0?0:delta===0?1:Number.isFinite(delta)?2:3;
      return {task:t,category,delta,urgencyRank,difficultyRank};
    }).sort((a,b)=>a.category-b.category || (Number.isFinite(a.delta)&&Number.isFinite(b.delta)?a.delta-b.delta:0) || b.urgencyRank-a.urgencyRank || b.difficultyRank-a.difficultyRank || String(a.task.title).localeCompare(String(b.task.title),'fr')).slice(0,5));
    function refreshPriorities(){today.value=todayStr();notify('Priorités recalculées');}
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(!document.hidden)today.value=todayStr();});
    const milestoneDraft=reactive({});
    const milestoneTaskDraft=reactive({});
    function milestoneTaskLabel(task){
      const milestone=task.milestoneId && data.projectMilestones.find(m=>m.id===task.milestoneId && m.projectId===task.projectId);
      return milestone ? `${milestone.title} - ${task.title}` : task.title;
    }
    const milestoneDrag=reactive({taskId:'',projectId:'',overId:''});
    function startMilestoneTaskDrag(event,task){
      milestoneDrag.taskId=task.id;milestoneDrag.projectId=task.projectId;milestoneDrag.overId='';
      if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain','todo-task:'+task.id);}
      event.stopPropagation();
    }
    function endMilestoneTaskDrag(){milestoneDrag.taskId='';milestoneDrag.projectId='';milestoneDrag.overId='';}
    function dropTaskIntoMilestone(event,project,milestoneId,targetTaskId=''){
      event.preventDefault();event.stopPropagation();
      const task=data.tasks.find(t=>t.id===milestoneDrag.taskId);
      if(!task || task.projectId!==project.id){endMilestoneTaskDrag();return;}
      if(targetTaskId===task.id){endMilestoneTaskDrag();return;}
      task.milestoneId=milestoneId||'';
      if(targetTaskId){
        const from=data.tasks.indexOf(task);
        data.tasks.splice(from,1);
        const target=data.tasks.findIndex(t=>t.id===targetTaskId);
        if(target>=0)data.tasks.splice(target,0,task);else data.tasks.push(task);
      }
      endMilestoneTaskDrag();
    }
    function milestoneTasks(m){return data.tasks.filter(t=>t.projectId===m.projectId&&t.milestoneId===m.id);}
    function linkMilestoneTask(m,id){const t=data.tasks.find(t=>t.id===id && t.projectId===m.projectId);if(t)t.milestoneId=m.id;}
    function addMilestoneTask(m){const title=String(milestoneTaskDraft[m.id]||'').trim();if(!title)return;data.tasks.push(newTask({title,projectId:m.projectId,milestoneId:m.id,scope:'personal'}));milestoneTaskDraft[m.id]='';}
    function renameMilestone(m){const title=prompt('Nouveau nom du jalon',m.title);if(title===null)return;const clean=title.trim();if(clean)m.title=clean;else notify('Nom du jalon obligatoire');}
    function addMilestone(project){const title=(milestoneDraft[project.id]||'').trim();if(!title)return;data.projectMilestones.push({id:uid(),projectId:project.id,title,done:false,points:0});milestoneDraft[project.id]='';}
    function setMilestonePoints(m, raw){
      const value=Number(raw);
      if(!Number.isFinite(value)||value<0){notify('Les points du jalon doivent être positifs ou nuls');return;}
      m.points=Math.round(value);
    }
    function milestoneDone(m){const list=milestoneTasks(m);return list.length?list.every(t=>t.status==='done'):!!m.done;}
    function toggleMilestone(m){const list=milestoneTasks(m);if(list.length&&!milestoneDone(m)){notify('Termine les sous-tâches du jalon avant de le valider');return;}m.done=!milestoneDone(m);m.doneAt=m.done?today.value:'';}
    function removeMilestone(m){data.trash.unshift({id:uid(),type:'milestone',deletedAt:new Date().toISOString(),payload:clone(m)});data.tasks.forEach(t=>{if(t.milestoneId===m.id)t.milestoneId='';});data.projectMilestones=data.projectMilestones.filter(x=>x.id!==m.id);}
    function milestones(project){return data.projectMilestones.filter(m=>m.projectId===project.id);}
    /* V80 : comparatifs et audit en lecture seule. */
    const v80Period = ref('week');
    const v80Stats = computed(()=>window.TQMaintenanceV80.stats(data,v80Period.value,today.value,taskValue));
    const v80Audit = ref(null);
    function v80RunAudit(){
      v80Audit.value=window.TQMaintenanceV80.audit(data);
    }
    function v80DownloadReport(){
      if(!v80Audit.value)return;
      const payload={version:'v80',auditedAt:new Date().toISOString(),report:v80Audit.value};
      const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;
      link.download='todo-quest-diagnostic-'+today.value+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    /* V86 : analytique en lecture seule, sans inventer d'historique manquant. */
    const v86Period=ref('30'),v86Scope=ref('all');
    const v86Round=n=>Math.round((Number(n)||0)*100)/100;
    const v86Analytics=computed(()=>{
      const end=today.value;
      const period=v86Period.value;
      const start=period==='all'?'0000-01-01':dateAdd(end,1-Math.max(1,Number(period)||30));
      const inRange=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}/.test(d)&&d.slice(0,10)>=start&&d.slice(0,10)<=end;
      const scoped=data.tasks.filter(t=>t.status==='done'&&inRange(t.doneAt)&&(v86Scope.value==='all'||t.scope===v86Scope.value));
      const categoryMap=new Map(),projectMap=new Map(),actionMap=new Map(),ticketTypeMap=new Map(),dayMap=new Map();
      const projects=new Map(data.projects.map(p=>[p.id,p.name]));
      const types=new Map(data.workTicketTypes.map(t=>[t.id,t.name]));
      const daily=date=>{if(!dayMap.has(date))dayMap.set(date,{date,tasks:0,taskPoints:0,actions:0,actionPoints:0,tickets:0,habits:0,points:0});return dayMap.get(date)};
      const group=(map,name,points=0)=>{const key=name||'Sans catégorie';const old=map.get(key)||{name:key,count:0,points:0};old.count++;old.points=v86Round(old.points+points);map.set(key,old)};
      let taskPoints=0,actionPoints=0,actions=0,habits=0;
      for(const t of scoped){
        const pts=v86Round(taskValue(t));taskPoints=v86Round(taskPoints+pts);
        const cat=String(t.category||'').trim()||'Sans catégorie';
        const proj=projects.get(t.projectId)||'Sans projet';
        group(categoryMap,cat,pts);group(projectMap,proj,pts);
        const day=daily(t.doneAt.slice(0,10));day.tasks++;day.taskPoints=v86Round(day.taskPoints+pts);
      }
      const tickets=data.workTickets.filter(t=>t.done&&inRange(t.doneAt));
      for(const t of tickets){group(ticketTypeMap,types.get(t.typeId)||'Sans type');daily(t.doneAt.slice(0,10)).tickets++}
      for(const t of data.workTickets)for(const item of t.items||[]){
        if(!item.done||!inRange(item.doneAt))continue;
        actions++;
        const pts=v86Round(ticketItemValue(t,item));actionPoints=v86Round(actionPoints+pts);
        const name=String(item.name||'Action sans nom').trim()||'Action sans nom', key=name.toLocaleLowerCase('fr');
        const old=actionMap.get(key)||{key,name,count:0,points:0};old.count++;old.points=v86Round(old.points+pts);actionMap.set(key,old);
        const day=daily(item.doneAt.slice(0,10));day.actions++;day.actionPoints=v86Round(day.actionPoints+pts);
      }
      for(const h of data.habits)for(const date of new Set((h.history||[]).filter(inRange))){habits++;daily(date.slice(0,10)).habits++}
      const days=[...dayMap.values()].sort((a,b)=>a.date.localeCompare(b.date));
      for(const day of days)day.points=v86Round(day.taskPoints+day.actionPoints);
      // Graphique des 14 derniers jours calendaires ; jours sans activité explicitement présents.
      const chartEnd=end;
      const graph=Array.from({length:14},(_,i)=>{
        const date=dateAdd(chartEnd,i-13);return dayMap.get(date)||{date,tasks:0,actions:0,tickets:0,habits:0,points:0};
      }).filter(d=>d.date>=start);
      const events=[];
      for(const t of data.workTickets)for(const e of t.activityHistory||[]){
        if(!e||!inRange(e.at))continue;
        events.push({key:t.id+'-'+String(e.id||e.at||e.label),date:String(e.at||'').replace('T',' ').slice(0,16),ticket:String(t.name||'Ticket'),label:String(e.label||'Action')});
      }
      events.sort((a,b)=>b.date.localeCompare(a.date));
      const top=map=>[...map.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'fr')).slice(0,12);
      return {periodLabel:period==='all'?'Toutes les dates conservées':start+' au '+end,from:start,to:end,tasks:scoped.length,taskPoints,actions,actionPoints,tickets:tickets.length,habits,
        categories:top(categoryMap),projects:top(projectMap),topActions:top(actionMap),ticketTypes:top(ticketTypeMap),
        days,recentDays:graph,graphMax:Math.max(1,...graph.map(d=>d.points)),events:events.slice(0,30)};
    });
    function downloadV86Csv(){
      const a=v86Analytics.value;
      const rows=[['Date','Tâches terminées','Points tâches','Actions tickets terminées','Points actions','Tickets clôturés','Habitudes validées'],
        ...a.days.map(d=>[d.date,d.tasks,d.taskPoints,d.actions,d.actionPoints,d.tickets,d.habits])];
      const safe=x=>{const s=String(x??'');return '"'+(/^[=+\-@]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"'};
      const csv='\ufeff'+rows.map(r=>r.map(safe).join(';')).join('\r\n');
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='todo-quest-analyse-v86-'+today.value+'.csv';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    const v85WeeklyTrends=computed(()=>{
      const start=monday(today.value);
      return Array.from({length:4},(_,index)=>{
        const d=dateAdd(start,-7*index),end=dateAdd(d,6);
        const tasks=data.tasks.filter(t=>t.status==='done'&&t.doneAt>=d&&t.doneAt<=end);
        const tickets=data.workTickets.filter(t=>t.done&&t.doneAt>=d&&t.doneAt<=end);
        const actions=data.workTickets.flatMap(t=>(t.items||[]).filter(i=>i.done&&i.doneAt>=d&&i.doneAt<=end).map(i=>ticketItemValue(t,i)));
        const habits=data.habits.reduce((n,h)=>n+(h.history||[]).filter(x=>x>=d&&x<=end).length,0);
        return {start:d,end,tasks:tasks.length,tickets:tickets.length,habits,points:Math.round((tasks.reduce((n,t)=>n+taskValue(t),0)+actions.reduce((a,b)=>a+b,0))*100)/100};
      });
    });
    const weekSummary=computed(()=>{const start=monday(today.value);const end=new Date(start+'T12:00:00');end.setDate(end.getDate()+6);const toDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;const endS=toDate(end);const tasks=data.tasks.filter(t=>t.doneAt>=start&&t.doneAt<=endS&&t.status==='done');const tickets=data.workTickets.filter(t=>t.doneAt>=start&&t.doneAt<=endS&&t.done);return {tasks:tasks.length,tickets:tickets.length,points:tasks.reduce((s,t)=>s+taskValue(t),0),meals:Array.from({length:7},(_,i)=>{const d=new Date(start+'T12:00:00');d.setDate(d.getDate()+i);const date=toDate(d);return ['lunch','dinner'].map(k=>mealSlot(date,k));}).flat().filter(m=>m.state==='done').length};});

    // V29 : dépendances, planification, calendrier, repas, budget courses, succès et widgets.
    const v29Date = (date, offset=0) => {const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+offset);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
    // V59 TEST : recherche transversale et propositions sans durée imposée.
    const globalQuery=ref('');
    const globalResults=computed(()=>{
      const q=globalQuery.value.trim().toLocaleLowerCase('fr');if(q.length<2)return [];
      return [
        ...data.tasks.map(x=>({id:x.id,type:'Tâche',title:x.title,tab:x.scope==='work'?'work':'all'})),
        ...data.projects.map(x=>({id:x.id,type:'Projet',title:x.name,tab:'projects'})),
        ...data.workTickets.map(x=>({id:x.id,type:'Ticket',title:x.name,tab:'work'})),
        ...data.dishes.map(x=>({id:x.id,type:'Plat',title:x.name,tab:'menu'})),
        ...data.activities.map(x=>({id:x.id,type:'Activité',title:x.name||x.title,tab:'activities'})),
        ...data.appointments.map(x=>({id:x.id,type:'Événement',title:x.title,tab:'calendar'})),
      ].filter(x=>String(x.title||'').toLocaleLowerCase('fr').includes(q)).slice(0,30);
    });
    function openGlobalResult(x){
      globalQuery.value='';
      const task=data.tasks.find(t=>t.id===x.id);
      if(x.type==='Tâche'&&task){openTaskForm(task);return;}
      if(x.type==='Événement'){const a=data.appointments.find(a=>a.id===x.id);if(a){openAppointment(a);return;}}
      if(x.type==='Projet'){const p=data.projects.find(p=>p.id===x.id);if(p){openProjectForm(p);return;}}
      setTab(x.tab);
      if(x.type==='Plat'){menuTab.value='dishes';dishQuery.value=x.title;dishEditing.value=x.id;}
      if(x.type==='Ticket'){waitingPersonFilter.value='';nextTick(()=>document.querySelector('[data-ticket-id="'+x.id+'"]')?.scrollIntoView({block:'center'}));}
      if(x.type==='Activité'){nextTick(()=>document.querySelector('[data-activity-id="'+x.id+'"]')?.scrollIntoView({block:'center'}));}
    }
    const chooserEnergy=ref('low');
    const chooserKind=ref('all');
    const chooserChoice=ref(null);
    const chooserPool=computed(()=>{
      const choices=[];
      const low=chooserEnergy.value==='low';
      for(const t of data.tasks.filter(t=>t.status!=='done' && (!t.startDate||t.startDate<=today.value) && !blockingTask(t))){
        if(chooserKind.value==='pleasure')continue;
        choices.push({id:t.id,title:t.title,source:'Tâche',tab:t.scope==='work'?'work':'all'});
      }
      for(const h of data.habits.filter(h=>!h.malus&&!habitIsFinished(h)&&(habitDue(h)||habitLateDays(h)>0)&&!habitDoneToday(h)))if(chooserKind.value!=='pleasure')choices.push({id:h.id,title:h.title,source:'Habitude',tab:'habits'});
      for(const a of data.activities)if(chooserKind.value!=='useful')choices.push({id:a.id,title:a.name||a.title||'Activité',source:'Activité',tab:'activities'});
      if(chooserKind.value!=='useful')choices.push({id:'sport',title:low?'Mini-flemme sportive':'Séance de sport surprise',source:'Sport',tab:'sport'});
      if(chooserKind.value!=='pleasure')for(const p of data.projects.filter(p=>!p.completed).slice(0,25))choices.push({id:p.id,title:'Avancer sur : '+p.name,source:'Projet',tab:'projects'});
      if(chooserKind.value!=='useful'){
        for(const kind of ['lunch','dinner']){const slot=mealSlot(today.value,kind);const dish=data.dishes.find(d=>d.id===slot.dishId);const name=dish?.name||slot.name;if(name)choices.push({id:'meal-'+kind,title:'Préparer '+(kind==='lunch'?'le déjeuner':'le dîner')+' : '+name,source:'Repas',tab:'menu'});}
      }
      if(chooserKind.value!=='pleasure'&&!data.moodEntries.some(x=>x.date===today.value))choices.push({id:'mood',title:'Compléter le bilan humeur du jour',source:'Bilan',tab:'mood'});
      return choices;
    });
    function openChooserChoice(){const choice=chooserChoice.value;if(!choice)return;if(choice.source==='Tâche'){const t=data.tasks.find(x=>x.id===choice.id);if(t){openTaskForm(t);return;}}if(choice.source==='Habitude'){const h=data.habits.find(x=>x.id===choice.id);if(h){openHabitForm(h);return;}}if(choice.source==='Projet'){setTab('projects');nextTick(()=>document.querySelector('[data-project-id=\"'+choice.id+'\"]')?.scrollIntoView({block:'center'}));return;}if(choice.source==='Repas'){menuTab.value='planning';}setTab(choice.tab);}
    // La difficulté influe sur la sélection des tâches, pas sur leur présence dans le pool.
    const chooserLastSources=ref([]);
    const chooserRecentIds=ref([]);
    function chooseQuickAction(mode){
      chooserTime.value='any';chooserEffort.value='any';chooserKind.value='all';chooserEnergy.value='normal';chooserUnknown.value=true;
      if(mode==='five'){chooserTime.value='lt5';chooserKind.value='useful';chooserUnknown.value=false;}
      if(mode==='low'){chooserEffort.value='light';chooserEnergy.value='low';chooserUnknown.value=false;}
      if(mode==='tasks'){chooserKind.value='useful';}
      chooseAction();
    }

    function chooseAction(){
      const pool=chooserFilteredPool.value;
      if(!pool.length){chooserChoice.value=null;notify('Aucune proposition disponible');return;}
      const sources=[...new Set(pool.map(x=>x.source))];
      // Équilibrer les sources : 40 tâches ne doivent pas étouffer 3 habitudes.
      const recent=new Set(chooserLastSources.value.slice(-Math.max(1,sources.length-1)));
      const candidates=sources.filter(s=>!recent.has(s));
      const choices=candidates.length?candidates:sources;
      const source=choices[Math.floor(Math.random()*choices.length)];
      const same=pool.filter(x=>x.source===source&&!chooserRecentIds.value.includes(x.id));
      const eligible=same.length?same:pool.filter(x=>x.source===source&&x.id!==chooserChoice.value?.id).length?pool.filter(x=>x.source===source&&x.id!==chooserChoice.value?.id):pool.filter(x=>x.source===source);
      // Tirage pondéré : échéances proches et habitudes du jour sont favorisées, jamais imposées.
      const weights=eligible.map(x=>chooserPriority(x));
      const totalWeight=weights.reduce((a,b)=>a+b,0);
      let draw=Math.random()*totalWeight,chosen=eligible[eligible.length-1];
      for(let i=0;i<eligible.length;i++){draw-=weights[i];if(draw<=0){chosen=eligible[i];break;}}
      chooserChoice.value=chosen;
      chooserRecentIds.value=[...chooserRecentIds.value.slice(-9),chosen.id];
      chooserLastSources.value=[...chooserLastSources.value.slice(-5),source];
    }

    // V76 : les informations manquantes sont un diagnostic, pas une contrainte pour clôturer.
    const incompleteFieldOptions=[{key:'duration',label:'Durée'},{key:'effort',label:'Effort'},{key:'category',label:'Catégorie'},{key:'project',label:'Projet'}];
    const incompleteRequiredFields=ref(['duration','effort','category','project']);
    try{const saved=JSON.parse(localStorage.getItem('tq-v79-required-incomplete')||'null');if(Array.isArray(saved))incompleteRequiredFields.value=saved.filter(x=>incompleteFieldOptions.some(f=>f.key===x));}catch(e){}
    function toggleIncompleteRequiredField(field,enabled){
      incompleteRequiredFields.value=enabled?[...new Set([...incompleteRequiredFields.value,field])]:incompleteRequiredFields.value.filter(x=>x!==field);
      try{localStorage.setItem('tq-v79-required-incomplete',JSON.stringify(incompleteRequiredFields.value));}catch(e){}
    }
    const incompleteFilter=ref('all');
    const incompleteOpen=ref(false);
    const taskMissingFields=(t)=>{
      if(!t || t.status==='done')return [];
      const result=[];
      if(t.estimatedMinutes===null || t.estimatedMinutes===undefined || t.estimatedMinutes==='' || !Number.isFinite(Number(t.estimatedMinutes)) || Number(t.estimatedMinutes)<=0)result.push('duration');
      if(!['light','medium','high'].includes(t.estimatedEffort))result.push('effort');
      if(!String(t.category||'').trim())result.push('category');
      if(t.scope!=='work' && !t.projectId)result.push('project');
      return result.filter(f=>incompleteRequiredFields.value.includes(f));
    };
    const missingFieldLabels={duration:'Durée',effort:'Effort',category:'Catégorie',project:'Projet'};
    const incompleteTasks=computed(()=>data.tasks.filter(t=>t.status!=='done' && taskMissingFields(t).length && (incompleteFilter.value==='all'||taskMissingFields(t).includes(incompleteFilter.value))).sort((a,b)=>taskMissingFields(b).length-taskMissingFields(a).length||String(a.title).localeCompare(String(b.title))));
    const incompleteCount=computed(()=>data.tasks.filter(t=>t.status!=='done'&&taskMissingFields(t).length).length);
    // V76.2 : brouillon indépendant de Firebase pour chaque tâche à compléter.
    // Aucune modification de data.tasks avant le clic sur Enregistrer.
    const incompleteDrafts=reactive({});
    function incompleteDraftValue(task,field){
      const d=incompleteDrafts[task.id];
      return d ? d[field] : (task[field] ?? '');
    }
    function setIncompleteDraft(task,field,value){
      if(!incompleteDrafts[task.id])incompleteDrafts[task.id]={
        estimatedMinutes:task.estimatedMinutes ?? '',
        estimatedEffort:task.estimatedEffort || '',
        category:task.category || '',
        projectId:task.projectId || ''
      };
      incompleteDrafts[task.id][field]=value;
    }
    function cancelIncompleteDraft(task){delete incompleteDrafts[task.id];}
    const incompleteDirtyCount=computed(()=>Object.keys(incompleteDrafts).length);
    function cancelAllIncompleteDrafts(){for(const id of Object.keys(incompleteDrafts))delete incompleteDrafts[id];}
    function saveAllIncompleteDrafts(){
      const edits=Object.entries(incompleteDrafts).map(([id,d])=>({task:data.tasks.find(t=>t.id===id),d})).filter(x=>x.task);
      for(const {task,d} of edits){
        const raw=String(d.estimatedMinutes??'').trim().replace(',','.');const m=raw===''?null:Number(raw);
        if(raw!==''&&(!Number.isFinite(m)||m<=0||m>100000||Math.abs(m*100-Math.round(m*100))>1e-7)){
          notify('Durée invalide pour '+task.title+' : corrige avant enregistrement.');return;
        }
      }
      for(const {task} of edits)saveIncompleteDraft(task);
      notify(edits.length+' tâche(s) enregistrée(s)');
    }
    function saveIncompleteDraft(task){
      const d=incompleteDrafts[task.id];
      if(!d)return;
      const raw=String(d.estimatedMinutes ?? '').trim().replace(',','.');
      const minutes=raw===''?null:Number(raw);
      if(raw!==''&&(!Number.isFinite(minutes)||minutes<=0||minutes>100000||Math.abs(minutes*100-Math.round(minutes*100))>1e-7)){
        notify('Durée invalide : nombre positif, deux décimales maximum.');return;
      }
      // Une seule phase de mise à jour réactive après validation des quatre champs.
      task.estimatedMinutes=minutes;
      task.estimatedEffort=['light','medium','high'].includes(d.estimatedEffort)?d.estimatedEffort:'';
      task.category=String(d.category||'');
      if(task.scope!=='work')task.projectId=String(d.projectId||'');
      delete incompleteDrafts[task.id];
      notify('Informations enregistrées : '+task.title);
    }

    const dashboardTasksMode=ref('simple');
    try{dashboardTasksMode.value=localStorage.getItem('tq-pc-dashboard-task-mode-v76')==='detailed'?'detailed':'simple';}catch(e){}
    watch(dashboardTasksMode,(v)=>{try{localStorage.setItem('tq-pc-dashboard-task-mode-v76',v);}catch(e){}});
    const chooserTime=ref('any');
    const chooserEffort=ref('any');
    const chooserOperator=ref('and');
    const chooserUnknown=ref(true);
    const chooserTaskDurationLabel=(t)=>{
      const m=Number(t?.estimatedMinutes);
      if(t?.estimatedMinutes===null||t?.estimatedMinutes===undefined||t?.estimatedMinutes===''||!Number.isFinite(m)||m<=0)return 'Inconnue';
      return String(m).replace('.',',')+' min';
    };
    const chooserTaskCategoryColor=(t)=>data.categories.find(c=>c.name===t.category)?.color||'';
    const chooserTaskProjectColor=(t)=>data.projects.find(p=>p.id===t.projectId)?.color||'';
    const chooserTaskInfo=(choice)=>{
      if(!choice||choice.source!=='Tâche')return '';
      const t=data.tasks.find(t=>t.id===choice.id);if(!t)return '';
      const mins=t.estimatedMinutes!=null&&Number(t.estimatedMinutes)>0?String(t.estimatedMinutes).replace('.',',')+' min':'Durée inconnue';
      const effort={light:'léger',medium:'moyen',high:'important'}[t.estimatedEffort]||'effort inconnu';
      return mins+' · '+effort;
    };
    // Les tranches sont des intervalles de durée estimée ; les durées inconnues sont facultativement incluses.
    const chooserFilteredPool=computed(()=>chooserPool.value.filter(x=>{
      if(x.source!=='Tâche')return true; // les filtres tâche ne suppriment pas habitudes et loisirs
      const t=data.tasks.find(t=>t.id===x.id);if(!t)return false;
      const m=Number(t.estimatedMinutes);
      const knownDuration=t.estimatedMinutes!==null&&t.estimatedMinutes!==undefined&&t.estimatedMinutes!==''&&Number.isFinite(m)&&m>0;
      const bands={lt5:[0,5],b5_10:[5,10],b10_15:[10,15],b15_30:[15,30],b30_60:[30,60],b60_120:[60,120],b120_180:[120,180],gte180:[180,Infinity]};
      const range=bands[chooserTime.value];
      const hasTime=!!range,hasEffort=chooserEffort.value!=='any';
      const durationMatches=!hasTime||(knownDuration?m>=range[0]&&m<range[1]:chooserUnknown.value);
      const ranks={light:1,medium:2,high:3};
      const knownEffort=!!ranks[t.estimatedEffort];
      const effortMatches=!hasEffort||(knownEffort?ranks[t.estimatedEffort]<=ranks[chooserEffort.value]:chooserUnknown.value);
      if(hasTime&&hasEffort)return chooserOperator.value==='or'?(durationMatches||effortMatches):(durationMatches&&effortMatches);
      return durationMatches&&effortMatches;
    }));
    const chooserPriority=(x)=>{
      if(x.source!=='Tâche')return x.source==='Habitude'?2:1;
      const t=data.tasks.find(t=>t.id===x.id);if(!t)return 1;
      let score=1;const due=taskDue(t);
      if(due&&due<today.value)score+=7;else if(due===today.value)score+=5;else if(due&&due<=dateAddSafe(today.value,3))score+=2;
      if(t.startDate && t.startDate<=today.value)score+=1;
      if(chooserEnergy.value==='low' && t.estimatedEffort==='light')score+=2;
      return score;
    };

    const dayTasks=computed(()=>data.tasks.filter(t=>t.status!=='done'&&t.scope!=='work'&&taskIsToday(t)).slice(0,12));
    const dayHabits=computed(()=>data.habits.filter(h=>!h.malus&&!habitIsFinished(h)&&habitDue(h)&&!habitDoneToday(h)).slice(0,12));
    const contextPeriod=computed(()=>{let h=new Date().getHours();return h<12?'Matin':h<18?'Après-midi':'Soir';});
    const focusTask=ref(null);
    function startFocus(task){focusTask.value=task;}
    const waitingPersonFilter=ref('');
    const waitingPeople=computed(()=>[...new Set(data.workTickets.map(x=>String(x.waitingPerson||'').trim()).filter(Boolean))].sort());
    const workLoad=computed(()=>({open:data.workTickets.filter(x=>!x.done&&!ticketInCooling(x)).length,cooling:data.workTickets.filter(ticketInCooling).length,waiting:data.workTickets.filter(x=>!x.done&&!ticketInCooling(x)&&(x.waiting||x.customStatus?.toLowerCase().includes('attente'))).length,actions:data.workTickets.reduce((n,t)=>n+(t.items||[]).filter(i=>!i.done).length,0),done:data.workTickets.filter(x=>x.done).length}));
    const notificationItems=computed(()=>{
      if(data.testSettings.automationEnabled===false)return [];
      const all=[];
      for(const t of data.tasks.filter(t=>t.status!=='done'&&t.due&&t.due<=today.value))all.push({id:'task-'+t.id,text:'Échéance tâche : '+t.title,tab:t.scope==='work'?'work':'all'});
      for(const t of data.workTickets.filter(t=>!t.done&&t.waitingPerson&&t.followUpDate&&t.followUpDate<=today.value))all.push({id:'wait-'+t.id,text:'Relance '+t.waitingPerson+' : '+t.name,tab:'work'});
      for(const a of data.appointments.filter(a=>a.status!=='done'&&a.start===today.value))all.push({id:'appt-'+a.id,text:'Rendez-vous : '+a.title,tab:'calendar'});
      return all.filter(x=>!data.testNotifications.some(y=>y.id===x.id&&y.day===today.value));
    });
    function dismissNotification(n){data.testNotifications.push({id:n.id,day:today.value});}
    // Les règles sont évaluées dans l'interface, sans service externe ni déclenchement hors navigateur.
    const automationRules=computed(()=>[...notificationItems.value]);
    // V60 : achats envisagés, indépendants des opérations comptables effectives.
    const plannedPurchaseDraft=reactive({name:'',amount:'',category:'',date:''});
    const plannedPurchaseTotal=computed(()=>data.plannedPurchases.filter(p=>p.status!=='bought'&&p.selected!==false).reduce((n,p)=>n+Math.max(0,Number(p.amount)||0),0));
    function addPlannedPurchase(){const name=String(plannedPurchaseDraft.name||'').trim(),amount=Number(plannedPurchaseDraft.amount);if(!name||!Number.isFinite(amount)||amount<=0){notify('Saisis un achat et un montant positif');return;}data.plannedPurchases.push({id:uid(),name,amount,category:plannedPurchaseDraft.category||'',date:plannedPurchaseDraft.date||'',status:'planned',selected:true});plannedPurchaseDraft.name='';plannedPurchaseDraft.amount='';plannedPurchaseDraft.date='';}
    function markPurchaseBought(p){if(p.status==='bought')return;if(!confirm('Enregistrer cet achat comme dépense réelle dans le budget ?'))return;data.budgetEntries.push({id:uid(),date:today.value,label:p.name,amount:-Math.abs(Number(p.amount)||0),category:p.category||data.budgetCategories[0]||'Autre'});p.status='bought';notify('Achat enregistré dans les dépenses');}
    function removePlannedPurchase(p){if(confirm('Supprimer cet achat prévu ?'))data.plannedPurchases=data.plannedPurchases.filter(x=>x.id!==p.id);}
    // V60 : statistiques de charge, descriptives sans temps de travail inféré.
    const workStatPeriod=ref('week');
    const workStatMonth=ref(today.value.slice(0,7));
    const workStatRange=computed(()=>{
      const end=today.value,d=new Date(end+'T12:00:00Z'),p=workStatPeriod.value;
      if(p==='customMonth'&&/^\d{4}-\d{2}$/.test(workStatMonth.value)){const first=workStatMonth.value+'-01';const last=new Date(Date.UTC(Number(workStatMonth.value.slice(0,4)),Number(workStatMonth.value.slice(5)),0)).toISOString().slice(0,10);return {start:first,end:last};}
      if(p==='lastWeek'||p==='week'){const dow=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-dow-(p==='lastWeek'?7:0));return {start:d.toISOString().slice(0,10),end:p==='lastWeek'?dateAdd(d.toISOString().slice(0,10),6):end};}
      if(p==='lastMonth'||p==='month'){d.setUTCDate(1);if(p==='lastMonth'){d.setUTCMonth(d.getUTCMonth()-1);return {start:d.toISOString().slice(0,10),end:dateAdd(end.slice(0,7)+'-01',-1)};}return {start:d.toISOString().slice(0,10),end};}
      if(p==='year'){d.setUTCMonth(0,1);return {start:d.toISOString().slice(0,10),end};}
      return {start:'0000-01-01',end};
    });
    const workDetailed=computed(()=>{
      const {start,end}=workStatRange.value;
      const all=data.workTickets||[];
      const active=all.filter(t=>!t.done&&!ticketInCooling(t)&&(t.startDate||t.createdAt||'0000-01-01')<=end);
      const cooling=all.filter(ticketInCooling).length;
      const closed=all.filter(t=>t.done && String(t.doneAt||'').slice(0,10)>=start && String(t.doneAt||'').slice(0,10)<=end);
      const late=active.filter(t=>t.due&&t.due<today.value).length;
      const relaunch=active.filter(t=>t.followUpDate&&t.followUpDate<=today.value).length;
      const byType=Object.entries(active.reduce((a,t)=>{const k=data.workTicketTypes.find(x=>x.id===t.typeId)?.name||t.category||'Sans catégorie';a[k]=(a[k]||0)+1;return a;},{})).sort((a,b)=>b[1]-a[1]).slice(0,12);
      const waiting=active.filter(t=>t.waiting||String(t.customStatus||'').toLowerCase().includes('attente'));
      const byPerson=Object.entries(waiting.reduce((a,t)=>{const key=String(t.waitingPerson||'Non renseignée').trim()||'Non renseignée';a[key]=(a[key]||0)+1;return a;},{})).sort((a,b)=>b[1]-a[1]);
      const newTickets=all.filter(t=>{const date=String(t.createdAt||t.startDate||'').slice(0,10);return date>=start&&date<=end;}).length;
      const actions=active.reduce((n,t)=>n+(t.items||[]).filter(x=>!x.done).length,0);
      const age=waiting.map(t=>{const d=String(t.startDate||t.createdAt||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)?Math.max(0,Math.round((new Date(today.value+'T12:00:00Z')-new Date(d+'T12:00:00Z'))/86400000)):null;}).filter(v=>v!==null);
      return {active:active.length,cooling,closed:closed.length,late,relaunch,byType,byPerson,waiting:waiting.length,actions,newTickets,avgWaitingAge:age.length?Math.round(age.reduce((a,b)=>a+b,0)/age.length):null,rangeStart:start,rangeEnd:end};
    });
    // V62 : routines qui référencent les habitudes existantes : aucun double gain de points.
    const routineDraft=reactive({name:'',habitIds:[]});
    function saveRoutine(){const name=String(routineDraft.name||'').trim();if(!name||!routineDraft.habitIds.length){notify('Nom et au moins une habitude nécessaires');return;}data.customRoutines.push({id:uid(),name,habitIds:[...new Set(routineDraft.habitIds)],createdAt:today.value});routineDraft.name='';routineDraft.habitIds=[];notify('Routine ajoutée');}
    function removeRoutine(r){if(confirm('Supprimer cette routine ? Les habitudes restent intactes.'))data.customRoutines=data.customRoutines.filter(x=>x.id!==r.id);}
    function routineProgress(r){const ids=r.habitIds||[];return {total:ids.length,done:ids.filter(id=>{const h=data.habits.find(x=>x.id===id);return h&&habitDoneToday(h);}).length};}
    // V64 : historique des routines : aucune attribution de points additionnels.
    const routineStatsPeriod=ref('week');
    const routineStatsAnchor=ref(todayStr().slice(0,7));
    function monthStart(date){return date.slice(0,7)+'-01';}
    function monthEnd(date){const [y,m]=date.slice(0,7).split('-').map(Number);return new Date(Date.UTC(y,m,0,12)).toISOString().slice(0,10);}
    const routineStatsRange=computed(()=>{
      if(routineStatsPeriod.value==='month'){
        const start=routineStatsAnchor.value+'-01';return {start,end:[monthEnd(start),today.value].sort()[0],label:'Mois '+routineStatsAnchor.value};
      }
      const start=monday(today.value);const d=new Date(start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+6);
      return {start,end:today.value,label:'Semaine en cours'};
    });
    function routineStats(r){
      const ids=(r.habitIds||[]).filter(id=>data.habits.some(h=>h.id===id));
      const range=routineStatsRange.value;
      const start=[range.start,r.createdAt||today.value].sort().pop();const end=range.end;
      if(!ids.length||start>end)return {days:0,fullDays:0,rate:null,habitResults:[]};
      let days=0,fullDays=0;
      const counts=Object.fromEntries(ids.map(id=>[id,0]));
      for(let dt=start;dt<=end;){
        const done=ids.filter(id=>{const h=data.habits.find(x=>x.id===id);return h&&(h.history||[]).includes(dt);});
        done.forEach(id=>counts[id]++);days++;if(done.length===ids.length)fullDays++;
        const next=new Date(dt+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);dt=next.toISOString().slice(0,10);
      }
      return {days,fullDays,rate:days?Math.round(fullDays/days*100):null,
        habitResults:ids.map(id=>({id,title:data.habits.find(h=>h.id===id)?.title||'Habitude',done:counts[id]}))};
    }
    const routineHabits=r=>(r.habitIds||[]).map(id=>data.habits.find(h=>h.id===id)).filter(Boolean);
    // V62 : restes facultatifs, par portions ; aucune date de consommation inventée.
    const leftoverDraft=reactive({name:'',dishId:'',portions:1,storage:'fridge',expiry:''});
    function addLeftover(){const dish=data.dishes.find(x=>x.id===leftoverDraft.dishId);const name=String(leftoverDraft.name||dish?.name||'').trim();const portions=Math.trunc(Number(leftoverDraft.portions));if(!name||!Number.isInteger(portions)||portions<1){notify('Nom et nombre de portions valides requis');return;}data.mealLeftovers.push({id:uid(),name,dishId:dish?.id||'',portions,storage:leftoverDraft.storage,expiry:leftoverDraft.expiry||'',createdAt:today.value});leftoverDraft.name='';leftoverDraft.dishId='';leftoverDraft.portions=1;leftoverDraft.expiry='';notify('Reste ajouté');}
    function consumeLeftover(x){if(x.portions<1)return;x.portions--;if(x.portions===0)notify('Toutes les portions sont consommées');}
    function planLeftover(x,kind='lunch'){if(!x||x.portions<1)return;setMeal(today.value,kind,'name',x.name);setMeal(today.value,kind,'dishId',x.dishId||'');notify('Reste placé au menu du jour ; la portion sera décomptée après confirmation manuelle');}
    function removeLeftover(x){if(confirm('Supprimer ce reste ?'))data.mealLeftovers=data.mealLeftovers.filter(z=>z.id!==x.id);}
    const leftoverPlanDate=ref(today.value),leftoverPlanKind=ref('dinner');
    function planLeftoverSelected(x){if(!x||x.portions<1)return;if(!/^\d{4}-\d{2}-\d{2}$/.test(leftoverPlanDate.value)){notify('Choisis une date valide');return;}setMeal(leftoverPlanDate.value,leftoverPlanKind.value,'name',x.name);setMeal(leftoverPlanDate.value,leftoverPlanKind.value,'dishId',x.dishId||'');notify('Reste planifié sans décompte automatique des portions');}
    // V63 : sélection explicite et indépendante de la semaine de courses.
    // Le sélecteur accepte n'importe quel jour, ramené au lundi correspondant.
    const groceryMonday = date => {
      const d=new Date(String(date||today.value).slice(0,10)+'T12:00:00');
      if(Number.isNaN(d.getTime()))return today.value;
      d.setDate(d.getDate()-(d.getDay()+6)%7);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    };
    const groceryWeekShift=(date,delta)=>{
      const d=new Date(groceryMonday(date)+'T12:00:00');d.setDate(d.getDate()+delta*7);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    };
    const ingredientWeekDate=ref(groceryWeekShift(today.value,1));
    const ingredientWeekStart=computed(()=>groceryMonday(ingredientWeekDate.value));
    const ingredientWeekEnd=computed(()=>{
      const d=new Date(ingredientWeekStart.value+'T12:00:00');d.setDate(d.getDate()+6);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    });
    function selectIngredientWeek(which){ingredientWeekDate.value=which==='current'?groceryMonday(today.value):groceryWeekShift(today.value,1);}
    function shiftIngredientWeek(n){ingredientWeekDate.value=groceryWeekShift(ingredientWeekStart.value,n);}
    const groceryExcludedIds=ref([]);
    watch(ingredientWeekStart,()=>{groceryExcludedIds.value=[];});
    const groceryShoppingExists=id=>data.shoppingItems.some(i=>i.ingredientId===id&&!i.checked);
    const ingredientWeekMeals=computed(()=>{
      const results=[];const start=ingredientWeekStart.value,end=ingredientWeekEnd.value;
      for(const date of Object.keys(data.weeklyMenus||{}).sort()){
        if(date<start||date>end)continue;
        for(const kind of ['lunch','dinner']){
          const slot=data.weeklyMenus[date]?.[kind];
          if(!slot?.name&&!slot?.dishId)continue;
          const dish=data.dishes.find(x=>x.id===slot.dishId);
          results.push({date,kind,name:slot.name||dish?.name||'Repas non identifié',dishId:dish?.id||'',dishFound:!!dish});
        }
      }
      return results;
    });
    const menuIngredientNeeds=computed(()=>{
      const counts=new Map();
      for(const meal of ingredientWeekMeals.value){
        if(!meal.dishFound)continue;
        const dish=data.dishes.find(x=>x.id===meal.dishId);
        for(const ingredientId of new Set(dish?.ingredientIds||[])){
          const ingredient=data.ingredients.find(x=>x.id===ingredientId);
          if(!ingredient)continue;
          const item=counts.get(ingredientId)||{id:ingredientId,name:ingredient.name,count:0,owned:!!ingredient.owned};
          item.count++;counts.set(ingredientId,item);
        }
      }
      return [...counts.values()].sort((x,y)=>x.name.localeCompare(y.name,'fr'));
    });
    function addNeededIngredients(){
      let added=0;
      for(const x of menuIngredientNeeds.value.filter(x=>!x.owned&&!groceryExcludedIds.value.includes(x.id))){
        const ing=data.ingredients.find(i=>i.id===x.id);
        if(!ing||data.shoppingItems.some(i=>i.ingredientId===x.id&&!i.checked))continue;
        addIngredientToShopping(ing);added++;
      }
      notify(added+' ingrédient(s) ajouté(s) pour la semaine du '+ingredientWeekStart.value+', sans quantité inventée');
    }
    // V62 : questions personnalisables et calendrier des bilans d'humeur.
    const moodQuestionDraft=reactive({title:'',kind:'text'});
    function addMoodQuestion(){const title=String(moodQuestionDraft.title||'').trim();if(!title)return;data.moodQuestions.push({id:uid(),title,kind:moodQuestionDraft.kind});moodQuestionDraft.title='';}
    function removeMoodQuestion(q){if(confirm('Supprimer la question ? Les anciennes réponses restent stockées.'))data.moodQuestions=data.moodQuestions.filter(x=>x.id!==q.id);}
    const moodCalendarMonth=ref(today.value.slice(0,7));
    const moodCalendarDays=computed(()=>{const [y,m]=moodCalendarMonth.value.split('-').map(Number);const first=new Date(Date.UTC(y,m-1,1));const pad=(first.getUTCDay()+6)%7;const max=new Date(Date.UTC(y,m,0)).getUTCDate();return [...Array(pad).fill(''),...Array.from({length:max},(_,i)=>moodCalendarMonth.value+'-'+String(i+1).padStart(2,'0'))];});
    const moodEntriesForDate=date=>data.moodEntries.filter(e=>e.date===date);
    const moodQuestionsAnswers=reactive({});
    function openMoodDay(date){if(!date)return;const entry=moodEntriesForDate(date)[0];if(entry){editMoodEntry(entry);}else{Object.assign(moodForm,{id:'',date,moodIds:[],note:'',score:0,energy:''});for(const key of Object.keys(moodQuestionsAnswers))delete moodQuestionsAnswers[key];}document.querySelector('.mood-view form')?.scrollIntoView({behavior:'smooth',block:'center'});}
    // V60 : détail du jour, sans attribuer d'heure fictive aux tâches.
    const dayView=ref('day');
    const dayOverview=computed(()=>({tasks:(Array.isArray(data.tasks)?data.tasks:[]).filter(t=>t.status!=='done'&&t.scope!=='work'&&taskIsToday(t)),habits:dayHabits.value||[],appointments:(Array.isArray(data.appointments)?data.appointments:[]).filter(a=>a.start<=today.value&&a.end>=today.value),alerts:notificationItems.value||[]}));
    const dayMilestones=computed(()=>{
      const result=[];const now=today.value;
      for(const t of data.tasks){if(t.startDate===now)result.push({id:'task-start-'+t.id,label:'▶ Tâche commence aujourd’hui',title:t.title,kind:'task',item:t});if(t.due===now)result.push({id:'task-due-'+t.id,label:t.status==='done'?'✓ Tâche terminée aujourd’hui':'⚑ Tâche à terminer aujourd’hui',title:t.title,kind:'task',item:t});}
      for(const p of data.projects){if(p.startDate===now)result.push({id:'project-start-'+p.id,label:'▶ Projet commence aujourd’hui',title:p.name,kind:'project',item:p});if(p.endDate===now)result.push({id:'project-end-'+p.id,label:'⚑ Projet se termine aujourd’hui',title:p.name,kind:'project',item:p});}
      for(const m of data.projectMilestones||[]){if(m.due===now){const p=data.projects.find(p=>p.id===m.projectId);result.push({id:'milestone-'+m.id,label:'◆ Jalon prévu aujourd’hui',title:(p?.name? p.name+' : ':'')+m.title,kind:'project',item:p});}}
      return result;
    });
    const nextDeadlineDays=ref(7);
    const upcomingMilestones=computed(()=>{
      const until=new Date(today.value+'T12:00:00Z');until.setUTCDate(until.getUTCDate()+Number(nextDeadlineDays.value)||7);const end=until.toISOString().slice(0,10);
      const a=[];
      for(const t of data.tasks)if(t.status!=='done'&&t.due&&t.due>today.value&&t.due<=end)a.push({id:'t'+t.id,date:t.due,title:t.title,kind:'task',item:t});
      for(const p of data.projects)if(p.endDate&&p.endDate>today.value&&p.endDate<=end)a.push({id:'p'+p.id,date:p.endDate,title:p.name,kind:'project',item:p});
      return a.sort((x,y)=>x.date.localeCompare(y.date)).slice(0,30);
    });
    function openMilestoneItem(x){if(x.kind==='project'){if(x.item)openProjectForm(x.item);}else openTaskForm(x.item);}
    const openDayItem=(task)=>openTaskForm(task);
    function toggleHabitPause(h){if(h.pausedUntil&&h.pausedUntil>=today.value){h.pausedUntil='';notify('Habitude reprise');return;}const end=prompt('Pause jusqu’au (AAAA-MM-JJ) :',today.value);if(end&&/^\d{4}-\d{2}-\d{2}$/.test(end))h.pausedUntil=end;}
    const envelopeMonth=computed(()=>budgetMonth.value);
    function envelopeKey(category){return envelopeMonth.value+'|'+category;}
    const envelopeRows=computed(()=>data.budgetCategories.map(category=>({category,planned:Number(data.budgetEnvelopes[envelopeKey(category)]||0),actual:data.budgetEntries.filter(x=>String(x.date||'').slice(0,7)===envelopeMonth.value&&x.category===category&&Number(x.amount)<0).reduce((v,x)=>v+Math.abs(Number(x.amount)||0),0)})));
    const dashboardLive=computed(()=>({tasks:dayTasks.value.length,habits:dayHabits.value.length,alerts:notificationItems.value.length}));
    const dashboardCatalogue=[{id:'appointments',name:'Rendez-vous de la semaine'},{id:'randomNotes',name:'Ajouter une note au pif'},{id:'habits',name:'Habitudes'},{id:'actions',name:'Bonnes & mauvaises actions'},{id:'routines',name:'Routines du jour'},{id:'meals',name:'Repas du jour'},{id:'sport',name:'Sport & objectifs'},{id:'weight',name:'Poids'},{id:'foodReview',name:'Bilans alimentaires'},{id:'wellnessReport',name:'Bilan global TCA et poids'},{id:'priorities',name:'Priorités suggérées'},{id:'tasks',name:'Tâches Aujourd’hui / À venir'}];
    const dashboardEdit=ref(false);
    // V74 : preferences locales seulement, aucune modification du document Firebase.
    // En vue Complete, les blocs existants et leur ordre sont preserves exactement.
    const dashboardDefaultModes = {
      appointments:'context',randomNotes:'hidden',habits:'context',actions:'always',routines:'context',
      meals:'hidden',sport:'context',weight:'hidden',foodReview:'hidden',
      wellnessReport:'hidden',priorities:'context',tasks:'always'
    };
    const dashboardDisplayModes = [
      {value:'always',label:'Toujours'},
      {value:'context',label:'Si pertinent'},
      {value:'hidden',label:'Masque en Essentiel'}
    ];
    function dashboardWidgetMode(id){
      return ['always','context','hidden'].includes(ui.dashboardModes?.[id])
        ? ui.dashboardModes[id] : (dashboardDefaultModes[id] || 'hidden');
    }
    function dashboardWidgetRelevant(id){
      switch(id){
        case 'appointments': return appointmentToday.value.length>0 || appointmentWeek.value.length>0;
        case 'habits': return dashboardHabits.value.length>0 || pausedDashboardHabits.value.length>0;
        case 'actions': return actionsActive.value.length>0;
        case 'routines': return (data.customRoutines||[]).length>0;
        case 'sport': return !!sportReminder.value;
        case 'tasks': return todayTasks.value.length>0 || upcomingTasks.value.length>0;
        case 'priorities': return suggestedTasks.value.length>0;
        case 'meals': return !!(todayMeals.value?.lunch?.name || todayMeals.value?.dinner?.name);
        case 'randomNotes': return false; // Bloc de saisie : jamais contextuel automatiquement.
        case 'weight': return !!data.weightSettings?.enabled && !!weightRecent.value?.length;
        case 'foodReview': return !!foodReminder.open;
        case 'wellnessReport': return wellnessTotals.value?.meals>0;
        default: return false;
      }
    }
    function dashboardShouldShow(id){
      if(!widgetVisible(id))return false;
      if(ui.dashboardMode!=='essential')return true;
      const mode=dashboardWidgetMode(id);
      return mode==='always'||(mode==='context'&&dashboardWidgetRelevant(id));
    }
    const dashboardEssentialSummary=computed(()=>({
      tasks:todayTasks.value.length,
      appointments:appointmentToday.value.length,
      habits:dashboardHabits.value.filter(h=>!habitDoneToday(h)).length,
      late:data.tasks.filter(t=>t.status!=='done' && t.scope!=='work' && t.due && t.due<today.value).length
    }));
    function widgetVisible(id){return id!=='planner'&&data.dashboardWidgets.includes(id);}
    function setWidgetVisible(id,on){data.dashboardWidgets=on?[...new Set([...data.dashboardWidgets,id])]:data.dashboardWidgets.filter(x=>x!==id);}
    function moveDashboardWidget(id,direction){const a=data.dashboardWidgets;const i=a.indexOf(id),j=i+direction;if(i<0||j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];}
    const dashboardSorted=computed(()=>[...data.dashboardWidgets.filter(x=>dashboardCatalogue.some(w=>w.id===x)),...dashboardCatalogue.map(w=>w.id).filter(id=>!data.dashboardWidgets.includes(id))].map(id=>dashboardCatalogue.find(w=>w.id===id)));
    const dashboardDragged=ref('');
    function dropDashboardWidget(targetId){
      const from=dashboardDragged.value;
      dashboardDragged.value='';
      if(!from||from===targetId||!data.dashboardWidgets.includes(from)||!data.dashboardWidgets.includes(targetId))return;
      const ordered=data.dashboardWidgets.filter(id=>id!==from);
      const index=ordered.indexOf(targetId);
      if(index<0)return;
      ordered.splice(index,0,from);
      data.dashboardWidgets=ordered;
    }
    const depPicker=reactive({search:'',project:'',category:'',urgency:'',difficulty:''});
    function dependencyMatches(t,currentId=''){
      if(t.id===currentId||t.status==='done')return false;
      if(depPicker.search&&!String(t.title||'').toLocaleLowerCase('fr').includes(depPicker.search.toLocaleLowerCase('fr')))return false;
      if(depPicker.project&&t.projectId!==depPicker.project)return false;
      if(depPicker.category&&t.category!==depPicker.category)return false;
      if(depPicker.urgency&&t.urgency!==depPicker.urgency)return false;
      if(depPicker.difficulty&&t.difficulty!==depPicker.difficulty)return false;
      return true;
    }
    const dependencyChoices=computed(()=>data.tasks.filter(t=>t.status!=='done'));

    function setTaskDependency(t,id){if(!id){t.dependsOn='';return;}if(id===t.id){notify('Une tâche ne peut dépendre d’elle-même');return;}const seen=new Set([t.id]);let cur=id;while(cur){if(seen.has(cur)){notify('Dépendance circulaire refusée');return;}seen.add(cur);cur=data.tasks.find(x=>x.id===cur)?.dependsOn||'';}t.dependsOn=id;}
    function blockingTask(t){const parent=data.tasks.find(x=>x.id===t.dependsOn);return parent&&parent.status!=='done'?parent:null;}
    const plannerDate=ref(today.value);
    const plannerCandidates=computed(()=>data.tasks.filter(t=>t.scope!=='work'&&t.status!=='done'&&!blockingTask(t)).map(t=>{
      const due=taskDue(t);const days=due?Math.round((new Date(due+'T12:00:00')-new Date(plannerDate.value+'T12:00:00'))/86400000):Infinity;
      return {task:t,days,rank:levelRank(data.urgencies,t.urgency),difficulty:levelRank(data.difficulties,t.difficulty)};
    }).sort((a,b)=>(a.days<0?0:a.days===0?1:Number.isFinite(a.days)?2:3)-(b.days<0?0:b.days===0?1:Number.isFinite(b.days)?2:3)||(Number.isFinite(a.days)&&Number.isFinite(b.days)?a.days-b.days:0)||b.rank-a.rank||b.difficulty-a.difficulty));
    const plannedTasks=computed(()=>plannerCandidates.value);
    const plannedMinutes=computed(()=>0); // ancien nom conservé pour compatibilité d'interface
    const suggestionMode=ref('available');
    const suggestionWeek=ref('');
    const dishRecentUse=computed(()=>{const dates=new Map();for(const [date,slots] of Object.entries(data.weeklyMenus||{})){for(const key of ['lunch','dinner']){const id=slots?.[key]?.dishId;if(id && (!dates.has(id)||date>dates.get(id)))dates.set(id,date);}}return dates;});
    const recentDishCutoff=computed(()=>shiftISODate(today.value,-14));
    const pantryAtRisk=computed(()=>new Set([...pantryExpiring.value,...pantryOverdue.value].map(i=>i.id)));
    const suggestionLeftovers=computed(()=>data.mealLeftovers.filter(x=>x.portions>0).sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999')));
    const suggestedDishPages=computed(()=>Math.max(1,Math.ceil(availableDishes.value.length/Number(suggestPageSize.value||10))));
    const paginatedDishes=computed(()=>availableDishes.value.slice((Math.min(suggestPage.value,suggestedDishPages.value)-1)*Number(suggestPageSize.value),Math.min(suggestPage.value,suggestedDishPages.value)*Number(suggestPageSize.value)));
    watch([suggestDishCategory,suggestFoodType,suggestPageSize,suggestionMode],()=>{suggestPage.value=1;});
    const availableDishes=computed(()=>data.dishes.filter(d=>(!suggestDishCategory.value||dishCats(d).includes(suggestDishCategory.value))&&dishMatchesFood(d,suggestFoodType.value)).map(d=>{
      const ingredients=(d.ingredientIds||[]).map(id=>data.ingredients.find(i=>i.id===id)).filter(Boolean);
      const missing=ingredients.filter(i=>!i.owned);
      const atRisk=ingredients.filter(i=>i.owned&&pantryAtRisk.value.has(i.id));
      const lastUsed=dishRecentUse.value.get(d.id)||'';
      return {dish:d,missing,total:ingredients.length,atRisk,lastUsed};
    }).filter(x=>{
      if(suggestionMode.value==='favorites')return !!x.dish.favorite;
      if(suggestionMode.value==='available')return x.total>0&&x.missing.length===0;
      if(suggestionMode.value==='variety')return !x.lastUsed||x.lastUsed<recentDishCutoff.value;
      if(suggestionMode.value==='antiwaste')return x.atRisk.length>0;
      return true;
    }).sort((a,b)=>{
      if(suggestionMode.value==='antiwaste')return b.atRisk.length-a.atRisk.length||a.missing.length-b.missing.length;
      if(suggestionMode.value==='variety')return a.lastUsed.localeCompare(b.lastUsed)||a.missing.length-b.missing.length;
      return a.missing.length-b.missing.length||a.dish.name.localeCompare(b.dish.name,'fr');
    }));
    const suggestedMealDraft=reactive({open:false,dishId:'',name:'',date:today.value,kind:'dinner'});
    function openSuggestedMeal(d){suggestedMealDraft.open=true;suggestedMealDraft.dishId=d.id;suggestedMealDraft.name=d.name;suggestedMealDraft.date=today.value;suggestedMealDraft.kind='dinner';}
    function confirmSuggestedMeal(){if(!/^\d{4}-\d{2}-\d{2}$/.test(suggestedMealDraft.date)){notify('Sélectionne une date');return;}assignDish(suggestedMealDraft.date,suggestedMealDraft.kind,suggestedMealDraft.dishId);suggestedMealDraft.open=false;setTab('menu');}
    function suggestMeal(d){openSuggestedMeal(d);}

    const groceryExpected=computed(()=>data.shoppingItems.filter(i=>!i.checked).reduce((s,i)=>s+(Number(i.estimatedPrice)||0),0));
    const groceryPaid=computed(()=>data.shoppingItems.filter(i=>i.checked).reduce((s,i)=>s+(Number(i.finalPrice)||0),0));
    const groceryTotal=computed(()=>groceryExpected.value+groceryPaid.value);
    const groceryRemaining=computed(()=>Number(data.groceryBudget||0)-groceryTotal.value);
    const successDefinitions=[
      {id:'first-task',name:'Premier pas',detail:'Terminer une tâche',target:1,kind:'tasks'},
      {id:'ten-tasks',name:'Rythme établi',detail:'Terminer 10 tâches',target:10,kind:'tasks'},
      {id:'fifty-tasks',name:'Productivité',detail:'Terminer 50 tâches',target:50,kind:'tasks'},
      {id:'first-project',name:'Projet bouclé',detail:'Terminer un projet',target:1,kind:'projects'},
      {id:'five-projects',name:'Chef de projets',detail:'Terminer 5 projets',target:5,kind:'projects'},
      {id:'first-meal',name:'Aux fourneaux',detail:'Respecter 1 repas planifié',target:1,kind:'meals'},
      {id:'ten-meals',name:'Menu tenu',detail:'Respecter 10 repas planifiés',target:10,kind:'meals'},
      {id:'hundred-tasks',name:'Centurion',detail:'Terminer 100 tâches',target:100,kind:'tasks'},
      {id:'twentyfive-tasks',name:'En route',detail:'Terminer 25 tâches',target:25,kind:'tasks'},
      {id:'twenty-meals',name:'Cuisine régulière',detail:'Respecter 20 repas planifiés',target:20,kind:'meals'},
      {id:'ten-projects',name:'Architecte',detail:'Terminer 10 projets',target:10,kind:'projects'},
      {id:'first-habit',name:'Première routine',detail:'Effectuer une habitude au moins une fois',target:1,kind:'habits'},
      {id:'ten-habits',name:'Régularité',detail:'Effectuer 10 validations d’habitudes',target:10,kind:'habits'}
    ];
    const successCounts=computed(()=>({tasks:data.tasks.filter(t=>t.status==='done').length,projects:data.projects.filter(p=>p.completed).length,habits:data.habits.reduce((n,h)=>n+(Array.isArray(h.history)?h.history.length:0),0),meals:Object.values(data.weeklyMenus).reduce((n,d)=>n+['lunch','dinner'].filter(k=>d?.[k]?.state==='done').length,0)}));
    const successProgress=computed(()=>successDefinitions.map(def=>({...def,current:successCounts.value[def.kind],unlocked:successCounts.value[def.kind]>=def.target})));
    watch(successProgress,items=>{for(const def of items){if(def.unlocked&&!data.achievements.some(a=>a.id===def.id)){data.achievements.push({id:def.id,unlockedAt:today.value});}}},{immediate:true,flush:'post'});


    // Rendez-vous indépendants des tâches et des points.
    const calMode=ref(IS_MOBILE ? 'week' : 'month');
    const calAnchor=ref(todayStr().slice(0,7)+'-01');
    const apptForm=reactive({open:false,id:'',title:'',start:todayStr(),end:todayStr(),categoryId:'',details:'',linkedType:'',linkedId:'',newTask:'',newProject:'',reminders:[],repeat:'',repeatEnd:''});
    const apptCategoryName=ref(''); const apptCategoryColor=ref('#7c9bb8'); const draggedCategory=ref(''); const draggedAppointment=ref('');
    const dateAdd=(value,days)=>{const d=new Date(value+'T12:00:00');d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
    const dateMonday=value=>{const d=new Date(value+'T12:00:00');return dateAdd(value,-((d.getDay()+6)%7));};
    const calendarTitle=computed(()=>calMode.value==='month'?new Date(calAnchor.value+'T12:00:00').toLocaleDateString('fr-FR',{month:'long',year:'numeric'}):'Semaine du '+formatDate(dateMonday(calAnchor.value)));
    const calendarDays=computed(()=>{const start=calMode.value==='month'?dateMonday(calAnchor.value.slice(0,7)+'-01'):dateMonday(calAnchor.value);const n=calMode.value==='month'?42:7;return Array.from({length:n},(_,i)=>dateAdd(start,i));});
    const appointmentsOn=date=>data.appointments.filter(a=>a.start<=date&&a.end>=date).sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title,'fr'));
    // Calques du calendrier : préférences locales, clé différente sur PC et sur mobile.
    const CAL_LAYERS_KEY=IS_MOBILE?'tqm-calendar-layers-v5':'todoquest-calendar-layers-v1';
    let savedLayers={};try{savedLayers=JSON.parse(localStorage.getItem(CAL_LAYERS_KEY)||'{}')||{};}catch(e){}
    const calendarLayers=reactive({appointments:savedLayers.appointments!==false,tasks:savedLayers.tasks!==false,deadlines:savedLayers.deadlines!==false,milestones:savedLayers.milestones!==false});
    watch(calendarLayers,()=>{try{localStorage.setItem(CAL_LAYERS_KEY,JSON.stringify(calendarLayers));}catch(e){}},{deep:true});
    function calendarTasksOn(date){if(IS_MOBILE)return data.tasks.filter(t=>t.status!=='done' && ((calendarLayers.tasks && t.startDate && t.startDate<=date && taskDue(t)>=date && taskDue(t)!==date) || (calendarLayers.deadlines && taskDue(t)===date)));return calendarLayers.tasks ? data.tasks.filter(t=>t.status!=='done' && ((t.startDate&&t.startDate<=date&&taskDue(t)>=date) || taskDue(t)===date)) : [];}
    function calendarMilestonesOn(date){return calendarLayers.milestones ? data.projectMilestones.filter(m=>m.due===date) : [];}
    function openCalendarTask(task){openTaskForm(task);}
    function openCalendarMilestone(m){const project=data.projects.find(p=>p.id===m.projectId);setTab('projects');if(project)nextTick(()=>document.querySelector('[data-project-id="'+project.id+'"]')?.scrollIntoView({block:'center'}));}

    const categoryFor=id=>data.appointmentCategories.find(c=>c.id===id);
    const appointmentUpcoming=computed(()=>data.appointments.filter(a=>a.end>=today.value && a.status!=='missed').sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title,'fr')));
    const appointmentToday=computed(()=>appointmentsOn(today.value));
    const appointmentWeek=computed(()=>{const start=monday(today.value),end=dateAdd(start,6);return [...data.appointments].filter(a=>a.status!=='done'&&a.start<=end&&a.end>=start).sort((a,b)=>a.start.localeCompare(b.start));});
    const appointmentNext3=computed(()=>appointmentUpcoming.value.filter(a=>a.start>today.value).slice(0,3));
    function moveCalendar(delta){if(calMode.value==='day')calAnchor.value=dateAdd(calAnchor.value,delta);else if(calMode.value==='week')calAnchor.value=dateAdd(calAnchor.value,7*delta);else{let d=new Date(calAnchor.value+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()+delta);calAnchor.value=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01';}}
    const weekDate=value=>new Date(value+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    const reminderChoices=[{days:30,label:'30 jours avant'},{days:14,label:'14 jours avant'},{days:7,label:'7 jours avant'},{days:3,label:'3 jours avant'},{days:2,label:'2 jours avant'},{days:1,label:'La veille'},{days:0,label:'Le jour de fin'}];
    const linkedLabel=a=>a?.linkedType==='task'?(data.tasks.find(t=>t.id===a.linkedId)?.title||'Tâche supprimée'):a?.linkedType==='project'?(data.projects.find(p=>p.id===a.linkedId)?.name||'Projet supprimé'):'';
    function openAppointment(a=null,date=null){Object.assign(apptForm,{open:true,id:a?.id||'',title:a?.title||'',start:a?.start||date||today.value,end:a?.end||date||today.value,categoryId:a?.categoryId||'',details:a?.details||'',linkedType:a?.linkedType||'',linkedId:a?.linkedId||'',newTask:'',newProject:'',reminders:Array.isArray(a?.reminders)?[...a.reminders]:[],repeat:a?.repeat||'',repeatEnd:a?.repeatEnd||''});}
    function toggleReminder(days,checked){const arr=apptForm.reminders.filter(x=>x!==days);if(checked)arr.push(days);apptForm.reminders=arr.sort((a,b)=>b-a);}
    function createLinkedTask(){const title=apptForm.newTask.trim();if(!title)return;const t=newTask({title,due:apptForm.end,scope:'personal'});data.tasks.push(t);apptForm.linkedType='task';apptForm.linkedId=t.id;apptForm.newTask='';notify('Tâche créée et liée. Enregistre le rendez-vous pour conserver le lien.');}
    function createLinkedProject(){const name=apptForm.newProject.trim();if(!name)return;const p={id:uid(),name,description:'',color:nextColor(data.projects.length)};data.projects.push(p);apptForm.linkedType='project';apptForm.linkedId=p.id;apptForm.newProject='';notify('Projet créé et lié. Enregistre le rendez-vous pour conserver le lien.');}
    const deadlineAlerts=computed(()=>data.appointments.flatMap(a=>{if(!a.linkedType||!a.linkedId||!a.end||!Array.isArray(a.reminders))return [];const exists=a.linkedType==='task'?data.tasks.some(t=>t.id===a.linkedId&&t.status!=='done'):a.linkedType==='project'?data.projects.some(p=>p.id===a.linkedId):false;if(!exists)return [];return a.reminders.filter(n=>Number.isInteger(n)&&n>=0).map(days=>({a,days,date:dateAdd(a.end,-days),key:a.end+':'+days})).filter(x=>x.date<=today.value&&!(a.reminderAcknowledged||[]).includes(x.key));}).sort((x,y)=>x.date.localeCompare(y.date)));
    const pendingDeadlineAlert=computed(()=>deadlineAlerts.value[0]||null);
    function acknowledgeDeadlineAlert(item){if(!item)return;if(!Array.isArray(item.a.reminderAcknowledged))item.a.reminderAcknowledged=[];item.a.reminderAcknowledged.push(item.key);}

    function saveAppointment(){if(!apptForm.title.trim()||!apptForm.start||apptForm.end<apptForm.start)return;if(apptForm.repeat && apptForm.repeatEnd && apptForm.repeatEnd<apptForm.start){notify('Fin de répétition antérieure au début');return;}
      const old=data.appointments.find(a=>a.id===apptForm.id);
      const type=apptForm.linkedType;
      const id=(type==='task'&&data.tasks.some(t=>t.id===apptForm.linkedId))||(type==='project'&&data.projects.some(p=>p.id===apptForm.linkedId))?apptForm.linkedId:'';
      const reminders=id?[...apptForm.reminders]:[];
      const item={id:apptForm.id||uid(),title:apptForm.title.trim(),start:apptForm.start,end:apptForm.end,categoryId:apptForm.categoryId,details:apptForm.details,linkedType:id?type:'',linkedId:id,reminders,repeat:apptForm.repeat||'',repeatEnd:apptForm.repeatEnd||'',reminderAcknowledged:old&&old.end===apptForm.end&&old.linkedId===id?(old.reminderAcknowledged||[]):[],status:old?.status==='done'?'done':'pending'};
      const pos=data.appointments.findIndex(a=>a.id===item.id);if(pos<0)data.appointments.push(item);else Object.assign(data.appointments[pos],item);apptForm.open=false;}

    function deleteAppointment(a){if(confirm('Supprimer ce rendez-vous ?'))data.appointments=data.appointments.filter(x=>x.id!==a.id);}
    function addAppointmentCategory(){const name=apptCategoryName.value.trim();if(!name)return;data.appointmentCategories.push({id:uid(),name,color:apptCategoryColor.value});apptCategoryName.value='';}
    function renameAppointmentCategory(c){const name=prompt('Nom de la catégorie',c.name);if(name?.trim())c.name=name.trim();}
    function deleteAppointmentCategory(c){if(!confirm('Supprimer cette catégorie ? Les rendez-vous restent sans catégorie.'))return;data.appointmentCategories=data.appointmentCategories.filter(x=>x.id!==c.id);data.appointments.forEach(a=>{if(a.categoryId===c.id)a.categoryId='';});}
    function dropAppointmentCategory(target){const from=data.appointmentCategories.findIndex(x=>x.id===draggedCategory.value),to=data.appointmentCategories.findIndex(x=>x.id===target.id);draggedCategory.value='';if(from<0||to<0||from===to)return;data.appointmentCategories.splice(to,0,...data.appointmentCategories.splice(from,1));}
    function dropAppointment(date){const a=data.appointments.find(x=>x.id===draggedAppointment.value);draggedAppointment.value='';if(!a)return;const duration=Math.round((new Date(a.end+'T12:00:00')-new Date(a.start+'T12:00:00'))/86400000);a.start=date;a.end=dateAdd(date,duration);a.status='pending';a.reminderAcknowledged=[];}
    const pendingAppointment=computed(()=>data.appointments.find(a=>a.end<today.value&&(a.status==='pending'||a.status==='postpone')));
    const postponeDate=ref(todayStr());
    function confirmAppointment(a,done){
      if(done){
        if(a.status!=='done'&&a.repeat&&!data.appointments.some(x=>x.previousEventId===a.id)){
          const gap=Math.round((new Date(a.end+'T12:00:00')-new Date(a.start+'T12:00:00'))/86400000);
          let next=new Date(a.start+'T12:00:00');
          if(a.repeat==='weekly')next.setDate(next.getDate()+7);
          else if(a.repeat==='monthly')next.setMonth(next.getMonth()+1);
          else if(a.repeat==='daily')next.setDate(next.getDate()+1);
          const nextDate=next.getFullYear()+'-'+String(next.getMonth()+1).padStart(2,'0')+'-'+String(next.getDate()).padStart(2,'0');
          if(!a.repeatEnd || nextDate<=a.repeatEnd)data.appointments.push({...clone(a),id:uid(),previousEventId:a.id,start:nextDate,end:dateAdd(nextDate,gap),status:'pending',reminderAcknowledged:[]});
        }
        a.status='done';
      }else{a.status='postpone';postponeDate.value=dateAdd(today.value,1);}
    }
    function rescheduleAppointment(a){if(!postponeDate.value)return;const duration=Math.round((new Date(a.end+'T12:00:00')-new Date(a.start+'T12:00:00'))/86400000);a.start=postponeDate.value;a.end=dateAdd(a.start,duration);a.status='pending';a.reminderAcknowledged=[];}
    const achievementForm=reactive({open:false,id:'',name:'',description:'',target:1,current:0});
    function openAchievement(a=null){Object.assign(achievementForm,{open:true,id:a?.id||'',name:a?.name||'',description:a?.description||'',target:a?.target||1,current:a?.current||0});}
    function saveAchievement(){if(!achievementForm.name.trim())return;const a={id:achievementForm.id||uid(),name:achievementForm.name.trim(),description:achievementForm.description,target:Math.max(1,Number(achievementForm.target)||1),current:Math.max(0,Number(achievementForm.current)||0)};const old=data.customAchievements.find(x=>x.id===a.id);if(old)Object.assign(old,a);else data.customAchievements.push(a);achievementForm.open=false;}
    function removeAchievement(a){if(confirm('Supprimer ce succès ou objectif ?'))data.customAchievements=data.customAchievements.filter(x=>x.id!==a.id);}
    const sortedHabits=computed(()=>[...data.habits].sort((a,b)=>Number(!!a.malus)-Number(!!b.malus)||a.title.localeCompare(b.title,'fr')));

    const doneScope = ref('personal');
    const doneCutoff = computed(() => { const d = new Date(today.value + 'T12:00:00'); d.setDate(d.getDate()-30); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; });
    const doneRecent = scope => (scope === 'work' ? doneWorkTasks.value : doneTasks.value).filter(t => (t.doneAt || '') >= doneCutoff.value);
    const doneArchive = scope => (scope === 'work' ? doneWorkTasks.value : doneTasks.value).filter(t => (t.doneAt || '') < doneCutoff.value);
    // Attribution hebdomadaire récurrente : 0 dimanche, 1 lundi ... 6 samedi.
    const alterForm=reactive({id:'',name:'',color:'#688d85'});
    const alterTab=ref('planning');
    const alterAssignment=reactive({day:1,alterId:''});
    const alterDayFor=date=>{const day=new Date(date+'T12:00:00').getDay();return data.alters.find(a=>a.id===data.alterDays[String(day)])||null;};
    const currentAlter=computed(()=>alterDayFor(today.value));
    function saveAlter(){const name=alterForm.name.trim();if(!name)return;const existing=data.alters.find(a=>a.id===alterForm.id);if(existing)Object.assign(existing,{name,color:alterForm.color});else data.alters.push({id:uid(),name,color:alterForm.color});Object.assign(alterForm,{id:'',name:'',color:'#688d85'});}
    function editAlter(a){Object.assign(alterForm,{id:a.id,name:a.name,color:a.color||'#688d85'});}
    function removeAlter(a){if(!confirm('Supprimer cet alter et ses affectations ? Les bilans existants seront conservés.'))return;data.alters=data.alters.filter(x=>x.id!==a.id);Object.keys(data.alterDays).forEach(d=>{if(data.alterDays[d]===a.id)delete data.alterDays[d]});data.tasks.forEach(t=>{if(t.alterId===a.id)t.alterId=''});data.projects.forEach(p=>{if(p.alterId===a.id)p.alterId=''});}
    function assignAlterDay(){const day=String(alterAssignment.day);if(alterAssignment.alterId)data.alterDays[day]=alterAssignment.alterId;else delete data.alterDays[day];}
    const alterWeekDays=computed(()=>Array.from({length:7},(_,i)=>{const date=dateAdd(monday(today.value),i);return{date,day:(i+1)%7,alter:alterDayFor(date)}}));
    const alterActivityDraft=reactive({alterId:'',title:'',description:''});
    function addAlterActivity(){if(!alterActivityDraft.title.trim())return;data.alterActivities.push({id:uid(),alterId:alterActivityDraft.alterId,title:alterActivityDraft.title.trim(),description:alterActivityDraft.description.trim()});alterActivityDraft.title='';alterActivityDraft.description='';}
    function removeAlterActivity(a){if(confirm('Supprimer cette idée ?'))data.alterActivities=data.alterActivities.filter(x=>x.id!==a.id);}
    const alterReviewQuestions=computed(()=>data.alterReviewQuestions.map(q=>[q.id,q.label]));
    const alterReviewConfigOpen=ref(false);
    const newAlterReviewQuestion=ref('');
    function addAlterReviewQuestion(){
      const label=newAlterReviewQuestion.value.trim();
      if(!label)return;
      data.alterReviewQuestions.push({id:'custom_'+uid(),label});
      newAlterReviewQuestion.value='';
    }
    function removeAlterReviewQuestion(q){
      if(confirm('Supprimer cette question du formulaire ? Les réponses historiques restent conservées.'))
        data.alterReviewQuestions=data.alterReviewQuestions.filter(x=>x.id!==q.id);
    }
    function moveAlterReviewQuestion(q,delta){
      const i=data.alterReviewQuestions.findIndex(x=>x.id===q.id),j=i+delta;
      if(i<0||j<0||j>=data.alterReviewQuestions.length)return;
      [data.alterReviewQuestions[i],data.alterReviewQuestions[j]]=[data.alterReviewQuestions[j],data.alterReviewQuestions[i]];
    }

    const alterReviewForm=reactive({open:false,date:'',alterId:'',name:'',enjoyed:null,clothes:null,game:null,meal:null,music:null,interaction:null,notes:''});
    // Une seule fiche par journée, même si d'anciennes synchronisations ont produit des doublons.
    const uniqueAlterReviews=computed(()=>{
      const byDate=new Map();
      for(const r of data.alterReviews){if(r?.date && !byDate.has(r.date))byDate.set(r.date,r);}
      return [...byDate.values()].sort((a,b)=>b.date.localeCompare(a.date));
    });
    const alterReviewDismissKey='todo-quest-alter-review-dismissed';
    const alterReviewDismissed=ref((()=>{try{return localStorage.getItem(alterReviewDismissKey)||'';}catch(_){return '';}})());
    const pendingAlterReview=computed(()=>{
      const yesterday=dateAdd(today.value,-1);
      const a=alterDayFor(yesterday);
      return a && alterReviewDismissed.value!==yesterday && !data.alterReviews.some(r=>r.date===yesterday) ? [yesterday,a.id] : null;
    });
    function dismissAlterReview(){
      alterReviewDismissed.value=alterReviewForm.date;
      try{localStorage.setItem(alterReviewDismissKey,alterReviewForm.date);}catch(_){}
      alterReviewForm.open=false;
    }
    function openPendingAlterReview(){
      if(!pendingAlterReview.value||alterReviewForm.open)return;
      const [date,id]=pendingAlterReview.value;
      Object.assign(alterReviewForm,{open:true,date,alterId:id,name:data.alters.find(a=>a.id===id)?.name||'Alter supprimé',...Object.fromEntries(alterReviewQuestions.value.map(([k])=>[k,null])),notes:''});
    }
    function editAlterReview(review){
      if(!review)return;
      Object.assign(alterReviewForm,{open:true,date:review.date,alterId:review.alterId,name:review.name||data.alters.find(a=>a.id===review.alterId)?.name||'Alter',
        ...Object.fromEntries(alterReviewQuestions.value.map(([k])=>[k,review[k]??null])),notes:review.notes||''});
    }
    function saveAlterReview(){
      if(!alterReviewForm.date || alterReviewForm.date>=today.value){notify('Le bilan se remplit à partir du lendemain de la journée');return;}
      const entry={date:alterReviewForm.date,alterId:alterReviewForm.alterId,name:alterReviewForm.name,
        ...Object.fromEntries(alterReviewQuestions.value.map(([k])=>[k,alterReviewForm[k]])),notes:alterReviewForm.notes};
      const existing=data.alterReviews.find(r=>r.date===entry.date);
      if(existing)Object.assign(existing,entry);
      else data.alterReviews.push({id:uid(),...entry});
      // Élimine uniquement les doublons d'une même date, en conservant l'entrée mise à jour.
      const kept=new Set();
      data.alterReviews=data.alterReviews.filter(r=>{
        if(!r.date || !kept.has(r.date)){if(r.date)kept.add(r.date);return true;}
        return false;
      });
      alterReviewForm.open=false;
    }
    const moodForm=reactive({id:'',date:todayStr(),moodIds:[],note:'',score:0,energy:''});
    const MOOD_ENERGY=['Plus du tout','Presque plus','Un peu','Moyen','Ça va','Plein'];
    function moodDayScore(date){const l=data.moodEntries.filter(e=>e.date===date);if(!l.length)return null;return l.reduce((s,e)=>s+Number(e.score||0),0)/l.length;}
    function moodDayEnergy(date){const l=data.moodEntries.filter(e=>e.date===date&&e.energy!==''&&e.energy!=null);return l.length?Math.min(...l.map(e=>Number(e.energy))):null;}
    function moodFaceSvg(score,size){
      if(score==null)return '';const sz=size||26;const sc=Math.max(-5,Math.min(5,Number(score)));
      const col=sc>=3?'#16a34a':sc>=1?'#84cc16':sc>-1?'#eab308':sc>-3?'#f97316':'#e11d48';
      const curve=Math.round(sc*1.6);
      return '<svg viewBox="0 0 32 32" width="'+sz+'" height="'+sz+'" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="'+col+'"/><circle cx="11" cy="13" r="2" fill="#1f2937"/><circle cx="21" cy="13" r="2" fill="#1f2937"/><path d="M10 21 Q16 '+(21+curve)+' 22 21" stroke="#1f2937" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';
    }
    function setMoodDateOffset(n){moodForm.date=dateAdd(today.value,n);}
    const welcomeBackDismissed=ref(localStorage.getItem('tq92-welcome-dismissed')||'');
    const lastActiveDate=computed(()=>{let m='';const t0=today.value;for(const h of data.habits||[]){for(const d of (h.history||[]))if(d<t0&&d>m)m=d;}for(const t of data.tasks||[]){const d=String(t.doneAt||'').slice(0,10);if(d&&d<t0&&d>m)m=d;}return m;});
    const welcomeBackDays=computed(()=>{if(!lastActiveDate.value)return 0;return Math.round((new Date(today.value+'T12:00:00')-new Date(lastActiveDate.value+'T12:00:00'))/864e5);});
    const showWelcomeBack=computed(()=>welcomeBackDays.value>=5&&welcomeBackDismissed.value!==today.value);
    function dismissWelcomeBack(){welcomeBackDismissed.value=today.value;try{localStorage.setItem('tq92-welcome-dismissed',today.value);}catch(e){}}
    const quickSpend=reactive({label:'',amount:''});
    const spentThisMonth=computed(()=>{const m=today.value.slice(0,7);return (data.budgetEntries||[]).filter(e=>String(e.date||'').startsWith(m)&&Number(e.amount)<0).reduce((s,e)=>s-Number(e.amount),0);});
    function addQuickSpend(){const n=Math.abs(Number(String(quickSpend.amount).replace(',','.')));if(!quickSpend.label.trim()||!Number.isFinite(n)||!n)return;const cats=data.budgetCategories||[];const cat=cats.find(c=>/divers|autre/i.test(c))||cats[0]||'Divers';data.budgetEntries.push({id:uid(),date:today.value,label:quickSpend.label.trim(),amount:-n,category:cat});quickSpend.label='';quickSpend.amount='';notify('Dépense ajoutée au budget');}
    const quickAppt=reactive({title:'',date:'',categoryId:''});
    function addQuickAppointment(){const t=quickAppt.title.trim();if(!t)return;openAppointment(null,quickAppt.date||today.value);apptForm.title=t;if(quickAppt.categoryId)apptForm.categoryId=quickAppt.categoryId;if(apptForm.title&&apptForm.start){saveAppointment();}quickAppt.title='';}
    // ===== V93 : pages refaites d'après les maquettes =====
    const showLegacy=ref(false);
    function tq93OnTab(id){showLegacy.value=false;if(id==='inventory')rewardTab95.value='inv';else if(id==='rewards')rewardTab95.value='rewards';if(id==='shopping'){menuTab.value='courses95';view.value='menu';}if(id==='alters')prepAlterReview();}
    function depositAmount(reward,amount){
      if(!reward){notify('Choisis d’abord une récompense favorite (☆)');return false;}
      const maxCents=Math.min(pointsCents(balance.value),pointsCents(rewardRemaining(reward)));
      const c=Math.round(Number(String(amount??'').replace(',','.'))*100);
      if(!Number.isFinite(c)||c<=0){notify('Indique un nombre de points');return false;}
      if(c>maxCents){notify('Maximum '+formatPoints(maxCents/100)+' pts');return false;}
      reward.saved=(pointsCents(reward.saved)+c)/100;notify(formatPoints(c/100)+' pts réservés pour '+reward.name);return true;
    }
    const headerSaveAmount=ref('');
    function headerDeposit(){if(depositAmount(favoriteReward.value,headerSaveAmount.value))headerSaveAmount.value='';}
    const euro=v=>(Number(v)||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
    const shortDate=d=>d?String(d).slice(8,10)+'/'+String(d).slice(5,7):'';
    // Budget
    const budget93Tab=ref('month');
    function monthMoneyFor(m){
      const inM=x=>String(x.date||'').startsWith(m);
      const entries=(data.budgetEntries||[]).filter(inM);
      const income=entries.filter(e=>Number(e.amount)>0).reduce((s,e)=>s+Number(e.amount),0);
      const fixedList=(data.budgetRecurring||[]).filter(r=>r.active!==false&&r.start<=m&&(!r.end||r.end>=m));
      const fixed=fixedList.reduce((s,r)=>s+Math.abs(Number(r.amount)||0),0);
      const spentList=[...entries.filter(e=>Number(e.amount)<0).map(e=>({...e,via:'Carte'})),...(data.budgetSwile||[]).filter(inM).map(e=>({...e,via:'Swile'})),...(data.cashEntries||[]).filter(inM).filter(e=>Number(e.amount)<0).map(e=>({...e,via:'Espèces'}))].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
      const spent=spentList.reduce((s,e)=>s+Math.abs(Number(e.amount)||0),0);
      return {month:m,income,fixed,fixedList,spent,spentList,left:income-fixed-spent};
    }
    const monthMoney=computed(()=>monthMoneyFor(today.value.slice(0,7)));
    const fixedGroups=computed(()=>{const m=monthMoney.value;const names=[...new Set(m.fixedList.map(r=>r.category||'Sans catégorie'))];return names.map(name=>{const items=m.fixedList.filter(r=>(r.category||'Sans catégorie')===name);return {name,items,total:items.reduce((s,r)=>s+Math.abs(Number(r.amount)||0),0)};});});
    const budgetHistory=computed(()=>{const out=[];const d=new Date(today.value.slice(0,7)+'-15T12:00:00');for(let i=0;i<6;i++){const m=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');out.push(monthMoneyFor(m));d.setMonth(d.getMonth()-1);}return out;});
    const spend93=reactive({amount:'',label:'',via:'Carte',category:''});
    function addSpend93(){const n=Math.abs(Number(String(spend93.amount).replace(',','.')));if(!Number.isFinite(n)||!n){notify('Indique un montant');return;}const label=spend93.label.trim()||'Dépense';const cats=data.budgetCategories||[];const cat=spend93.category||cats.find(c=>/divers|autre/i.test(c))||cats[0]||'Divers';const e={id:uid(),date:today.value,label,amount:-n,category:cat};if(spend93.via==='Swile')data.budgetSwile.push(e);else if(spend93.via==='Espèces')data.cashEntries.push(e);else data.budgetEntries.push(e);spend93.amount='';spend93.label='';notify('Dépense ajoutée');}
    const fixed93=reactive({label:'',amount:'',category:''});
    function addFixed93(){const n=Math.abs(Number(String(fixed93.amount).replace(',','.')));if(!fixed93.label.trim()||!Number.isFinite(n)||!n){notify('Nom et montant obligatoires');return;}data.budgetRecurring.push({id:uid(),label:fixed93.label.trim(),amount:-n,category:fixed93.category||(data.budgetCategories||[])[0]||'Divers',start:today.value.slice(0,7),end:'',active:true});fixed93.label='';fixed93.amount='';notify('Charge fixe ajoutée');}
    // Accueil
    const overdueTasks=computed(()=>(data.tasks||[]).filter(t=>t.status!=='done'&&t.scope!=='work'&&t.due&&t.due<today.value));
    function postponeOverdueToWeekend(){const list=overdueTasks.value;if(!list.length)return;const d=new Date(today.value+'T12:00:00');const add=(6-d.getDay()+7)%7||7;const sat=dateAdd(today.value,add);if(!confirm('Déplacer l’échéance de '+list.length+' tâche(s) en retard au samedi '+formatDate(sat)+' ?'))return;list.forEach(t=>{t.due=sat;if(t.startDate&&t.startDate>sat)t.startDate=sat;});dismissWelcomeBack();notify(list.length+' tâche(s) reportée(s) au '+formatDate(sat));}
    const MOOD_FACES=[{v:-4,l:'Mal'},{v:-2,l:'Bof'},{v:0,l:'Ok'},{v:2,l:'Bien'},{v:4,l:'Top'}];
    const todayMoodEntry=computed(()=>data.moodEntries.find(e=>e.date===today.value)||null);
    function quickMoodSet(field,value,date){const d=date||today.value;let e=data.moodEntries.find(x=>x.date===d);if(!e){e={id:uid(),date:d,moodIds:[],moodId:'',moodName:'',moodColor:'#999',note:'',score:0,answers:{},energy:''};data.moodEntries.push(e);}e[field]=value;}
    const homeHabits=computed(()=>sortedHabits.value.filter(h=>!h.malus&&!habitIsFinished(h)&&(habitDueOn(h,today.value)||habitDoneToday(h)||habitLateDays(h)>0)));
    const homeTasks=computed(()=>dayOverview.value.tasks||[]);
    function toggleHomeTask(t){setStatus(t,t.status==='done'?'todo':'done');}
    function toggleHomeHabit(h){if(habitDoneToday(h))undoHabit(h);else completeHabit(h);}
    // Notes
    const notesTypeFilter=ref('*');
    const notes93=computed(()=>(data.randomNotes||[]).filter(n=>!n.archived));
    const notesTypeCounts=computed(()=>{const m={};for(const n of notes93.value){const k=n.type||'';m[k]=(m[k]||0)+1;}return m;});
    const notes93Visible=computed(()=>notes93.value.filter(n=>notesTypeFilter.value==='*'||(n.type||'')===notesTypeFilter.value));
    const textSel=ref(''),textEdit=ref(false),textShowArchived=ref(false);
    const texts93=computed(()=>(data.textareas||[]).filter(n=>!!n.archived===textShowArchived.value));
    const textCurrent=computed(()=>(data.textareas||[]).find(n=>n.id===textSel.value)||texts93.value[0]||null);
    function newText93(){addTextarea();const n=data.textareas[data.textareas.length-1];if(n){textSel.value=n.id;textEdit.value=true;textShowArchived.value=false;}}
    const listSel=ref(''),listShowArchived=ref(false),listNewItem=ref('');
    const lists93=computed(()=>(data.usualLists||[]).filter(l=>!!l.archived===listShowArchived.value));
    const listCurrent=computed(()=>(data.usualLists||[]).find(l=>l.id===listSel.value)||lists93.value[0]||null);
    function newList93(){addUsualList();const l=data.usualLists[data.usualLists.length-1];if(l){listSel.value=l.id;listShowArchived.value=false;}}
    function addListItem93(){const l=listCurrent.value;const name=listNewItem.value.trim();if(!l||!name)return;l.items.push({id:uid(),name,done:false,doneAt:''});listNewItem.value='';}
    function renameList93(){const l=listCurrent.value;if(!l)return;const n=prompt('Nom de la liste :',l.title||'');if(n&&n.trim())l.title=n.trim();}
    // Repas
    function fillMealGaps(){const dishes=data.dishes||[];if(!dishes.length){notify('Ajoute d’abord des plats');return;}let n=0;for(const day of menuWeekDays.value){for(const kind of ['lunch','dinner']){const s=mealSlot(day.date,kind);if(s.name||s.dishId)continue;const d=dishes[Math.floor(Math.random()*dishes.length)];setMeal(day.date,kind,'dishId',d.id);setMeal(day.date,kind,'name','');n++;}}notify(n?n+' repas proposés au hasard (modifiables)':'Aucun trou dans la semaine');}
    const dishSel=ref(''),dishIngSearch=ref('');
    const dishGroups93=computed(()=>dishCategoryList.value.map(name=>({name,items:(data.dishes||[]).filter(d=>dishCats(d).includes(name)).sort((a,b)=>a.name.localeCompare(b.name,'fr'))})).filter(g=>g.items.length));
    const dishIngMatches=computed(()=>{const q=dishIngSearch.value.trim().toLocaleLowerCase();if(!q)return [];return data.ingredients.filter(i=>i.name.toLocaleLowerCase().includes(q)&&!dishDraft.ingredientIds.includes(i.id)).slice(0,8);});
    function createIngredientFromSearch(){const name=dishIngSearch.value.trim();if(!name)return;let i=data.ingredients.find(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase());if(!i){i={id:uid(),name,category:'Sans catégorie',owned:false,location:''};data.ingredients.push(i);}if(!dishDraft.ingredientIds.includes(i.id))dishDraft.ingredientIds.push(i.id);dishIngSearch.value='';}
    const ingGroups93=computed(()=>ingredientCategoryList.value.map(name=>({name,items:data.ingredients.filter(i=>normalizeIngredientCategory(i)===name).sort((a,b)=>a.name.localeCompare(b.name,'fr'))})).filter(g=>g.items.length));
    // Courses
    function shoppingGroupTotal(g){return g.items.reduce((s,x)=>s+(Number(x.estimatedPrice)||0),0);}
    // Récompenses
    const rewardCat93=ref('*');
    const REWARD_ICONS=[[/rpg|jdr|d[ée]s/i,'🎲'],[/achat|shop/i,'🛍️'],[/nourri|food|resto|bouffe/i,'🍝'],[/jeu|game|vid/i,'🎮'],[/ddl|livre|lecture|book|manga/i,'📚'],[/sortie|voyage/i,'✈️']];
    function rewardIcon(cat){for(const [re,ic] of REWARD_ICONS)if(re.test(cat||''))return ic;return '🎁';}
    function rewardCatColor(cat){const c=(data.rewardCategories||[]).find(x=>(x.name||x)===cat);return (c&&c.color)||catColor(cat);}
    const rewardCatNames=computed(()=>(data.rewardCategories||[]).map(c=>c.name||c));
    const rewards93=computed(()=>[...data.rewards].filter(r=>rewardCat93.value==='*'||(r.category||'')===rewardCat93.value).sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||(Number(b.saved)||0)/Math.max(1,b.cost)-(Number(a.saved)||0)/Math.max(1,a.cost)));
    function rewardPct(r){return Math.min(100,Math.round((Number(r.saved)||0)/Math.max(1,Number(r.cost)||1)*100));}
    // Humeur
    const moodMonth93=ref('');
    const moodMonthDays=computed(()=>{const m=moodMonth93.value||today.value.slice(0,7);const first=m+'-01';const d0=new Date(first+'T12:00:00');const shift=(d0.getDay()+6)%7;const n=new Date(d0.getFullYear(),d0.getMonth()+1,0).getDate();return {m,title:d0.toLocaleDateString('fr-FR',{month:'long',year:'numeric'}),cells:[...Array(shift).fill(null),...Array.from({length:n},(_,i)=>m+'-'+String(i+1).padStart(2,'0'))]};});
    function moveMoodMonth(k){const d=new Date((moodMonth93.value||today.value.slice(0,7))+'-15T12:00:00');d.setMonth(d.getMonth()+k);moodMonth93.value=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
    function pickMoodDay(date){if(!date||date>today.value)return;const e=data.moodEntries.find(x=>x.date===date);if(e)editMoodEntry(e);else Object.assign(moodForm,{id:'',date,moodIds:[],note:'',score:0,energy:''});}
    // Agenda
    const agendaMonth93=ref('');
    const agendaGrid=computed(()=>{const m=agendaMonth93.value||today.value.slice(0,7);const first=m+'-01';const d0=new Date(first+'T12:00:00');const shift=(d0.getDay()+6)%7;const n=new Date(d0.getFullYear(),d0.getMonth()+1,0).getDate();return {m,title:d0.toLocaleDateString('fr-FR',{month:'long',year:'numeric'}),cells:[...Array(shift).fill(null),...Array.from({length:n},(_,i)=>m+'-'+String(i+1).padStart(2,'0'))]};});
    function moveAgendaMonth(k){const d=new Date((agendaMonth93.value||today.value.slice(0,7))+'-15T12:00:00');d.setMonth(d.getMonth()+k);agendaMonth93.value=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
    function apptsOnDay(date){return (data.appointments||[]).filter(a=>a.start<=date&&(a.end||a.start)>=date);}
    function apptColor(a){return (data.appointmentCategories||[]).find(c=>c.id===a.categoryId)?.color||'#64748b';}
    function addApptCategory93(){const name=(prompt('Nom de la catégorie :')||'').trim();if(!name)return;const cols=['#7c3aed','#ea580c','#2563eb','#16a34a','#0f766e','#db2777','#64748b'];data.appointmentCategories.push({id:uid(),name,color:cols[data.appointmentCategories.length%cols.length]});}
    // Sport
    const sport93=reactive({kind:'game',minutes:20});
    const SPORT93=[{k:'game',l:'💃 Just Dance'},{k:'walk',l:'🚶 Balade'},{k:'short',l:'🤸 Exercices'},{k:'other',l:'🏃 Autre'}];
    function logSport93(){const m=Math.max(1,Number(sport93.minutes)||0);const kind=sport93.kind==='other'?'short':sport93.kind;const points=Number(data.sportPoints[kind])||0;const name=SPORT93.find(x=>x.k===sport93.kind).l.slice(2).trim();data.sportSessions.push({id:uid(),date:today.value,createdAt:new Date().toISOString(),kind,name,exerciseIds:[],steps:null,feedback:{effort:'ok',discomfort:false,liked:true},minutes:m,points});notify('Activité enregistrée : +'+points+' points');}
    const sportWeek93=computed(()=>{const mon=monday(today.value);const l=(data.sportSessions||[]).filter(s=>s.date>=mon);return {n:l.length,pts:l.reduce((s,x)=>s+(Number(x.points)||0),0)};});
    const weightSpark=computed(()=>{const l=[...(data.weightEntries||[])].sort((a,b)=>a.date.localeCompare(b.date)).slice(-12);if(l.length<2)return '';const vals=l.map(x=>Number(x.weight));const t=Number(data.weightSettings?.target)||Math.min(...vals);const lo=Math.min(t,...vals)-1,hi=Math.max(...vals)+1;const y=v=>(100-(v-lo)/(hi-lo)*100).toFixed(1);const pts=l.map((x,i)=>(i/(l.length-1)*400).toFixed(1)+','+y(Number(x.weight))).join(' ');return {pts,ty:y(t)};});
    const fitQuestUrl=IS_MOBILE?'../../fitquest/index.html':'../fitquest/index.html';
    // Alters
    function prepAlterReview(date){const d=date||dateAdd(today.value,-1);const r=(data.alterReviews||[]).find(x=>x.date===d);const a=r?data.alters.find(x=>x.id===r.alterId):alterDayFor(d);Object.assign(alterReviewForm,{date:d,alterId:a?.id||'',name:a?.name||r?.name||'',notes:r?.notes||''});for(const [k] of alterReviewQuestions.value)alterReviewForm[k]=r?r[k]??null:null;}
    function setReviewAlter(id){const a=data.alters.find(x=>x.id===id);alterReviewForm.alterId=id;alterReviewForm.name=a?.name||'';}
    const lastAlterReviews=computed(()=>[...(data.alterReviews||[])].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8));
    function alterReviewScore(r){const qs=alterReviewQuestions.value;return qs.filter(([k])=>r[k]===true||r[k]==='oui'||r[k]==='yes').length+'/'+qs.length;}
    function alterColor(id){return data.alters.find(a=>a.id===id)?.color||'#94a3b8';}
    /* ================= V94 : corrections après les tests d’Avel ================= */
    // Humeur : cuillères notées comme des étoiles (0 à 4)
    function spoonsNext94(cur,i){const c=cur===''||cur==null?-1:Number(cur);return c===i?i-1:i;}
    function spoonOn94(cur,i){return cur!==''&&cur!=null&&Number(cur)>=i;}
    const SPOON94='<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="7" rx="4.6" ry="5.6"/><rect x="10.9" y="12" width="2.2" height="10" rx="1.1"/></svg>';
    function spoonsHtml94(n){n=Number(n);if(!Number.isFinite(n)||n<0)return '';if(n===0)return '<i class="q-sp0">0</i>';return Array.from({length:n},()=>SPOON94).join('');}
    function homeSpoon94(i){const e=todayMoodEntry.value;quickMoodSet('energy',spoonsNext94(e?e.energy:'',i));}
    function formSpoon94(i){moodForm.energy=spoonsNext94(moodForm.energy,i);}

    // Budget : catégorie, modifier et supprimer dépenses et charges fixes
    const spendSrc94=via=>via==='Swile'?'budgetSwile':via==='Espèces'?'cashEntries':'budgetEntries';
    const spend94Edit=reactive({id:'',via:'Carte',origVia:'Carte',label:'',amount:'',category:'',date:''});
    function editSpend94(e){Object.assign(spend94Edit,{id:e.id,via:e.via,origVia:e.via,label:e.label||'',amount:Math.abs(Number(e.amount)||0),category:e.category||'',date:e.date||today.value});}
    function saveSpend94(){
      const k=spendSrc94(spend94Edit.origVia),list=data[k]||[],i=list.findIndex(x=>x.id===spend94Edit.id);
      if(i<0){spend94Edit.id='';return;}
      const n=Math.abs(Number(String(spend94Edit.amount).replace(',','.')));if(!Number.isFinite(n)||!n){notify('Montant invalide');return;}
      const item={...list[i],label:spend94Edit.label.trim()||'Dépense',amount:-n,category:spend94Edit.category||list[i].category||'',date:spend94Edit.date||list[i].date};
      const k2=spendSrc94(spend94Edit.via);
      if(k2===k)list.splice(i,1,item);else{list.splice(i,1);data[k2].push(item);}
      spend94Edit.id='';notify('Dépense modifiée');
    }
    function deleteSpend94(e){if(!confirm('Supprimer la dépense « '+(e.label||'Dépense')+' » ?'))return;const k=spendSrc94(e.via);data[k]=(data[k]||[]).filter(x=>x.id!==e.id);if(spend94Edit.id===e.id)spend94Edit.id='';notify('Dépense supprimée');}
    const fixed94Edit=reactive({id:'',label:'',amount:'',category:'',end:''});
    function editFixed94(r){Object.assign(fixed94Edit,{id:r.id,label:r.label||'',amount:Math.abs(Number(r.amount)||0),category:r.category||'',end:r.end||''});}
    function saveFixed94(){
      const r=data.budgetRecurring.find(x=>x.id===fixed94Edit.id);if(!r){fixed94Edit.id='';return;}
      const n=Math.abs(Number(String(fixed94Edit.amount).replace(',','.')));if(!fixed94Edit.label.trim()||!Number.isFinite(n)||!n){notify('Nom et montant obligatoires');return;}
      Object.assign(r,{label:fixed94Edit.label.trim(),amount:-n,category:fixed94Edit.category||r.category,end:fixed94Edit.end||''});fixed94Edit.id='';notify('Charge fixe modifiée');
    }
    function deleteFixed94(r){if(!confirm('Supprimer la charge « '+r.label+' » ? Pour l’arrêter sans toucher aux mois passés, mets plutôt une date de fin.'))return;data.budgetRecurring=data.budgetRecurring.filter(x=>x.id!==r.id);if(fixed94Edit.id===r.id)fixed94Edit.id='';notify('Charge fixe supprimée');}

    // Habitudes : compteur modifiable même après validation (les points suivent)
    function habitQty94(h,delta){
      const q=habitQuantity(h);if(!q)return;
      setHabitQuantity(h,'done',Math.max(0,Math.min(q.max,q.done+delta)));
      if(habitDoneToday(h)&&h.pointAwards){
        delete h.pointAwards[today.value];
        const base=habitAwards(h).find(a=>a.date===today.value)?.points??0;
        const nq=habitQuantity(h);
        h.pointAwards[today.value]=Math.round((base+nq.done*Math.max(0,Number(h.quantityBonus)||0))*100)/100;
      }
    }
    function habitBlocked94(h){return (h.startDate||h.createdAt||today.value)>today.value?'commence le '+formatDate(h.startDate||h.createdAt):(h.pausedUntil&&h.pausedUntil>=today.value?'en pause':'');}

    // Tâches : nom du projet
    function projectName94(t){return t.projectId?(data.projects.find(p=>p.id===t.projectId)?.name||''):'';}

    // Notes au pif : choisir ou créer un type
    function pickNoteType94(ev,prev=''){
      let v=ev.target.value;
      if(v==='__new'){const n=String(prompt('Nom du nouveau type :','')||'').trim().slice(0,60);if(n){if(!data.randomNoteTypes.includes(n))data.randomNoteTypes.push(n);v=n;}else v=prev;}
      ev.target.value=v;return v;
    }

    // Repas : plats faisables, alerte si un ingrédient manque
    function dishMissing94(d){return dishIngredients(d).filter(i=>!i.owned);}
    function dishByName94(name){const n=String(name||'').trim().toLocaleLowerCase();return n?data.dishes.find(d=>String(d.name||'').trim().toLocaleLowerCase()===n):null;}
    function addMissingToShopping94(list){let n=0;for(const i of list){if(!data.shoppingItems.some(s=>s.ingredientId===i.id&&!s.checked)){addIngredientToShopping(i);n++;}}return n;}
    function pickMeal94(date,kind,ev){
      const value=ev.target.value,prev=mealSlot(date,kind).name||dishName(mealSlot(date,kind).dishId)||'';
      const d=dishByName94(value),miss=d?dishMissing94(d):[];
      if(miss.length){
        if(!confirm('« '+d.name+' » n’est pas faisable avec ce que tu as : il manque '+miss.map(i=>i.name).join(', ')+'.\n\nOK = je le garde et ces ingrédients vont dans la liste de courses.\nAnnuler = je me suis trompé.')){ev.target.value=prev;return;}
        const n=addMissingToShopping94(miss);if(n)notify(n+' ingrédient(s) ajouté(s) aux courses');
      }
      updateSimpleMeal(date,kind,value);
    }
    function fillMealGaps94(){
      const dishes=data.dishes||[];if(!dishes.length){notify('Ajoute d’abord des plats');return;}
      const gaps=[];for(const day of menuWeekDays.value)for(const kind of ['lunch','dinner']){const s=mealSlot(day.date,kind);if(!s.name&&!s.dishId)gaps.push([day.date,kind]);}
      if(!gaps.length){notify('Aucun trou dans la semaine');return;}
      const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
      const possible=shuffle(dishes.filter(d=>!dishMissing94(d).length)),other=shuffle(dishes.filter(d=>dishMissing94(d).length));
      const put=(g,d)=>{setMeal(g[0],g[1],'dishId','');setMeal(g[0],g[1],'name',d.name);};
      let k=0;for(;k<gaps.length&&k<possible.length;k++)put(gaps[k],possible[k]);
      const left=gaps.length-k;let extra=0,added=0;
      if(left>0&&other.length&&confirm((k?k+' repas faisables placés. ':'Aucun plat faisable avec ce que tu as. ')+'Il reste '+left+' trou(s).\n\nOK = les compléter avec des plats où il manque des ingrédients (ils iront dans la liste de courses).\nAnnuler = laisser ces trous vides.')){
        for(let j=0;j<left;j++){const d=other[j%other.length];put(gaps[k+j],d);added+=addMissingToShopping94(dishMissing94(d));extra++;}
      }
      notify((k?k+' plat(s) faisable(s)':'')+(k&&extra?' + ':'')+(extra?extra+' à compléter ('+added+' ingrédient(s) en courses)':'')+(!k&&!extra?'Rien de placé':''));
    }

    // Repas : réglages (catégories, temps, difficultés, rayons, endroits)
    const OPT94=[
      {k:'dishCat',l:'Catégories de plats'},{k:'dishTime',l:'Temps de préparation'},{k:'dishDiff',l:'Difficultés'},
      {k:'ingCat',l:'Rayons (catégories d’ingrédients)'},{k:'ingLoc',l:'Endroits à la maison'}];
    const optNew94=reactive({dishCat:'',dishTime:'',dishDiff:'',ingCat:'',ingLoc:''});
    function optItems94(k){
      if(k==='dishCat')return dishCategoryList.value.filter(c=>c!=='Sans catégorie');
      if(k==='dishTime')return data.dishTimes;if(k==='dishDiff')return data.dishDifficulties;
      if(k==='ingCat')return ingredientCategoryList.value.filter(c=>c!=='Sans catégorie');
      return ingredientLocationList.value;
    }
    function optCount94(k,v){
      if(k==='dishCat')return data.dishes.filter(d=>dishCats(d).includes(v)).length;
      if(k==='dishTime')return data.dishes.filter(d=>d.time===v).length;if(k==='dishDiff')return data.dishes.filter(d=>d.difficulty===v).length;
      if(k==='ingCat')return data.ingredients.filter(i=>normalizeIngredientCategory(i)===v).length;
      return data.ingredients.filter(i=>i.location===v).length;
    }
    function optAdd94(k){
      const n=String(optNew94[k]||'').trim();optNew94[k]='';if(!n)return;
      if(optItems94(k).some(x=>x.toLocaleLowerCase()===n.toLocaleLowerCase())){notify('Existe déjà');return;}
      if(k==='dishCat')data.dishCategories.push(n);else if(k==='dishTime')data.dishTimes.push(n);else if(k==='dishDiff')data.dishDifficulties.push(n);
      else if(k==='ingCat')data.ingredientCategories.push(n);else data.ingredientLocations.push(n);
    }
    function optRename94(k,v){
      if(k==='dishCat')return renameDishCategory(v);if(k==='ingCat')return renameIngredientCategory(v);
      const n=String(prompt('Nouveau nom :',v)||'').trim();if(!n||n===v)return;
      if(optItems94(k).includes(n)){notify('Existe déjà');return;}
      const [list,field,arr]=k==='dishTime'?['dishTimes','time',data.dishes]:k==='dishDiff'?['dishDifficulties','difficulty',data.dishes]:['ingredientLocations','location',data.ingredients];
      const i=data[list].indexOf(v);if(i>=0)data[list].splice(i,1,n);else data[list].push(n);
      arr.forEach(x=>{if(x[field]===v)x[field]=n;});
    }
    function optDelete94(k,v){
      if(k==='dishCat')return deleteDishCategory(v);if(k==='ingCat')return deleteIngredientCategory(v);
      if(!confirm('Supprimer « '+v+' » ? Les éléments concernés le perdent simplement.'))return;
      const [list,field,arr]=k==='dishTime'?['dishTimes','time',data.dishes]:k==='dishDiff'?['dishDifficulties','difficulty',data.dishes]:['ingredientLocations','location',data.ingredients];
      data[list]=data[list].filter(x=>x!==v);arr.forEach(x=>{if(x[field]===v)x[field]='';});
    }
    function optSort94(k){
      const sorted=[...optItems94(k)].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
      const list=k==='dishCat'?'dishCategories':k==='dishTime'?'dishTimes':k==='dishDiff'?'dishDifficulties':k==='ingCat'?'ingredientCategories':'ingredientLocations';
      data[list]=k==='dishCat'?['Sans catégorie',...sorted].filter((x,i,a)=>a.indexOf(x)===i&&(x!=='Sans catégorie'||(data.dishCategories||[]).includes('Sans catégorie'))):sorted;
      notify('Trié de A à Z');
    }
    // Ingrédients : modifier sur place
    const ing94Edit=reactive({id:'',name:'',category:'',location:''});
    function editIng94(i){Object.assign(ing94Edit,{id:i.id,name:i.name,category:normalizeIngredientCategory(i),location:i.location||''});}
    function saveIng94(){
      const i=data.ingredients.find(x=>x.id===ing94Edit.id);if(!i){ing94Edit.id='';return;}
      const name=ing94Edit.name.trim();if(!name){notify('Nom obligatoire');return;}
      if(data.ingredients.some(x=>x.id!==i.id&&x.name.toLocaleLowerCase()===name.toLocaleLowerCase())){notify('Nom déjà utilisé');return;}
      i.name=name;i.category=ing94Edit.category;i.location=ing94Edit.location;
      data.shoppingItems.filter(s=>s.ingredientId===i.id).forEach(s=>{s.name=name;s.category=ing94Edit.category;});
      ing94Edit.id='';
    }
    function deleteIng94(i){
      const used=data.dishes.filter(d=>(d.ingredientIds||[]).includes(i.id)).length;
      if(!confirm('Supprimer l’ingrédient « '+i.name+' » ?'+(used?' Il sera retiré de '+used+' plat(s).':'')))return;
      data.dishes.forEach(d=>{if(Array.isArray(d.ingredientIds))d.ingredientIds=d.ingredientIds.filter(x=>x!==i.id);});
      data.ingredients=data.ingredients.filter(x=>x.id!==i.id);ing94Edit.id='';
    }
    function setDishCat94(d,v){setDishCats(d,v?[v]:[]);}

    // Courses : terminer fait vraiment quelque chose
    const lastShop94=ref(null);
    function finishShopping94(){
      const checked=data.shoppingItems.filter(i=>i.checked);
      if(!checked.length){notify('Coche d’abord ce que tu as acheté');return;}
      checked.forEach(i=>{if(i.finalPrice===null||i.finalPrice===undefined||i.finalPrice==='')i.finalPrice=Number(i.estimatedPrice)||0;});
      const total=Math.round(checked.reduce((s,i)=>s+(Number(i.finalPrice)||0),0)*100)/100;
      if(!confirm('Terminer les courses ?\n'+checked.length+' article(s) acheté(s), '+euro(total)+'.\nIls sortent de la liste et vont dans l’historique.'))return;
      data.shoppingSessions.unshift({id:uid(),date:new Date().toISOString(),items:clone(checked),total});
      data.shoppingItems=data.shoppingItems.filter(i=>!i.checked);
      lastShop94.value={n:checked.length,total,added:false};
    }
    function shopToBudget94(){
      const s=lastShop94.value;if(!s||s.added)return;
      const cats=data.budgetCategories||[];const cat=cats.find(c=>/aliment|course/i.test(c))||cats[0]||'Divers';
      data.budgetEntries.push({id:uid(),date:today.value,label:'Courses',amount:-Math.abs(s.total),category:cat});
      s.added=true;notify('Ajouté aux dépenses du mois');
    }

    // Alters : changer le jour directement
    function setAlterDay94(day,id){const k=String(day);const next={...data.alterDays};if(id)next[k]=id;else delete next[k];data.alterDays=next;notify('Journée mise à jour');}

    // RP : géré dans To Do Quest, repris par Vacances Quest
    const RP94_STATUSES=[['a_repondre','À moi de répondre'],['relancer','À relancer'],['en_cours','En cours'],['relance','Relancé'],['pause','En pause'],['termine','Terminé'],['abandonne','Abandonné']];
    const RP94_LABEL=Object.fromEntries(RP94_STATUSES);
    const RP94_VIEWS=[['actifs','Actifs',['a_repondre','relancer','en_cours','relance']],['a_repondre','À moi',['a_repondre']],['relancer','À relancer',['relancer']],['en_cours','En cours / relancés',['en_cours','relance']],['pause','En pause',['pause']],['termine','Terminés',['termine']],['abandonne','Abandonnés',['abandonne']],['tous','Tous',RP94_STATUSES.map(x=>x[0])],['ancien','Anciens forums',null]];
    function rpStatus94(r){
      const s=RP94_LABEL[r.status]?r.status:(r.archived?'termine':'en_cours'),day=today.value;
      if(s==='en_cours'&&r.lastReply&&dayDiff(r.lastReply,day)>=30)return 'relancer';
      if(s==='relance'&&dayDiff(r.relanceAt||r.lastReply||day,day)>=60)return 'abandonne';
      return s;
    }
    const rpView94=ref('actifs'),rpEdit94=ref('');
    const rpMetaFind94=(list,name)=>{const n=String(name||'').trim().toLowerCase();return n?((data.rpMeta||{})[list]||[]).find(x=>String(x.name).trim().toLowerCase()===n):null;};
    const rpIsOld94=r=>!!rpMetaFind94('forums',r.forum)?.old;
    function rpListFor94(v){
      const rank=Object.fromEntries(RP94_STATUSES.map((x,i)=>[x[0],i]));
      const key=r=>(r.event&&r.deadline?'0'+r.deadline:'1')+rank[rpStatus94(r)]+(r.lastReply||'0000');
      const def=RP94_VIEWS.find(x=>x[0]===v)||RP94_VIEWS[0];
      return (data.rp||[]).filter(r=>v==='ancien'?rpIsOld94(r):v==='tous'?true:(!rpIsOld94(r)&&def[2].includes(rpStatus94(r)))).sort((a,b)=>key(a).localeCompare(key(b)));
    }
    const rpList94=computed(()=>rpListFor94(rpView94.value));
    const rpPartners94=r=>String(r.partners||'').split(',').map(x=>x.trim()).filter(Boolean);
    const rpForm94=reactive({subject:'',url:'',partners:'',character:'',forum:'',status:'en_cours',lastReply:'',event:false,deadline:'',notes:''});
    function rpOpen94(r){rpEdit94.value=r?r.id:'new';Object.assign(rpForm94,{subject:r?.subject||'',url:r?.url||'',partners:r?.partners||'',character:r?.character||'',forum:r?.forum||'',status:r?.status&&RP94_LABEL[r.status]?r.status:'en_cours',lastReply:r?.lastReply||'',event:!!r?.event,deadline:r?.deadline||'',notes:r?.notes||''});}
    function rpTogglePartner94(name){const l=rpPartners94(rpForm94);rpForm94.partners=(l.includes(name)?l.filter(x=>x!==name):[...l,name]).join(', ');}
    function rpSave94(){
      const f={...rpForm94,subject:rpForm94.subject.trim(),partners:rpPartners94(rpForm94).join(', ')};
      if(!f.subject){notify('Nom du sujet obligatoire');return;}
      if(!Array.isArray(data.rp))data.rp=[];
      if(rpEdit94.value&&rpEdit94.value!=='new'){const r=data.rp.find(x=>x.id===rpEdit94.value);if(r)Object.assign(r,f);}
      else data.rp.push({id:uid(),...f,archived:false,createdAt:today.value});
      rpEdit94.value='';notify('Sujet enregistré');
    }
    function rpReplied94(r){r.lastReply=today.value;r.status='en_cours';r.archived=false;notify('Réponse notée');}
    function rpSetStatus94(r,s){if(!RP94_LABEL[s])return;r.status=s;r.archived=false;if(s==='relance')r.relanceAt=today.value;if(s==='en_cours'&&r.lastReply&&dayDiff(r.lastReply,today.value)>=30)r.lastReply=today.value;}
    function rpDelete94(r){if(!confirm('Supprimer le sujet « '+r.subject+' » ?'))return;data.rp=data.rp.filter(x=>x.id!==r.id);if(rpEdit94.value===r.id)rpEdit94.value='';}
    function rpSince94(r){if(!r.lastReply)return 'Pas encore de réponse';const n=dayDiff(r.lastReply,today.value);return n<=0?'Ma dernière réponse : aujourd’hui':'Ma dernière réponse : il y a '+n+' j';}
    function rpDeadline94(r){if(!r.event||!r.deadline||['termine','abandonne'].includes(rpStatus94(r)))return null;const n=dayDiff(today.value,r.deadline);return {late:n<0,soon:n>=0&&n<=3,t:n<0?'Limite dépassée':n===0?'Limite aujourd’hui':'Limite J-'+n};}
    const RP94_META=[['characters','🎭 Mes persos','Nom du perso'],['partners','👥 Persos avec qui je RP','Nom du perso partenaire'],['forums','🏛️ Forums','Nom du forum']];
    const rpMetaEdit94=reactive({list:'',id:'',name:'',color:'#7c3aed',avatar:'',url:'',old:false});
    function rpMetaOpen94(list,x){Object.assign(rpMetaEdit94,{list,id:x?.id||'',name:x?.name||'',color:x?.color||'#7c3aed',avatar:x?.avatar||'',url:x?.url||'',old:!!x?.old});}
    function rpMetaSave94(){
      const m=rpMetaEdit94,name=m.name.trim();if(!name){notify('Nom obligatoire');return;}
      if(!data.rpMeta||typeof data.rpMeta!=='object')data.rpMeta={characters:[],partners:[],forums:[]};
      const list=data.rpMeta[m.list]||(data.rpMeta[m.list]=[]);
      const f={name,color:/^#[0-9a-fA-F]{6}$/.test(m.color)?m.color:'',avatar:m.avatar.trim()};if(m.list==='forums'){f.url=m.url.trim();f.old=!!m.old;}
      const x=m.id&&list.find(y=>y.id===m.id);
      if(x){const before=x.name;Object.assign(x,f);if(before!==name){const field=m.list==='characters'?'character':m.list==='forums'?'forum':'';(data.rp||[]).forEach(r=>{if(field&&r[field]===before)r[field]=name;if(m.list==='partners')r.partners=rpPartners94(r).map(p=>p===before?name:p).join(', ');});}}
      else list.push({id:uid(),...f});
      m.list='';notify('Enregistré');
    }
    function rpMetaDelete94(list,x){if(!confirm('Supprimer « '+x.name+' » ? Les sujets gardent le nom.'))return;data.rpMeta[list]=data.rpMeta[list].filter(y=>y.id!==x.id);}
    function rpMetaOld94(x){x.old=!x.old;notify(x.old?'Rangé dans les anciens forums':'Forum réactivé');}
    function rpAvatar94(list,name){return rpMetaFind94(list,name)||{name};}
    /* ================= fin V94 ================= */
    /* ================= V95 ================= */
    // Accueil : tâches du jour ou toutes
    const homeTaskTab95=ref('today');
    const homeTaskList95=computed(()=>homeTaskTab95.value==='all'?activeTasks.value.filter(t=>t.status!=='done'):homeTasks.value);

    // Repas : retirer un plat, propositions au hasard plus malines (à valider)
    function clearMeal95(date,kind){updateSimpleMeal(date,kind,'');}
    function slotDish95(date,kind){const s=mealSlot(date,kind);return s.dishId?data.dishes.find(d=>d.id===s.dishId):dishByName94(s.name);}
    const mealProposal95=ref([]);
    function mealContext95(skip){
      const ings=new Map(),cats=new Map(),uses=new Map();
      const add=d=>{if(!d)return;uses.set(d.id,(uses.get(d.id)||0)+1);(d.ingredientIds||[]).forEach(i=>{const l=ings.get(i)||[];if(!l.some(x=>x.id===d.id))l.push(d);ings.set(i,l);});dishCats(d).filter(c=>c!=='Sans catégorie').forEach(c=>cats.set(c,(cats.get(c)||0)+1));};
      for(const day of menuWeekDays.value)for(const kind of ['lunch','dinner'])add(slotDish95(day.date,kind));
      for(const p of mealProposal95.value)if(p!==skip)add(data.dishes.find(d=>d.id===p.dishId));
      return {ings,cats,uses};
    }
    function pickDish95(ctx,exclude=''){
      let best=null,bestScore=-1e9,why='';
      for(const d of data.dishes){
        if(d.id===exclude)continue;
        const miss=dishMissing94(d),shared=(d.ingredientIds||[]).filter(i=>(ctx.ings.get(i)||[]).some(x=>x.id!==d.id)),sameCat=dishCats(d).filter(c=>ctx.cats.has(c));
        let s=Math.random()*3+(miss.length?0:6)+Math.min(3,shared.length)*2+sameCat.length*1.5-(ctx.uses.get(d.id)||0)*4.5;
        if(s>bestScore){bestScore=s;best=d;
          const n=shared.length?data.ingredients.find(i=>i.id===shared[0])?.name:'';
          why=[miss.length?'il manque '+miss.map(i=>i.name).join(', '):'faisable',n?'reprend '+n+' (déjà dans '+(ctx.ings.get(shared[0])||[]).filter(x=>x.id!==d.id)[0]?.name+')':'',sameCat.length?'même catégorie : '+sameCat[0]:'',ctx.uses.get(d.id)?'déjà prévu cette semaine':''].filter(Boolean).join(' · ');}
      }
      return best?{dish:best,why}:null;
    }
    function proposeMeals95(){
      if(!data.dishes.length){notify('Ajoute d’abord des plats');return;}
      mealProposal95.value=[];
      for(const day of menuWeekDays.value)for(const kind of ['lunch','dinner']){
        const s=mealSlot(day.date,kind);if(s.name||s.dishId)continue;
        const r=pickDish95(mealContext95());if(!r)continue;
        const miss=dishMissing94(r.dish);
        mealProposal95.value.push({date:day.date,label:day.label.slice(0,3)+' '+(kind==='lunch'?'midi':'soir'),kind,dishId:r.dish.id,name:r.dish.name,why:r.why,missing:miss.map(i=>i.name),ok:!miss.length});
      }
      if(!mealProposal95.value.length)notify('Aucun trou dans la semaine');
    }
    function rerollMeal95(p){const r=pickDish95(mealContext95(p),p.dishId);if(!r)return;const miss=dishMissing94(r.dish);Object.assign(p,{dishId:r.dish.id,name:r.dish.name,why:r.why,missing:miss.map(i=>i.name),ok:!miss.length});}
    function applyMeals95(){
      let n=0,added=0;
      for(const p of mealProposal95.value){if(!p.ok)continue;const d=data.dishes.find(x=>x.id===p.dishId);if(!d)continue;setMeal(p.date,p.kind,'dishId','');setMeal(p.date,p.kind,'name',d.name);added+=addMissingToShopping94(dishMissing94(d));n++;}
      mealProposal95.value=[];notify(n+' repas placé(s)'+(added?', '+added+' ingrédient(s) ajouté(s) aux courses':''));
    }

    // Courses : cocher sans prix, terminer, historique avec total à confirmer
    function checkShop95(item){if(item.checked){item.checked=false;return;}commitShoppingCheck(item);}
    function finishShopping95(){
      const checked=data.shoppingItems.filter(i=>i.checked);
      if(!checked.length){notify('Coche d’abord ce que tu as acheté');return;}
      const price=i=>i.finalPrice!==null&&i.finalPrice!==undefined&&i.finalPrice!==''?Number(i.finalPrice)||0:Number(i.estimatedPrice)||0;
      const total=Math.round(checked.reduce((s,i)=>s+price(i),0)*100)/100;
      if(!confirm('Terminer les courses ?\n'+checked.length+' article(s), environ '+euro(total)+'.\nIls sortent de la liste et vont dans l’historique.'))return;
      data.shoppingSessions.unshift({id:uid(),date:new Date().toISOString(),items:clone(checked),total,totalChecked:false});
      data.shoppingItems=data.shoppingItems.filter(i=>!i.checked);
      notify('Courses terminées. Vérifie le total dans l’historique.');
    }
    function setSessionTotal95(s,v){const n=Number(String(v).replace(',','.'));if(!Number.isFinite(n)||n<0){notify('Montant invalide');return;}s.total=Math.round(n*100)/100;s.totalChecked=true;notify('Total enregistré');}

    // Récompenses / inventaire séparés
    const rewardTab95=ref('rewards');

    // Alters : 2 par jour max
    const alter2For95=date=>{const day=String(new Date(date+'T12:00:00').getDay());const id=(data.alterDays2||{})[day];return id?data.alters.find(a=>a.id===id)||null:null;};
    function setAlter2Day95(day,id){const k=String(day);const next={...(data.alterDays2||{})};if(id&&id!==data.alterDays[k])next[k]=id;else delete next[k];data.alterDays2=next;notify('Journée mise à jour');}
    const currentAlter2=computed(()=>alter2For95(today.value));

    // Actions : page de la maquette
    const actionFormOpen95=ref(false);
    function openActionForm95(a,kind){editGoodBadAction(a||null,kind||'good');actionFormOpen95.value=true;}
    function saveAction95(){const before=data.goodBadActions.length,id=actionDraft.id;saveGoodBadAction();if(id||data.goodBadActions.length>before)actionFormOpen95.value=false;}
    const actionsToday95=computed(()=>data.goodBadEvents.filter(e=>e.date===today.value).sort((a,b)=>String(b.at||'').localeCompare(String(a.at||''))));
    function undoEvent95(e){data.goodBadEvents=data.goodBadEvents.filter(x=>x.id!==e.id);notify('Annulé');}

    // RP : un sujet rangé dans un ancien forum reste visible
    function rpSave95(){
      const forum=rpForm94.forum;rpSave94();
      if(rpEdit94.value)return;
      const old=!!rpMetaFind94('forums',forum)?.old;
      if(old&&rpView94.value!=='ancien'&&rpView94.value!=='tous'){rpView94.value='ancien';notify('Sujet rangé dans « Anciens forums » (le forum '+forum+' est marqué ancien)');}
    }
    const rpQuickMeta95=reactive({characters:'',partners:'',forums:''});
    function rpQuickAdd95(list){const name=String(rpQuickMeta95[list]||'').trim();if(!name)return;rpMetaOpen94(list,null);rpMetaEdit94.name=name;rpMetaSave94();rpQuickMeta95[list]='';}
    /* ================= fin V95 ================= */
    /* ---------- V96 : projets + jalons, repas, actions, courses, RP ---------- */
    const proj96Tab=ref('cours'),proj96Sort=ref('due'),proj96Alter=ref('');
    const proj96Open=reactive({}),proj96Draft=reactive({}),proj96Ms=reactive({}),proj96MsOpen=reactive({});
    function proj96Info(p){
      const tasks=data.tasks.filter(t=>t.projectId===p.id);
      const open=tasks.filter(t=>t.status!=='done').sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
      const ms=data.projectMilestones.filter(m=>m.projectId===p.id).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
      const dues=[...open.map(t=>t.due),...ms.filter(m=>!milestoneDone(m)).map(m=>m.due)].filter(Boolean).sort();
      const done=tasks.length-open.length;
      return {open,ms,total:tasks.length,done,pct:tasks.length?Math.round(done*100/tasks.length):0,next:dues[0]||'',finished:!!p.archived||(tasks.length>0&&!open.length)};
    }
    const proj96All=computed(()=>data.projects.map(p=>({p,i:proj96Info(p)})));
    const proj96Counts=computed(()=>({cours:proj96All.value.filter(x=>!x.i.finished).length,fini:proj96All.value.filter(x=>x.i.finished).length,tous:proj96All.value.length}));
    const proj96List=computed(()=>{
      let l=proj96All.value.filter(x=>proj96Tab.value==='tous'||(proj96Tab.value==='fini')===x.i.finished);
      if(proj96Alter.value)l=l.filter(x=>x.p.alterId===proj96Alter.value);
      const by=proj96Sort.value;
      return [...l].sort((a,b)=>by==='name'?a.p.name.localeCompare(b.p.name,'fr'):by==='pct'?b.i.pct-a.i.pct:(a.i.next||'9999').localeCompare(b.i.next||'9999'));
    });
    const proj96Finished=computed(()=>proj96All.value.filter(x=>x.i.finished));
    function proj96AddTask(p){const title=String(proj96Draft[p.id]||'').trim();if(!title)return;data.tasks.push(newTask({title,projectId:p.id,scope:'personal'}));proj96Draft[p.id]='';notify('Tâche ajoutée');}
    function proj96AddMs(p){const d=proj96Ms[p.id]||{};const title=String(d.title||'').trim();if(!title){notify('Nom du jalon obligatoire');return;}data.projectMilestones.push({id:uid(),projectId:p.id,title,done:false,points:Math.max(0,Number(d.points)||0),due:d.due||''});proj96Ms[p.id]={title:'',due:'',points:0};notify('Jalon ajouté');}
    function proj96MsDate(m,v){m.due=v||'';}
    function proj96EditMs(m){const t=prompt('Nom du jalon',m.title);if(t===null)return;if(t.trim())m.title=t.trim();const d=prompt('Date du jalon (JJ/MM/AAAA, vide = sans date)',m.due?m.due.split('-').reverse().join('/'):'');if(d===null)return;const x=d.trim();if(!x){m.due='';return;}const k=x.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(k)m.due=k[3]+'-'+k[2].padStart(2,'0')+'-'+k[1].padStart(2,'0');else notify('Date non comprise : écris JJ/MM/AAAA');}
    function proj96Archive(p){p.archived=!p.archived;notify(p.archived?'Projet rangé dans « Terminés »':'Projet remis en cours');}
    function proj96Delete(p){if(!confirm('Supprimer le projet « '+p.name+' » et ses tâches ? (récupérable dans la corbeille)'))return;removeProject(p);}
    function proj96SetMs(t,id){t.milestoneId=id||'';}
    function clearMeal96(date,kind){const key=date+'|'+kind;if(data.foodReviews&&data.foodReviews[key]?.quick)delete data.foodReviews[key];setMeal(date,kind,'dishId','');setMeal(date,kind,'name','');setMeal(date,kind,'state','');notify('Repas retiré');}
    function setSessionBof96(s){s.totalChecked='bof';notify('Noté : le total n’est pas le bon. Corrige-le si tu veux.');}
    function saveAction96(){
      const cap=Math.abs(Number(actionDraft.dailyCap)),base=Math.abs(Number(actionDraft.base));
      if(Number.isFinite(cap)&&Number.isFinite(base)&&cap<base){notify('« Max par jour » doit être au moins égal aux points de base.');return;}
      actionDraft.maxPerUse=actionDraft.dailyCap;saveAction95();
    }
    /* RP */
    const rpActive96=list=>((data.rpMeta||{})[list]||[]).filter(x=>!x.old);
    const rpOld96=list=>((data.rpMeta||{})[list]||[]).filter(x=>x.old);
    const rpPpSearch96=ref('');
    function rpPpAdd96(){const raw=String(rpPpSearch96.value||'').trim();if(!raw)return;const known=rpMetaFind94('partners',raw);const name=known?known.name:raw;const cur=rpPartners94(rpForm94);if(!cur.some(p=>p.toLowerCase()===name.toLowerCase()))rpForm94.partners=[...cur,name].join(', ');rpPpSearch96.value='';}
    function rpPpDel96(name){rpForm94.partners=rpPartners94(rpForm94).filter(p=>p!==name).join(', ');}
    function rpMetaOld96(list,x){x.old=!x.old;notify(x.old?'Rangé dans les anciens':'Remis en actif');}
    const rpImg96=u=>{u=String(u||'').trim();if(!u)return '';let m=u.match(/^https?:\/\/(?:www\.)?zupimages\.net\/viewer\.php\?id=([\w\/.\-]+)/i);if(m)return 'https://zupimages.net/up/'+m[1];m=u.match(/^https?:\/\/(?:www\.|m\.)?imgur\.com\/(?!a\/|gallery\/)([A-Za-z0-9]{5,8})(?:[?#].*)?$/);if(m)return 'https://i.imgur.com/'+m[1]+'.png';return u;};
    const rpImgBad96=reactive({});
    /* ---------- V99 : le hub jour par jour, Apprentissage, réinitialisation au choix ---------- */
    const hubDay99=ref(todayStr()),hubFit99=ref(null),hubPis99=ref(null),hubErr99=ref('');let hubAt99=0;
    const hubShift99=n=>{hubDay99.value=n===0?todayStr():dateAddSafe(hubDay99.value,n);};
    const hubDayLabel99=computed(()=>{const d=new Date(hubDay99.value+'T12:00:00');const s=d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});return s.charAt(0).toUpperCase()+s.slice(1);});
    async function loadHub99(force){
      if(!db||!auth||!auth.currentUser)return;if(!force&&Date.now()-hubAt99<60000)return;hubAt99=Date.now();const uid=auth.currentUser.uid;
      let fit=null;hubErr99.value='';
      try{const s=await db.collection('fitQuestUsers').doc(uid).get();const p=s.exists&&typeof s.data().payload==='string'?JSON.parse(s.data().payload):null;if(p&&typeof p==='object')fit=p;else hubErr99.value=s.exists?'format Fit inattendu':'pas de sauvegarde Fit dans le cloud';}catch(e){hubErr99.value='lecture Fit refusée ('+(e&&e.code||e&&e.message||'erreur')+')';}
      hubFit99.value=fit||hubFitLocal99();
      try{const s=await db.collection('pisraleQuestUsers').doc(uid).get();hubPis99.value=s.exists&&window.PisraleModel?window.PisraleModel.clean(s.data()):null;}catch(e){hubPis99.value=null;}
    }
    function hubFitLocal99(){try{const p=JSON.parse(localStorage.getItem('fitquest-v2')||localStorage.getItem('fitquest-v1')||'null');return p&&typeof p==='object'&&Array.isArray(p.workouts)?{...p,_local:true}:null;}catch(e){return null;}}
    if(!hubFit99.value)hubFit99.value=hubFitLocal99();
    watch(()=>[view.value,user.value&&user.value.email],()=>{if(view.value==='home')loadHub99();},{immediate:true});
    const hubBase99=(IS_MOBILE?'../../':'../');
    function weekStart99(d){const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return x.toISOString().slice(0,10);}
    const hubSport99=computed(()=>{
      const d=hubDay99.value,ws=weekStart99(d),we=dateAddSafe(ws,6),f=hubFit99.value,out={has:!!f,local:!!(f&&f._local),week:[],day:[],goal:0,last:'',err:hubErr99.value};
      if(f){const w=(Array.isArray(f.workouts)?f.workouts:[]).filter(x=>x&&x.date);const st=f.settings||{};
        out.week=w.filter(x=>x.date>=ws&&x.date<=we);out.day=w.filter(x=>x.date===d);
        out.goal=(Number(st.miniGoal)||0)+(Number(st.moderateGoal)||0)+(Number(st.intenseGoal)||0)||Number(st.goal)||0;
        const prev=w.filter(x=>x.date<d).map(x=>x.date).sort();out.last=prev[prev.length-1]||'';}
      const tq=(data.sportSessions||[]).filter(x=>x&&x.date&&x.date>=ws&&x.date<=we).map(x=>({...x,kind:'tdq'}));
      if(tq.length){out.has=true;out.week=[...out.week,...tq];out.day=[...out.day,...tq.filter(x=>x.date===d)];out.tdq=tq.length;}
      out.walk=out.week.filter(x=>x.kind==='walk').length;out.game=out.week.filter(x=>x.kind==='game').length;out.other=out.week.length-out.walk-out.game;out.hasGoal=!!out.goal;
      const ws2=[...(data.weightEntries||[])].filter(x=>x.date<=d).sort((a,b)=>a.date.localeCompare(b.date));const lw=ws2[ws2.length-1];
      if(lw){out.weight=Number(lw.weight);out.wDate=lw.date;const old=ws2.filter(x=>x.date<=dateAddSafe(lw.date,-30)).pop();if(old)out.wDelta=Math.round((out.weight-Number(old.weight))*10)/10;}
      return out;});
    const sportName99=w=>({walk:'🚶 Balade',game:'🎮 Jeu',tdq:'🏃 '+(w.name||'Séance')})[w.kind]||('💪 '+(w.name||'Séance'));
    const hubPisItems99=computed(()=>{const st=hubPis99.value,M=window.PisraleModel;if(!st||!M)return [];const d=hubDay99.value,t=todayStr();
      return M.upcoming(st,d).filter(x=>x.date===d||(d===t&&x.date&&x.date<d)||!x.date).map(x=>({...x,late:x.date&&x.date<t}));});
    const hubPisMaj99=computed(()=>{const st=hubPis99.value,M=window.PisraleModel;if(!st||!M)return null;const m=hubDay99.value.slice(0,7);return st.majs[m]?M.majCount(st.majs[m]):null;});
    const pisUrl99=go=>hubBase99+'pisrale/#'+(go||'');
    const hubRp99=computed(()=>(data.rp||[]).map(r=>({r,s:rpStatus94(r)})).filter(x=>x.s==='a_repondre'||x.s==='relancer').sort((a,b)=>a.s.localeCompare(b.s)));
    function apptDay99(a){return String(a.start||'').slice(0,10);}
    const hubAgenda99=computed(()=>{const d=hubDay99.value,out=[];
      for(const a of data.appointments||[]){const s=apptDay99(a),e=String(a.end||a.start||'').slice(0,10)||s;if(!s||s>d||e<d)continue;const tm=String(a.start).slice(11,16);out.push({k:'a'+a.id,ic:a.status==='done'?'✔️':'📅',t:(tm&&s===d?tm.replace(':',' h ')+' · ':'')+a.title,sort:s===d?(tm||'00:00'):'00:00',go:'calendar'});}
      for(const c of data.customReminders||[])if(c.date===d)out.push({k:'c'+c.id,ic:'🔔',t:(c.time?c.time.replace(':',' h ')+' · ':'')+c.label,sort:c.time||'00:01'});
      for(const r of data.rp||[])if(r.event&&r.deadline===d)out.push({k:'r'+r.id,ic:'🎲',t:'Event RP : '+r.subject,sort:'00:02',go:'rp'});
      for(const m of data.projectMilestones||[])if(m.due===d&&!milestoneDone(m))out.push({k:'m'+m.id,ic:'◆',t:'Jalon : '+m.title,sort:'00:03',go:'projects'});
      for(const t of data.tasks||[])if(t.status!=='done'&&t.due===d&&t.dueTime)out.push({k:'t'+t.id,ic:'⏰',t:t.dueTime.replace(':',' h ')+' · '+t.title,sort:t.dueTime,go:'all'});
      const st=hubPis99.value;if(st)for(const e of st.agenda||[])if(e.from&&e.from<=d&&(e.to||e.from)>=d)out.push({k:'p'+e.id,ic:'🌸',t:'Pisrale : '+e.name,sort:'00:04',url:pisUrl99('agenda:'+e.id)});
      return out.sort((a,b)=>a.sort.localeCompare(b.sort));});
    const hubNext99=computed(()=>{const d=hubDay99.value,end=dateAddSafe(d,5),out=[],st=hubPis99.value,M=window.PisraleModel;
      if(st&&M){const seen=new Set();for(const x of [...M.upcoming(st,d),...M.upcoming(st,end)]){const k=x.text+x.date;if(!x.date||x.date<=d||x.date>end||seen.has(k))continue;seen.add(k);out.push({k:'p'+k,ic:x.icon,t:x.text,date:x.date,url:pisUrl99(x.go)});}}
      for(const a of data.appointments||[]){const s=apptDay99(a);if(s>d&&s<=end&&a.status!=='done')out.push({k:'a'+a.id,ic:'📅',t:a.title,date:s,go:'calendar'});}
      for(const r of data.rp||[])if(r.event&&r.deadline>d&&r.deadline<=end)out.push({k:'r'+r.id,ic:'🎲',t:'Event RP : '+r.subject,date:r.deadline,go:'rp'});
      for(const m of data.projectMilestones||[])if(m.due>d&&m.due<=end&&!milestoneDone(m))out.push({k:'m'+m.id,ic:'◆',t:'Jalon : '+m.title,date:m.due,go:'projects'});
      return out.sort((a,b)=>a.date.localeCompare(b.date));});
    const when99=x=>{const n=dayDiff(hubDay99.value,x);return n===1?'le lendemain':'+'+n+' j · '+shortDate(x);};
    function hubGo99(x){if(x.url)window.location.href=x.url;else if(x.go)setTab(x.go);}

    // Apprentissage
    const LEARN_STATUS99=[['doing','📚 En cours'],['todo','🗂️ À apprendre'],['done','✅ Finis'],['dropped','💤 Abandonnés']];
    const LEARN_UNITS99=['Chapitres','Modules','Leçons','Vidéos','Pas de découpage'];
    const learnTab99=ref('doing'),learnCat99=ref(''),learnOpen99=ref(''),learnNotes99=ref(''),learnPage99=ref(''),learnEdit99=ref(false),learnCatsOpen99=ref(false);
    const learnForm99=reactive({open:false,id:'',name:'',cat:'',status:'todo',link:'',unit:'Chapitres',total:'',at:'',started:'',ptsSession:2,ptsDone:20,chapters:''});
    const learnSess99=reactive({what:'',min:'',pts:''}),learnQuick99=ref(''),learnNewCat99=reactive({name:'',color:'#7c3aed'});
    const learnCourses99=computed(()=>data.learning.courses);
    const learnCount99=s=>data.learning.courses.filter(c=>c.status===s).length;
    const learnCatOf99=id=>data.learning.categories.find(c=>c.id===id)||{name:'Sans catégorie',color:'#94a3b8',icon:''};
    const learnList99=computed(()=>data.learning.courses.filter(c=>c.status===learnTab99.value&&(!learnCat99.value||c.cat===learnCat99.value)).sort((a,b)=>(b.lastAt||b.started||'').localeCompare(a.lastAt||a.started||'')));
    const learnNextList99=computed(()=>learnTab99.value==='doing'?data.learning.courses.filter(c=>c.status==='todo'&&(!learnCat99.value||c.cat===learnCat99.value)).slice(0,4):[]);
    const learnCur99=computed(()=>data.learning.courses.find(c=>c.id===learnOpen99.value)||learnList99.value[0]||null);
    const learnProg99=c=>{const tot=c.chapters.length||Number(c.total)||0;const at=c.chapters.length?c.chapters.filter(x=>x.done).length:Number(c.at)||0;return {tot,at,pct:tot?Math.min(100,Math.round(at/tot*100)):0};};
    const learnLast99=c=>c.sessions.length?c.sessions.map(s=>s.date).sort().pop():'';
    const learnStale99=c=>{if(c.status!=='doing')return false;const l=learnLast99(c)||c.started;return !!l&&dayDiff(l,todayStr())>=14;};
    function learnAdjust99(n){data.adjust=Math.round(((Number(data.adjust)||0)+n)*100)/100;}
    function openLearnForm99(c){Object.assign(learnForm99,c?{open:true,id:c.id,name:c.name,cat:c.cat,status:c.status,link:c.link,unit:c.unit,total:c.total,at:c.at,started:c.started,ptsSession:c.ptsSession,ptsDone:c.ptsDone,chapters:c.chapters.map(x=>x.name).join('\n')}:{open:true,id:'',name:'',cat:learnCat99.value||(data.learning.categories[0]||{}).id||'',status:learnTab99.value==='doing'?'doing':'todo',link:'',unit:'Chapitres',total:'',at:'',started:learnTab99.value==='doing'?todayStr():'',ptsSession:2,ptsDone:20,chapters:''});}
    function saveLearnForm99(){const f=learnForm99;if(!f.name.trim()){notify('Donne un nom au cours');return;}
      let c=data.learning.courses.find(x=>x.id===f.id);const names=f.chapters.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      const chapters=names.map(n=>{const old=c&&c.chapters.find(x=>x.name===n);return old||{id:uid(),name:n,done:false};});
      const v={name:f.name.trim(),cat:f.cat,link:f.link.trim(),unit:f.unit,total:Math.max(0,Math.floor(Number(f.total)||0)),at:Math.max(0,Math.floor(Number(f.at)||0)),started:f.started,ptsSession:Math.max(0,Number(f.ptsSession)||0),ptsDone:Math.max(0,Number(f.ptsDone)||0),chapters};
      if(!c){c={id:uid(),status:'todo',sessions:[],pages:[],paidDone:0,doneAt:'',...v};data.learning.courses.unshift(c);}else Object.assign(c,v);
      setLearnStatus99(c,f.status);learnOpen99.value=c.id;learnTab99.value=c.status;f.open=false;notify('Cours enregistré');}
    function deleteLearn99(c){if(!confirm('Supprimer « '+c.name+' » et ses notes ? (les points gagnés restent)'))return;data.learning.courses=data.learning.courses.filter(x=>x!==c);learnForm99.open=false;notify('Cours supprimé');}
    function setLearnStatus99(c,s){if(c.status===s)return;c.status=s;
      if(s==='doing'&&!c.started)c.started=todayStr();
      if(s==='done'){c.doneAt=todayStr();if(!c.paidDone&&c.ptsDone){c.paidDone=c.ptsDone;learnAdjust99(c.ptsDone);notify('Cours fini ! +'+c.ptsDone+' pts');}}
      else if(c.paidDone){learnAdjust99(-c.paidDone);c.paidDone=0;c.doneAt='';}
      learnTab99.value=s;learnOpen99.value=c.id;}
    function learnStep99(c,n){c.at=Math.max(0,Math.min(Number(c.total)||9999,(Number(c.at)||0)+n));}
    function addLearnSession99(c){const what=learnSess99.what.trim();if(!what){notify('Note ce que tu as fait');return;}const pts=learnSess99.pts===''?c.ptsSession:Math.max(0,Number(learnSess99.pts)||0);
      c.sessions.unshift({id:uid(),date:todayStr(),what,min:String(learnSess99.min||'').trim(),pts});c.lastAt=todayStr();if(pts)learnAdjust99(pts);if(c.status==='todo')setLearnStatus99(c,'doing');
      learnSess99.what='';learnSess99.min='';learnSess99.pts='';notify('Séance notée'+(pts?' · +'+pts+' pts':''));}
    function delLearnSession99(c,s){if(!confirm('Supprimer cette séance ? ('+(s.pts?'−'+s.pts+' pts':'')+')'))return;c.sessions=c.sessions.filter(x=>x!==s);if(s.pts)learnAdjust99(-s.pts);}
    function addLearnCat99(){const n=learnNewCat99.name.trim();if(!n)return;data.learning.categories.push({id:uid(),name:n,color:learnNewCat99.color});learnNewCat99.name='';}
    function delLearnCat99(cat){if(data.learning.courses.some(c=>c.cat===cat.id)&&!confirm('Des cours utilisent « '+cat.name+' ». Ils passeront en « Sans catégorie ». Continuer ?'))return;data.learning.categories=data.learning.categories.filter(x=>x!==cat);data.learning.courses.forEach(c=>{if(c.cat===cat.id)c.cat='';});if(learnCat99.value===cat.id)learnCat99.value='';}
    // notes en pages
    const learnNoteCourse99=computed(()=>data.learning.courses.find(c=>c.id===learnNotes99.value)||null);
    const learnNotePage99=computed(()=>{const c=learnNoteCourse99.value;if(!c)return null;return c.pages.find(p=>p.id===learnPage99.value)||c.pages[0]||null;});
    function openLearnNotes99(c){learnNotes99.value=c.id;if(!c.pages.length)c.pages.push({id:uid(),title:c.chapters[0]?c.chapters[0].name:'Notes',body:'',updated:todayStr()});learnPage99.value=c.pages[0].id;learnEdit99.value=!c.pages[0].body;nextTick(()=>window.scrollTo({top:0,behavior:'instant'}));}
    function addLearnPage99(){const c=learnNoteCourse99.value;if(!c)return;const p={id:uid(),title:'Nouvelle page',body:'',updated:todayStr()};c.pages.push(p);learnPage99.value=p.id;learnEdit99.value=true;}
    function delLearnPage99(){const c=learnNoteCourse99.value,p=learnNotePage99.value;if(!c||!p||!confirm('Supprimer la page « '+p.title+' » ?'))return;c.pages=c.pages.filter(x=>x!==p);learnPage99.value=c.pages[0]?c.pages[0].id:'';}
    let learnDragP99=null;function dropLearnPage99(p){const c=learnNoteCourse99.value;if(!c||!learnDragP99||learnDragP99===p)return;const a=c.pages.indexOf(learnDragP99);c.pages.splice(a,1);c.pages.splice(c.pages.indexOf(p),0,learnDragP99);learnDragP99=null;}
    const startDragLearnPage99=p=>{learnDragP99=p;};
    function touchLearnPage99(){const c=learnNoteCourse99.value,p=learnNotePage99.value;if(p)p.updated=todayStr();if(c)c.lastNote=todayStr();}
    function learnIns99(kind){const ta=document.getElementById('learn99-ta');const p=learnNotePage99.value;if(!ta||!p)return;const a=ta.selectionStart,b=ta.selectionEnd,sel=p.body.slice(a,b);
      const m={b:['**','**','gras'],i:['*','*','italique'],h:['\n## ','','Titre'],l:['\n- ','','élément'],c:['\n- [ ] ','','à faire'],code:['\n```\n','\n```\n','code'],link:['[','](https://)','texte du lien'],img:['![image](',')','https://lien-de-l-image']}[kind];
      const ins=m[0]+(sel||m[2])+m[1];p.body=p.body.slice(0,a)+ins+p.body.slice(b);touchLearnPage99();nextTick(()=>{ta.focus();ta.selectionStart=a+m[0].length;ta.selectionEnd=a+m[0].length+(sel||m[2]).length;});}
    function md99(src){const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      const safe=u=>/^https?:\/\//i.test(u)?u:'';
      const inl=s=>esc(s).replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,(m,a,u)=>{u=safe(u.replace(/&amp;/g,'&'));return u?'<img src="'+esc(u)+'" alt="'+a+'" loading="lazy">':m;}).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(m,a,u)=>{u=safe(u.replace(/&amp;/g,'&'));return u?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+a+'</a>':m;}).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>').replace(/`([^`]+)`/g,'<code>$1</code>');
      let out='',list=null,code=null;const close=()=>{if(list){out+='</'+list+'>';list=null;}};
      for(const line of String(src||'').split(/\r?\n/)){
        if(code!==null){if(/^```/.test(line)){out+='<pre><code>'+esc(code.replace(/\n$/,''))+'</code></pre>';code=null;}else code+=line+'\n';continue;}
        if(/^```/.test(line)){close();code='';continue;}
        let m;if(m=line.match(/^(#{1,3})\s+(.*)$/)){close();const n=m[1].length+1;out+='<h'+n+'>'+inl(m[2])+'</h'+n+'>';continue;}
        if(m=line.match(/^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/)){if(list!=='ul'){close();out+='<ul class="q-md-check">';list='ul';}out+='<li>'+(m[1]===' '?'☐ ':'☑ ')+inl(m[2])+'</li>';continue;}
        if(m=line.match(/^\s*[-*]\s+(.*)$/)){if(list!=='ul'){close();out+='<ul>';list='ul';}out+='<li>'+inl(m[1])+'</li>';continue;}
        if(m=line.match(/^\s*\d+[.)]\s+(.*)$/)){if(list!=='ol'){close();out+='<ol>';list='ol';}out+='<li>'+inl(m[1])+'</li>';continue;}
        if(m=line.match(/^>\s?(.*)$/)){close();out+='<blockquote>'+inl(m[1])+'</blockquote>';continue;}
        close();out+=line.trim()?'<p>'+inl(line)+'</p>':'';}
      if(code!==null)out+='<pre><code>'+esc(code)+'</code></pre>';close();return out;}
    const learnNoteInfo99=c=>c.pages.length?c.pages.length+' page'+(c.pages.length>1?'s':'')+' de notes'+(c.lastNote?' · modifiées le '+shortDate(c.lastNote):''):'Pas encore de notes';

    // Réinitialisation au choix
    const RESET99=[
      {g:'Organisation',id:'tasks',l:'Tâches',s:'les tâches, les projets et leurs jalons (terminées comprises)',keys:['tasks','projects','projectMilestones']},
      {g:'Organisation',id:'habits',l:'Habitudes',s:'la liste et l’historique',keys:['habits']},
      {g:'Organisation',id:'actions',l:'Bonnes & mauvaises actions',s:'',keys:['goodBadActions','goodBadEvents']},
      {g:'Organisation',id:'lists',l:'Listes habituelles & liste du jour',s:'',keys:['usualLists','dailyLists']},
      {g:'Organisation',id:'agenda',l:'Agenda',s:'rendez-vous et rappels',keys:['appointments','customReminders']},
      {g:'Cuisine',id:'menu',l:'Menu de la semaine',s:'et les restes',keys:['weeklyMenus','mealLeftovers']},
      {g:'Cuisine',id:'ingredients',l:'Ingrédients',s:'',keys:['ingredients']},
      {g:'Cuisine',id:'dishes',l:'Plats',s:'',keys:['dishes']},
      {g:'Cuisine',id:'shopping',l:'Courses',s:'liste et historique',keys:['shoppingItems','shoppingSessions']},
      {g:'Moi',id:'mood',l:'Humeur & cuillères',s:'et les journées difficiles',keys:['moodEntries','lowEnergyDays']},
      {g:'Moi',id:'gratitude',l:'Gratitude',s:'',keys:['gratitude']},
      {g:'Moi',id:'weight',l:'Poids',s:'',keys:['weightEntries']},
      {g:'Moi',id:'sport',l:'Séances de sport (dans To Do Quest)',s:'Fit Quest n’est pas touché',keys:['sportSessions']},
      {g:'Moi',id:'budget',l:'Budget & charges fixes',s:'dépenses, charges fixes, Swile, espèces, achats prévus',keys:['budgetEntries','budgetRecurring','budgetOverrides','budgetSwile','cashEntries','plannedPurchases']},
      {g:'Moi',id:'notes',l:'Notes au pif & textes',s:'',keys:['randomNotes','textareas','eveningNotes']},
      {g:'Moi',id:'rewards',l:'Récompenses & inventaire',s:'',keys:['rewards','inventory']},
      {g:'Moi',id:'learning',l:'Apprentissage',s:'les cours et leurs notes (tes catégories restent)',keys:[]},
    ];
    const RESET_GROUPS99=[...new Set(RESET99.map(x=>x.g))];
    const reset99=reactive({open:false,pick:{},zero:false,confirm:''});
    const resetCount99=computed(()=>RESET99.filter(x=>reset99.pick[x.id]).length+(reset99.zero?1:0));
    function openReset99(){reset99.open=true;reset99.pick={};reset99.zero=false;reset99.confirm='';}
    function doReset99(){if(!resetCount99.value)return;if(reset99.confirm.trim().toUpperCase()!=='EFFACER'){notify('Tape EFFACER pour confirmer');return;}
      try{exportData();}catch(e){}
      const before=balance.value,fresh=defaultData();
      for(const x of RESET99)if(reset99.pick[x.id]){for(const k of x.keys)data[k]=clone(fresh[k]);if(x.id==='learning')data.learning.courses=[];}
      const after=balance.value;data.adjust=Math.round(((Number(data.adjust)||0)+(before-after))*100)/100;
      if(reset99.zero)data.adjust=Math.round(((Number(data.adjust)||0)-balance.value)*100)/100;
      reset99.open=false;notify('Réinitialisé · une sauvegarde a été téléchargée');}
    /* ---------- V97 : rappels mis en avant sur l'accueil, lien vers Mes persos ---------- */
    const upcomingAll97=ref(false);
    const upcoming97=computed(()=>{
      const t=today.value,lim=dateAdd(t,14),items=[];
      const tag=d=>{const n=dayDiff(t,d);return n<0?{cls:'late',when:'en retard ('+shortDate(d)+')'}:n===0?{cls:'today',when:'aujourd’hui'}:n===1?{cls:'soon',when:'demain'}:{cls:n<=3?'soon':'',when:'dans '+n+' j · '+shortDate(d)};};
      for(const r of data.rp||[]){if(!r.event||!r.deadline||['termine','abandonne'].includes(rpStatus94(r)))continue;if(r.deadline>lim)continue;items.push({key:'rp'+r.id,icon:'🎲',label:'Event RP : '+r.subject,date:r.deadline,go:'rp',...tag(r.deadline)});}
      for(const a of data.appointments||[]){if(a.status==='done'||!a.start)continue;const end=a.end||a.start;if(end<t||a.start>lim)continue;const d=a.start<t?t:a.start;items.push({key:'ap'+a.id,icon:'📅',label:a.title,date:d,go:'calendar',...tag(d)});}
      for(const m of data.projectMilestones||[]){if(!m.due||milestoneDone(m)||m.due>dateAdd(t,7)||m.due<dateAdd(t,-3))continue;const p=data.projects.find(x=>x.id===m.projectId);items.push({key:'ms'+m.id,icon:'◆',label:'Jalon : '+m.title+(p?' ('+p.name+')':''),date:m.due,go:'projects',...tag(m.due)});}
      for(const c of data.customReminders||[]){if(!c.date||c.repeat&&c.repeat!=='none')continue;if(c.date<t||c.date>dateAdd(t,7))continue;items.push({key:'cr'+c.id,icon:'🔔',label:c.label,date:c.date,go:'',...tag(c.date)});}
      for(const it of reminderItems.value){if(!['custom','appointment','deadline'].includes(it.kind))continue;if(items.some(x=>x.label===it.label))continue;items.push({key:'ri'+it.key,icon:it.kind==='deadline'?'⏰':'🔔',label:it.label,date:it.date,item:it,...tag(it.date)});}
      return items.sort((a,b)=>a.date.localeCompare(b.date));
    });
    function goUpcoming97(x){if(x.item){openReminder(x.item);return;}if(x.go)setTab(x.go);else remindersOpen.value=true;}
    const persosBase97=(IS_MOBILE?'../../':'../')+'persos/';
    const persoUrl97=name=>persosBase97+'#perso='+encodeURIComponent(name||'');
    const TQ92_PALETTE=['#b7791f','#db2777','#7c3aed','#2563eb','#0891b2','#16a34a','#ea580c','#e11d48','#0f766e','#6366f1'];
    function catColor(name){const n=String(name||'');if(!n||n==='Sans catégorie')return '#94a3b8';let h=0;for(const ch of n)h=(h*31+ch.codePointAt(0))>>>0;return TQ92_PALETTE[h%TQ92_PALETTE.length];}
    const newMoodType=reactive({name:'',color:'#8a9bb9'});
    const moodChartDays=ref(30);
    const moodTypeFor=id=>data.moodTypes.find(m=>m.id===id)||null;
    const moodEntryTypes=e=>(Array.isArray(e.moodIds)?e.moodIds:e.moodId?[e.moodId]:[]).map(moodTypeFor).filter(Boolean);
    const moodTypePolarity=t=>{if(['positive','neutral','negative'].includes(t.polarity))return t.polarity;const i=data.moodTypes.findIndex(x=>x.id===t.id),total=data.moodTypes.length;return i<(total-1)/2?'positive':i>(total-1)/2?'negative':'neutral';};
    const moodTypeValue=t=>{const polarity=moodTypePolarity(t);if(polarity==='neutral')return 0;const group=data.moodTypes.filter(x=>moodTypePolarity(x)===polarity);const position=group.findIndex(x=>x.id===t.id);if(position<0)return 0;if(polarity==='positive')return Math.round(1+4*(group.length-1-position)/Math.max(1,group.length-1));return -Math.round(1+4*position/Math.max(1,group.length-1));};
    const moodTone=e=>{const values=moodEntryTypes(e).map(moodTypeValue);return values.length?values.reduce((a,b)=>a+b,0)/values.length:0;};
    function normalizeMoodOrder(){const rank={positive:0,neutral:1,negative:2};data.moodTypes.sort((a,b)=>rank[moodTypePolarity(a)]-rank[moodTypePolarity(b)]);}
    const moodChart=computed(()=>[...data.moodEntries].filter(x=>x.date>=dateAdd(today.value,-moodChartDays.value+1)&&x.date<=today.value).sort((a,b)=>a.date.localeCompare(b.date)));
    function saveMoodType(){const name=newMoodType.name.trim();if(!name)return;data.moodTypes.push({id:uid(),name,color:newMoodType.color,polarity:'neutral'});normalizeMoodOrder();newMoodType.name='';}
    function removeMoodType(type){if(!confirm('Supprimer cette humeur ? Les entrées historiques seront conservées.'))return;data.moodTypes=data.moodTypes.filter(x=>x.id!==type.id);}
    const draggedMood=ref('');
    function dropMoodType(target){const i=data.moodTypes.findIndex(t=>t.id===draggedMood.value),j=data.moodTypes.findIndex(t=>t.id===target.id);if(i<0||j<0||i===j)return;data.moodTypes.splice(j,0,...data.moodTypes.splice(i,1));const moved=data.moodTypes.find(t=>t.id===draggedMood.value);if(moved)moved.polarity=moodTypePolarity(target);normalizeMoodOrder();draggedMood.value='';}
    function saveMood(){if(!moodForm.date)return;const value=Math.max(-5,Math.min(5,Number(moodForm.score)||0));const ids=[...moodForm.moodIds];const entry={id:moodForm.id||uid(),date:moodForm.date,moodIds:ids,moodId:ids[0]||'',moodName:ids.map(id=>moodTypeFor(id)?.name).filter(Boolean).join(', '),moodColor:moodTypeFor(ids[0])?.color||'#999',note:moodForm.note,score:value,answers:{...moodQuestionsAnswers},energy:moodForm.energy===''||moodForm.energy==null?'':Number(moodForm.energy)};const old=data.moodEntries.find(x=>x.id===entry.id);if(old)Object.assign(old,entry);else data.moodEntries.push(entry);Object.assign(moodForm,{id:'',date:todayStr(),moodIds:[],note:'',score:0,energy:''});for(const k of Object.keys(moodQuestionsAnswers))delete moodQuestionsAnswers[k];moodPromptDismissed.value=entry.date;notify('Entrée du journal enregistrée');}
    function editMoodEntry(e){Object.assign(moodForm,{id:e.id,date:e.date,moodIds:[...(e.moodIds|| (e.moodId?[e.moodId]:[]))],note:e.note||'',score:e.score,energy:e.energy??''});for(const k of Object.keys(moodQuestionsAnswers))delete moodQuestionsAnswers[k];Object.assign(moodQuestionsAnswers,e.answers||{});}
    function removeMoodEntry(e){if(confirm('Supprimer cette note ?'))data.moodEntries=data.moodEntries.filter(x=>x.id!==e.id);}
    const moodPromptDismissed=ref('');
    const moodPromptDate=computed(()=>{
      // Si le bilan de la veille a été oublié, le proposer dès le lendemain.
      const yesterday=dateAdd(today.value,-1);
      if(!data.moodEntries.some(x=>x.date===yesterday) && moodPromptDismissed.value!==yesterday)return yesterday;
      if(new Date().getHours()*60+new Date().getMinutes()>=Number(data.moodReminderHour||0)*60 &&
          !data.moodEntries.some(x=>x.date===today.value) && moodPromptDismissed.value!==today.value)return today.value;
      return '';
    });
    const moodPromptOpen=computed(()=>nowMinute.value>=0 && !!moodPromptDate.value);
    function openMoodPrompt(){if(!moodPromptDate.value)return;Object.assign(moodForm,{id:'',date:moodPromptDate.value,moodIds:[],note:'',score:0,energy:''});dismissMoodPrompt();setTab('mood');}
    function dismissMoodPrompt(){moodPromptDismissed.value=moodPromptDate.value||today.value;}
    const nowMinute=ref(0);
    setInterval(()=>{nowMinute.value++;today.value=todayStr();processCooling();/* rappels consultables sans popup */},60000);
    nextTick(()=>processCooling());
    watch(()=>data.workTickets,()=>nextTick(()=>processCooling()));
    // Aucun bilan automatique au chargement : ouverture manuelle uniquement.
    // =============== V52 : Sport, poids et bilans de repas ===============
    const sportMode = ref('surprise');
    const sportLevel = ref('doux');
    const sportDraft = ref([]);
    const sportDraftKind = ref('mini');
    const sportMinutes = ref(12); // durée visée de la séance longue
    const sportActualMinutes = ref(12); // durée réellement déclarée
    const sportLongExerciseCount = ref(8); // 4 à 10 exercices pour la séance 10-15 min
    const sportFocusOpen = ref(false);
    const sportFocusIndex = ref(0);
    function startSportFocus(){
      if(!sportDraft.value.length && !sportPick.value)return;
      sportFocusIndex.value=0;
      sportFocusOpen.value=true;
    }
    function closeSportFocus(){sportFocusOpen.value=false;}

    const sportPick = ref(null);
    const sportWalkSteps=ref('');
    const sportFeedback=reactive({effort:'ok',discomfort:false,liked:true});
    const sportExerciseForm = reactive({name:'',category:'cardio',description:'',level:'doux',reps:'30 secondes',seconds:60});
    const sportLocationName = ref('');
    const sportStart = computed(()=>monday(today.value));
    const sportDateAdd=(date,n)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
    // Cycle de 14 jours ancré à un lundi fixe (05/01/2026), configurable en durée.
    const walkCycleStart=computed(()=>{const base=new Date('2026-01-05T12:00:00');const now=new Date(sportStart.value+'T12:00:00');const days=Math.round((now-base)/86400000);const size=Math.max(7,Number(data.sportGoals.walkDays)||14);return sportDateAdd('2026-01-05',Math.floor(days/size)*size);});
    const sportProgress=computed(()=>({
      mini:data.sportSessions.filter(x=>['mini','long'].includes(x.kind)&&x.date>=sportStart.value&&x.date<=today.value).length,
      game:data.sportSessions.filter(x=>x.kind==='game'&&x.date>=sportStart.value&&x.date<=today.value).length,
      walk:data.sportSessions.filter(x=>x.kind==='walk'&&x.date>=walkCycleStart.value&&x.date<=today.value).length,
    }));
    const sportHistory=computed(()=>[...data.sportSessions].sort((a,b)=>String(b.createdAt||b.date).localeCompare(String(a.createdAt||a.date))));
    const sportReminder=computed(()=>{const dow=new Date(today.value+'T12:00:00').getDay();return dow>=4||dow===0;});
    const sportPreferenceQuery=ref('');
    const sportPreferenceExercises=computed(()=>data.sportExercises.filter(x=>String(x.name||'').toLocaleLowerCase('fr').includes(sportPreferenceQuery.value.trim().toLocaleLowerCase('fr'))));
    function setSportPreference(ex,value){ex.tqPreference=['neutral','like','avoid'].includes(value)?value:'neutral';}
    const sportRecentIds=computed(()=>new Set([...data.sportSessions].filter(s=>Array.isArray(s.exerciseIds)).sort((a,b)=>String(b.createdAt||b.date||'').localeCompare(String(a.createdAt||a.date||''))).slice(0,3).flatMap(s=>s.exerciseIds)));
    const sportWeightedPick=(items)=>{
      if(!items.length)return null;
      const weights=items.map(x=>(x.tqPreference==='like'?3:1)*(sportRecentIds.value.has(x.id)?0.3:1));
      let draw=Math.random()*weights.reduce((a,b)=>a+b,0);
      for(let i=0;i<items.length;i++){draw-=weights[i];if(draw<=0)return items[i];}
      return items[items.length-1];
    };
    const sportPool=computed(()=>data.sportExercises.filter(x=>x && x.active!==false && x.tqPreference!=='avoid' && (sportLevel.value==='difficile' || (sportLevel.value==='moyen' && x.level!=='difficile') || (sportLevel.value==='doux' && x.level==='doux'))));
    const sportRandom=(items)=>items[Math.floor(Math.random()*items.length)];
    // La durée totale est la somme des temps attribués aux exercices.
    // Pour une séance longue, on répartit 10-15 min sur les exercices sélectionnés.
    // Le nombre de passages indique explicitement les répétitions du mouvement.
    function distributeSportDuration(exercises, targetMinutes){
      if(!exercises.length)return [];
      const targetUnits=Math.round(Math.max(10,Math.min(15,Number(targetMinutes)||12))*4); // quarts de minute
      const weights=exercises.map(x=>Math.max(15,Number(x.seconds)||60));
      const sum=weights.reduce((s,x)=>s+x,0);
      // minimum 30 secondes par mouvement
      const units=exercises.map(()=>2);
      let rest=Math.max(0,targetUnits-units.length*2);
      const ideal=weights.map(w=>rest*w/sum);
      for(let i=0;i<units.length;i++){const whole=Math.floor(ideal[i]);units[i]+=whole;rest-=whole;}
      const order=ideal.map((x,i)=>({i,part:x-Math.floor(x)})).sort((a,b)=>b.part-a.part);
      for(let i=0;i<rest;i++)units[order[i%order.length].i]++;
      return exercises.map((x,i)=>({...x,plannedSeconds:units[i]*15}));
    }
    const sportDraftTotalSeconds=computed(()=>sportDraft.value.reduce((sum,x)=>sum+(Number(x.plannedSeconds)||Number(x.seconds)||60),0));
    const sportDraftDoneSeconds=computed(()=>sportDraft.value.filter(x=>x.completed).reduce((sum,x)=>sum+(Number(x.plannedSeconds)||Number(x.seconds)||60),0));
    function sportTimeLabel(seconds){const s=Math.round(Math.max(0,Number(seconds)||0));return `${Math.floor(s/60)} min${s%60?' '+String(s%60).padStart(2,'0')+' s':''}`;}
    function sportPassages(ex){return Math.max(1,Math.ceil((Number(ex.plannedSeconds)||Number(ex.seconds)||60)/Math.max(15,Number(ex.seconds)||60)));}
    function setSportTargetMinutes(value){
      sportMinutes.value=Math.max(10,Math.min(15,Math.round(Number(value)||12)));
      if(sportDraftKind.value==='long'&&sportDraft.value.length){
        sportDraft.value=distributeSportDuration(sportDraft.value,sportMinutes.value);
        sportActualMinutes.value=sportDraftTotalSeconds.value/60;
      }
    }
    function generateSport(kind='mini'){
      sportDraftKind.value=kind;
      if(kind==='long'){sportMinutes.value=12;sportActualMinutes.value=12;}
      if(kind==='game'){
        const options=['Ring Fit Adventure','Just Dance'];
        const previous=sportPick.value?.name;
        const list=options.filter(x=>x!==previous);
        sportPick.value={name:sportRandom(list.length?list:options),minutes:15};sportDraft.value=[];return;
      }
      if(kind==='walk'){
        const items=data.sportLocations.filter(x=>x.active!==false);
        const options=items.filter(x=>x.id!==sportPick.value?.id);
        sportPick.value=sportRandom(options.length?options:items)||null;sportWalkSteps.value='';sportDraft.value=[];return;
      }
      const themeCategories=sportMode.value==='corps'?['genoux','renfo','cardio','mobilite','equilibre','fitness']:sportMode.value==='detente'?['etirement','mobilite','equilibre']:null;
      const all=sportPool.value.filter(x=>sportMode.value==='surprise'||sportMode.value==='mini'||(themeCategories?themeCategories.includes(x.category):x.category===sportMode.value));
      const availableByDuration = kind==='short' || kind==='mini'
        ? all.filter(x => (Number(x.seconds)||60) <= 90)
        : all;
      const fallback=availableByDuration.length ? availableByDuration : (all.length?all:sportPool.value);
      const n=kind==='short'?1:kind==='long'?Math.min(Math.max(4,Math.min(10,Math.trunc(Number(sportLongExerciseCount.value)||8))),fallback.length):Math.min(3,fallback.length);
      const picked=[];
      const available=[...fallback];
      // Dans le mode Surprise, garder le renforcement des genoux présent,
      // sans empêcher les autres mouvements courts.
      if((kind==='mini'||kind==='long') && sportMode.value==='surprise'){
        const knee=available.filter(x=>x.category==='genoux');
        while(picked.length<2 && knee.length){
          const chosen=sportWeightedPick(knee);knee.splice(knee.indexOf(chosen),1);
          picked.push(chosen);available.splice(available.findIndex(x=>x.id===chosen.id),1);
        }
      }
      while(picked.length<n && available.length){const chosen=sportWeightedPick(available);picked.push(chosen);available.splice(available.indexOf(chosen),1);}
      sportDraft.value=kind==='long' ? distributeSportDuration(picked.map(x=>({...x,completed:false})),sportMinutes.value) : picked.map(x=>({...x,completed:false,plannedSeconds:Number(x.seconds)||60}));
      if(kind==='long')sportActualMinutes.value=sportDraftTotalSeconds.value/60;
      sportPick.value=null;
    }
    function replaceSportExercise(index){
      const used=new Set(sportDraft.value.map(x=>x.id));
      const choices=sportPool.value.filter(x=>!used.has(x.id) &&
        (sportMode.value==='surprise'||x.category===sportMode.value) &&
        (!['mini','short'].includes(sportDraftKind.value)||(Number(x.seconds)||60)<=90));
      if(!choices.length){notify('Aucun autre exercice disponible avec ces filtres');return;}
      const newExercise={...sportWeightedPick(choices),completed:false};
      sportDraft.value.splice(index,1,{...newExercise,plannedSeconds:Number(newExercise.seconds)||60});
      if(sportDraftKind.value==='long'){sportDraft.value=distributeSportDuration(sportDraft.value,sportMinutes.value);sportActualMinutes.value=sportDraftTotalSeconds.value/60;}
    }
    function completeSport(){
      const plannedKind=sportDraftKind.value;
      const exercises=sportDraft.value.filter(x=>x.completed);
      const kind=(['mini','long'].includes(plannedKind) && exercises.length<sportDraft.value.length)?'short':plannedKind;
      if((kind==='mini'||kind==='long'||kind==='short')&&!exercises.length){notify('Coche au moins un exercice réalisé');return;}
      if((kind==='game'||kind==='walk')&&!sportPick.value){notify('Choisis une activité');return;}
      if(kind==='walk' && sportWalkSteps.value!=='' && (!Number.isInteger(Number(sportWalkSteps.value)) || Number(sportWalkSteps.value)<0)){notify('Indique un nombre de pas entier positif, ou laisse le champ vide');return;}
      const points=Number(data.sportPoints[kind])||0;
      data.sportSessions.push({id:uid(),date:today.value,createdAt:new Date().toISOString(),kind,
        name:['mini','long','short'].includes(kind)?exercises.map(x=>x.name).join(', '):sportPick.value.name,
        exerciseIds:exercises.map(x=>x.id),steps:kind==='walk' && sportWalkSteps.value!==''?Number(sportWalkSteps.value):null,feedback:clone(sportFeedback),minutes:kind==='game'?Math.max(1,Number(sportPick.value.minutes)||15):kind==='walk'?Math.max(1,Number(sportPick.value.minutes)||20):['mini','long','short'].includes(plannedKind)?(kind==='long'?Math.max(1,Number(sportActualMinutes.value)||sportDraftDoneSeconds.value/60):Math.max(0.25,Math.round(sportDraftDoneSeconds.value/15)/4)):Math.max(1,Number(sportPick.value?.minutes)||1),points});
      sportDraft.value=[];sportPick.value=null;sportFocusOpen.value=false;sportFocusIndex.value=0;Object.assign(sportFeedback,{effort:'ok',discomfort:false,liked:true});notify('Activité enregistrée : +'+points+' points');
    }
    function deleteSportSession(x){if(confirm('Supprimer cette activité et ses points ?'))data.sportSessions=data.sportSessions.filter(y=>y.id!==x.id);}
    function addSportExercise(){const name=sportExerciseForm.name.trim();if(!name)return;data.sportExercises.push({...clone(sportExerciseForm),id:uid(),name,active:true});sportExerciseForm.name='';}
    function removeSportExercise(x){if(confirm('Supprimer cet exercice du catalogue ?'))data.sportExercises=data.sportExercises.filter(y=>y.id!==x.id);}
    function addSportLocation(){const name=sportLocationName.value.trim();if(!name)return;data.sportLocations.push({id:uid(),name,active:true});sportLocationName.value='';}
    function removeSportLocation(x){data.sportLocations=data.sportLocations.filter(y=>y.id!==x.id);}
    const weightForm=reactive({date:today.value,weight:null});
    const weightRecent=computed(()=>[...data.weightEntries].sort((a,b)=>b.date.localeCompare(a.date)));
    const weightLatest=computed(()=>weightRecent.value[0]?.weight??null);
    const weightWeekly=computed(()=>{const map=new Map();for(const x of data.weightEntries){const key=monday(x.date);if(!map.has(key))map.set(key,[]);map.get(key).push(Number(x.weight));}return [...map].sort((a,b)=>a[0].localeCompare(b[0])).map(([week,values])=>({week,average:Math.round(values.reduce((a,b)=>a+b,0)/values.length*10)/10,count:values.length}));});
    function saveWeight(){const v=Number(weightForm.weight);if(!weightForm.date||!Number.isFinite(v)||v<=0||v>500){notify('Poids invalide');return;}const existing=data.weightEntries.find(x=>x.date===weightForm.date);if(existing)existing.weight=v;else data.weightEntries.push({id:uid(),date:weightForm.date,weight:v});weightForm.weight=null;}
    function deleteWeight(x){if(confirm('Supprimer cette mesure ?'))data.weightEntries=data.weightEntries.filter(y=>y.id!==x.id);}
    const foodForm=reactive({open:false,date:'',kind:'lunch',status:'taken',actual:'',category:'',quantity:'ok',container:'',containerRating:'good',health:'unknown'});
    const foodContainerNew=ref('');
    function foodReviewKey(date,kind){return date+'|'+kind;}
    function foodReview(date,kind){return data.foodReviews[foodReviewKey(date,kind)]||null;}
    function quickMealState(date,kind,state){
      const slot=mealSlot(date,kind);
      if(state && !(slot.name||slot.dishId)){notify('Renseigne d’abord le repas.');return;}
      const key=foodReviewKey(date,kind),old=data.foodReviews[key];
      if(!state){setMeal(date,kind,'state','');if(old?.quick===true)delete data.foodReviews[key];return;}
      const status=state==='done'?'taken':'changed';
      if(old?.completed&&!old.quick){
        // Ne pas detruire un bilan detaille par un clic dans le menu rapide.
        notify('Un bilan detaille existe deja : utilise Modifier le bilan.');return;
      }
      const actual=status==='changed'?(old?.actual||''):'';
      data.foodReviews[key]={completed:status==='taken'||!!actual,date,kind,status,actual,category:'',quantity:'unknown',container:'',containerRating:'',health:'unknown',quick:true};
      setMeal(date,kind,'state',state);
    }
    function updateQuickMealActual(date,kind,value){
      const key=foodReviewKey(date,kind),review=data.foodReviews[key];if(!review?.quick||review.status!=='changed')return;
      review.actual=String(value||'').trim();review.completed=!!review.actual;
    }
    function openFoodReview(date,kind,status='taken'){
      const prior=foodReview(date,kind);
      Object.assign(foodForm,{open:true,date,kind,status:prior?.status||status,actual:prior?.actual||'',category:prior?.category||'',quantity:prior?.quantity||'ok',container:prior?.container||data.foodContainers[0]||'',containerRating:prior?.containerRating||'good',health:prior?.health||'unknown'});
      if(status==='changed'&&!prior)foodForm.status='changed';
    }
    function addFoodContainer(){const n=foodContainerNew.value.trim();if(n&&!data.foodContainers.includes(n))data.foodContainers.push(n);if(n)foodForm.container=n;foodContainerNew.value='';}
    function saveFoodReview(){
      if(foodForm.status==='changed'&&!foodForm.actual.trim()){notify('Indique le repas de remplacement');return;}
      if(!foodForm.container){notify('Choisis un récipient');return;}
      const key=foodReviewKey(foodForm.date,foodForm.kind);
      data.foodReviews[key]={completed:true,date:foodForm.date,kind:foodForm.kind,status:foodForm.status,actual:foodForm.status==='changed'?foodForm.actual.trim():'',category:foodForm.category,quantity:foodForm.quantity,container:foodForm.container,containerRating:foodForm.containerRating,health:foodForm.health};
      setMeal(foodForm.date,foodForm.kind,'state',foodForm.status==='changed'?'missed':'done');foodForm.open=false;finishReminderMeal(foodForm.date,foodForm.kind);notify('Bilan du repas enregistré');
    }
    const foodWeekReviews=computed(()=>Object.values(data.foodReviews).filter(x=>x?.completed&&x.date>=monday(today.value)&&x.date<=today.value));
    const foodSummary=computed(()=>{const arr=foodWeekReviews.value;return {total:arr.length,respected:arr.filter(x=>x.status==='taken').length,changed:arr.filter(x=>x.status==='changed').length,quantityOk:arr.filter(x=>x.quantity==='ok').length,balanced:arr.filter(x=>x.health==='balanced').length};});
    const foodReminder=reactive({open:false,date:'',items:[],activeKind:''});
    function checkFoodReminder(){
      const yesterday=sportDateAdd(today.value,-1);
      if(data.foodReminderShown[yesterday])return;
      const items=['lunch','dinner'].filter(kind=>{const slot=mealSlot(yesterday,kind);return (slot.name||slot.dishId)&&!foodReview(yesterday,kind);});
      if(!items.length)return;
      data.foodReminderShown[yesterday]=today.value;
      Object.assign(foodReminder,{open:true,date:yesterday,items,activeKind:''});
    }
    function closeFoodReminder(){foodReminder.open=false;foodReminder.activeKind='';}
    function reviewReminderMeal(kind){
      if(!foodReminder.items.includes(kind))return;
      const date=foodReminder.date;
      foodReminder.activeKind=kind;
      foodReminder.open=false;
      openFoodReview(date,kind);
    }
    function finishReminderMeal(date,kind){
      if(date!==foodReminder.date || kind!==foodReminder.activeKind)return;
      foodReminder.items=foodReminder.items.filter(x=>x!==kind && !foodReview(date,x));
      foodReminder.activeKind='';
      if(foodReminder.items.length)nextTick(()=>{foodReminder.open=true;});
    }
    function cancelFoodReview(){
      foodForm.open=false;
      if(foodReminder.activeKind){foodReminder.activeKind='';foodReminder.open=true;}
    }
    // V84 : le centre des rappels calcule les repas manquants, sans popup ni marquage au chargement.
    // V84 : centre non bloquant. Les anciennes notifications forcees restent desactivees.
    const remindersOpen=ref(false);
    const reminderDraft=reactive({label:'',date:today.value,time:'09:00',repeat:'none'});
    function addCustomReminder(){
      const label=String(reminderDraft.label||'').trim();
      if(!label||!/^\d{4}-\d{2}-\d{2}$/.test(reminderDraft.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderDraft.time)){
        notify('Nom, date et heure valides obligatoires');return;
      }
      data.customReminders.push({id:uid(),label:label.slice(0,160),date:reminderDraft.date,time:reminderDraft.time,repeat:['daily','weekly'].includes(reminderDraft.repeat)?reminderDraft.repeat:'none'});
      reminderDraft.label='';notify('Rappel ajouté');
    }
    function removeCustomReminder(item){
      if(!confirm('Supprimer ce rappel ?'))return;
      data.customReminders=data.customReminders.filter(x=>x.id!==item.id);
    }
    function snoozeReminder(item,hours){
      const n=Number(hours);if(!Number.isFinite(n)||n<1||n>168)return;
      data.reminderSnoozes[item.key]=new Date(Date.now()+n*3600000).toISOString();
    }
    function getCustomReminderOccurrence(item){
      const start=new Date(item.date+'T'+(item.time||'09:00')+':00');
      if(!Number.isFinite(start.getTime()))return null;
      const now=new Date();if(start>now)return null;
      const repeat=item.repeat||'none';const occ=new Date(start);
      if(repeat==='daily'||repeat==='weekly'){
        const step=repeat==='daily'?1:7;
        while(occ.getTime()+step*86400000<=now.getTime())occ.setDate(occ.getDate()+step);
      }
      if(now.getTime()-occ.getTime()>7*86400000)return null;
      const localDate=occ.getFullYear()+'-'+String(occ.getMonth()+1).padStart(2,'0')+'-'+String(occ.getDate()).padStart(2,'0');
      return {key:'custom:'+item.id+':'+localDate,kind:'custom',date:localDate,label:item.label,reminder:item};
    }
    const reminderItems=computed(()=>{
      void nowMinute.value; // actualisation au changement d'heure sans recharger la page
      const items=[];
      const dismissed=data.reminderDismissals||{};
      const yesterday=sportDateAdd(today.value,-1);
      if(!data.moodEntries.some(x=>x.date===yesterday)&&!dismissed['mood:'+yesterday])
        items.push({key:'mood:'+yesterday,kind:'mood',date:yesterday,label:'Humeur du '+yesterday});
      if(new Date().getHours()>=(Number.isInteger(data.moodReminderHour)?data.moodReminderHour:19)&&!data.moodEntries.some(x=>x.date===today.value)&&!dismissed['mood:'+today.value])
        items.push({key:'mood:'+today.value,kind:'mood',date:today.value,label:'Humeur du jour'});
      for(let days=1;days<=7;days++){
        const date=sportDateAdd(today.value,-days);
        for(const kind of ['lunch','dinner']){
          const meal=mealSlot(date,kind),key='meal:'+date+':'+kind;
          if((meal.name||meal.dishId)&&!(meal.state==='done'||(meal.state==='missed'&&foodReview(date,kind)?.completed))&&!foodReview(date,kind)?.completed&&!dismissed[key])
            items.push({key,kind:'meal',date,mealKind:kind,label:(kind==='lunch'?'Déjeuner':'Dîner')+' du '+date});
        }
      }
      for(const alert of deadlineAlerts.value){
        const key='deadline:'+alert.a.id+':'+alert.key;
        if(alert.date>=sportDateAdd(today.value,-7)&&alert.a.status!=='done'&&!dismissed[key])items.push({key,kind:'deadline',date:alert.date,label:'Échéance : '+alert.a.title,alert});
      }
      // Les rappels d'evenements sans lien a un projet ou une tache doivent rester accessibles.
      for(const a of data.appointments){
        if(a.linkedId||a.status==='done'||!a.end||!Array.isArray(a.reminders))continue;
        for(const days of a.reminders){
          if(!Number.isInteger(days)||days<0)continue;
          const date=sportDateAdd(a.end,-days),ack=a.end+':'+days;
          const key='appointment:'+a.id+':'+ack;
          if(date<=today.value&&date>=sportDateAdd(today.value,-7)&&!(a.reminderAcknowledged||[]).includes(ack)&&!dismissed[key])
            items.push({key,kind:'appointment',date,label:'Rendez-vous : '+a.title,appointment:a,ack});
        }
      }
      for(const reminder of data.customReminders||[]){
        const occurrence=getCustomReminderOccurrence(reminder);
        if(occurrence&&!dismissed[occurrence.key])items.push(occurrence);
      }
      return items.filter(item=>{
        const until=new Date((data.reminderSnoozes||{})[item.key]||0).getTime();
        return !Number.isFinite(until)||Date.now()>=until;
      }).slice(0,40);
    });
    function dismissReminder(item){
      if(item.kind==='custom'){data.reminderDismissals[item.key]=today.value;}
      else if(item.kind==='deadline')acknowledgeDeadlineAlert(item.alert);
      else if(item.kind==='appointment'){
        if(!Array.isArray(item.appointment.reminderAcknowledged))item.appointment.reminderAcknowledged=[];
        if(!item.appointment.reminderAcknowledged.includes(item.ack))item.appointment.reminderAcknowledged.push(item.ack);
      } else data.reminderDismissals[item.key]=today.value;
    }
    function openReminder(item){
      if(item.kind==='custom'){notify('Rappel : '+item.label);remindersOpen.value=false;return;}
      if(item.kind==='mood'){setTab('mood');nextTick(()=>openMoodDay(item.date));}
      else if(item.kind==='meal'){setTab('menu');menuTab.value='planning';openFoodReview(item.date,item.mealKind);}
      else if(item.kind==='deadline'){setTab('calendar');openAppointment(item.alert.a);}
      else if(item.kind==='appointment'){setTab('calendar');openAppointment(item.appointment);}
      remindersOpen.value=false;
    }
    // =============== V53 : statistiques descriptives Sport / menu / poids ===============
    const wellnessRange=ref(8);
    const wellnessWeeks=computed(()=>{
      const end=monday(today.value);
      const rows=[];
      for(let i=Math.max(1,Math.min(52,Number(wellnessRange.value)||8))-1;i>=0;i--){
        const week=sportDateAdd(end,-7*i), until=sportDateAdd(week,6);
        const meals=Object.values(data.foodReviews).filter(x=>x?.completed&&x.date>=week&&x.date<=until);
        const acts=data.sportSessions.filter(x=>x.date>=week&&x.date<=until);
        const weights=data.weightEntries.filter(x=>x.date>=week&&x.date<=until&&Number(x.weight)>0);
        const count=meals.length;
        const mean=weights.length ? weights.reduce((n,x)=>n+Number(x.weight),0)/weights.length : null;
        rows.push({week, until, meals:count, respected:meals.filter(x=>x.status==='taken').length,
          changed:meals.filter(x=>x.status==='changed').length,
          quantityOk:meals.filter(x=>x.quantity==='ok').length,
          quantityLess:meals.filter(x=>x.quantity==='less').length,
          quantityMore:meals.filter(x=>x.quantity==='more').length,
          balanced:meals.filter(x=>x.health==='balanced').length,
          average:meals.filter(x=>x.health==='average').length,
          unbalanced:meals.filter(x=>x.health==='unbalanced').length,
          containersGood:meals.filter(x=>x.containerRating==='good').length,
          containersNeutral:meals.filter(x=>x.containerRating==='neutral').length,
          containersBad:meals.filter(x=>x.containerRating==='bad').length,
          activityCount:acts.length,
          minutes:acts.reduce((n,x)=>n+(Number(x.minutes)||0),0),
          steps:acts.filter(x=>x.kind==='walk').reduce((n,x)=>n+(Number(x.steps)||0),0),
          weight:mean===null?null:Math.round(mean*100)/100, weightCount:weights.length});
      }
      return rows;
    });
    const wellnessTotals=computed(()=>wellnessWeeks.value.reduce((a,r)=>{
      for(const key of ['meals','respected','changed','quantityOk','quantityLess','quantityMore','balanced','average','unbalanced','containersGood','containersNeutral','containersBad','activityCount','minutes','steps'])a[key]+=r[key];
      return a;
    },{meals:0,respected:0,changed:0,quantityOk:0,quantityLess:0,quantityMore:0,balanced:0,average:0,unbalanced:0,containersGood:0,containersNeutral:0,containersBad:0,activityCount:0,minutes:0,steps:0}));
    const wellnessFeelGroups=computed(()=>{
      const t=wellnessTotals.value;
      const make=(title,items)=>{
        const known=items.reduce((sum,x)=>sum+x.count,0);
        const unknown=Math.max(0,t.meals-known);
        return {title,total:t.meals,segments:[...items.map(x=>({...x,percent:t.meals?100*x.count/t.meals:0})),
          {label:'Non renseigné',count:unknown,color:'#d4d9d6',percent:t.meals?100*unknown/t.meals:0}]};
      };
      return [
        make('Respect du menu',[{label:'Respecté',count:t.respected,color:'#598c77'},{label:'Remplacé',count:t.changed,color:'#d6a064'}]),
        make('Quantité ressentie',[{label:'Adaptée',count:t.quantityOk,color:'#598c77'},{label:'Pas assez',count:t.quantityLess,color:'#e0b46f'},{label:'Trop',count:t.quantityMore,color:'#b87b86'}]),
        make('Équilibre estimé du plat',[{label:'Plutôt équilibré',count:t.balanced,color:'#598c77'},{label:'À améliorer',count:t.average,color:'#e0b46f'},{label:'Peu équilibré',count:t.unbalanced,color:'#b87b86'}]),
        make('Appréciation du récipient',[{label:'Adapté',count:t.containersGood,color:'#598c77'},{label:'Moyen',count:t.containersNeutral,color:'#e0b46f'},{label:'Pas adapté',count:t.containersBad,color:'#b87b86'}]),
      ];
    });
    // V58 : périodes hebdomadaires ou mensuelles, quatre distributions par période.
    const wellnessGrouping=ref('month');
    const wellnessPeriodRows=computed(()=>{
      const fields=['meals','respected','changed','quantityOk','quantityLess','quantityMore','balanced','average','unbalanced','containersGood','containersNeutral','containersBad'];
      const map=new Map();
      for(const row of wellnessWeeks.value){
        if(wellnessGrouping.value==='week'){
          const entry={key:row.week,label:'Semaine du '+formatDate(row.week)};
          for(const f of fields)entry[f]=row[f];
          map.set(entry.key,entry);
        }
      }
      if(wellnessGrouping.value==='month'){
        const first=wellnessWeeks.value[0]?.week;
        const last=wellnessWeeks.value[wellnessWeeks.value.length-1]?.until;
        if(!first||!last)return [];
        const ensure=(key)=>{
          if(!map.has(key)){const [y,m]=key.split('-').map(Number);const label=new Date(y,m-1,1).toLocaleDateString('fr-FR',{month:'long',year:'numeric'});const r={key,label};for(const f of fields)r[f]=0;map.set(key,r);}
          return map.get(key);
        };
        for(const x of Object.values(data.foodReviews)){
          if(!x?.completed||x.date<first||x.date>last)continue;
          const r=ensure(x.date.slice(0,7));r.meals++;
          if(x.status==='taken')r.respected++;
          if(x.status==='changed')r.changed++;
          if(x.quantity==='ok')r.quantityOk++;
          if(x.quantity==='less')r.quantityLess++;
          if(x.quantity==='more')r.quantityMore++;
          if(x.health==='balanced')r.balanced++;
          if(x.health==='average')r.average++;
          if(x.health==='unbalanced')r.unbalanced++;
          if(x.containerRating==='good')r.containersGood++;
          if(x.containerRating==='neutral')r.containersNeutral++;
          if(x.containerRating==='bad')r.containersBad++;
        }
      }
      return [...map.values()].sort((a,b)=>a.key.localeCompare(b.key));
    });
    const wellnessPeriodCharts=computed(()=>wellnessPeriodRows.value.map(r=>{
      const build=(title,values)=>{
        const known=values.reduce((n,x)=>n+x.count,0);
        const extra=Math.max(0,r.meals-known);
        const all=[...values,{label:'Non renseigné',count:extra,color:'#d4d9d6'}];
        return {title,segments:all.map(x=>({...x,percent:r.meals?100*x.count/r.meals:0}))};
      };
      return {key:r.key,label:r.label,total:r.meals,charts:[
        build('Menu prévu',[{label:'Respecté',count:r.respected,color:'#598c77'},{label:'Changé',count:r.changed,color:'#d6a064'}]),
        build('Quantité ressentie',[{label:'Adaptée',count:r.quantityOk,color:'#598c77'},{label:'Pas assez',count:r.quantityLess,color:'#e0b46f'},{label:'Trop',count:r.quantityMore,color:'#b87b86'}]),
        build('Équilibre du plat',[{label:'Plutôt équilibré',count:r.balanced,color:'#598c77'},{label:'À améliorer',count:r.average,color:'#e0b46f'},{label:'Peu équilibré',count:r.unbalanced,color:'#b87b86'}]),
        build('Récipient',[{label:'Adapté',count:r.containersGood,color:'#598c77'},{label:'Moyen',count:r.containersNeutral,color:'#e0b46f'},{label:'Pas adapté',count:r.containersBad,color:'#b87b86'}]),
      ]};
    }));
    function wellnessPct(num,den){return den?Math.round(100*num/den):0;}
    const wellnessMaxMinutes=computed(()=>Math.max(1,...wellnessWeeks.value.map(x=>x.minutes)));
    const wellnessMaxMeals=computed(()=>Math.max(1,...wellnessWeeks.value.map(x=>x.meals)));
    const wellnessWeightChart=computed(()=>{
      const valid=wellnessWeeks.value.filter(x=>x.weight!==null);
      if(!valid.length)return {points:[],segments:[],labels:[],min:0,max:0};
      const min=Math.floor((Math.min(...valid.map(x=>x.weight))-.5)*10)/10;
      const max=Math.ceil((Math.max(...valid.map(x=>x.weight))+.5)*10)/10;
      const spread=Math.max(0.5,max-min);
      return {min,max,labels:wellnessWeeks.value.map(x=>x.week),
        points:wellnessWeeks.value.map((r,i)=>r.weight===null?null:{x:10+(i/Math.max(1,wellnessWeeks.value.length-1))*380,y:120-((r.weight-min)/spread)*105,week:r.week,weight:r.weight}),
        segments:(()=>{const result=[];let line=[];for(const r of wellnessWeeks.value.map((row,i)=>row.weight===null?null:{x:10+(i/Math.max(1,wellnessWeeks.value.length-1))*380,y:120-((row.weight-min)/spread)*105})){if(r){line.push(`${r.x},${r.y}`);}else if(line.length){result.push(line.join(' '));line=[];}}if(line.length)result.push(line.join(' '));return result;})()};
    });
    const wellnessPaired=computed(()=>wellnessWeeks.value.filter(x=>x.weight!==null && x.meals>0));
    const wellnessStart=computed(()=>wellnessWeeks.value[0]?.week||monday(today.value));
    const wellnessEnd=computed(()=>wellnessWeeks.value[wellnessWeeks.value.length-1]?.until||today.value);
    const wellnessFoodCategories=computed(()=>{
      const counter=new Map();
      for(const x of Object.values(data.foodReviews)){
        if(!x?.completed || x.date<wellnessStart.value || x.date>wellnessEnd.value)continue;
        const key=String(x.category||'Non précisé');counter.set(key,(counter.get(key)||0)+1);
      }
      return [...counter].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);
    });
    const wellnessContainers=computed(()=>{
      const counter=new Map();
      for(const x of Object.values(data.foodReviews)){
        if(!x?.completed || x.date<wellnessStart.value || x.date>wellnessEnd.value)continue;
        const key=String(x.container||'Non précisé');
        if(!counter.has(key))counter.set(key,{name:key,count:0,good:0,neutral:0,bad:0});
        const r=counter.get(key);r.count++;if(['good','neutral','bad'].includes(x.containerRating))r[x.containerRating]++;
      }
      return [...counter.values()].sort((a,b)=>b.count-a.count);
    });
    const wellnessSportTypes=computed(()=>{
      const labels={short:'Mini-flemme',mini:'Mini-séance',long:'Séance longue',game:'Jeu actif',walk:'Balade'};
      const counts=new Map();
      for(const x of data.sportSessions){
        if(x.date<wellnessStart.value||x.date>wellnessEnd.value)continue;
        const name=labels[x.kind]||x.kind||'Autre';counts.set(name,(counts.get(name)||0)+1);
      }
      return [...counts].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);
    });
    const wellnessTrend=computed(()=>{
      const rows=wellnessWeeks.value.filter(x=>x.weight!==null);
      if(rows.length<2)return null;
      return Math.round((rows[rows.length-1].weight-rows[0].weight)*100)/100;
    });
    // Les rapprochements sont descriptifs. Aucune causalité, compensation ou score nutritionnel n'est déduit.
    // =============== fin V52 ===============

    // V59 : courbes de tendances (pourcentages uniquement, séries comparables).
    const wellnessTimeline=computed(()=>{
      const list=wellnessPeriodRows.value||[];
      const width=600,height=200,pad=30;
      const defs=[{key:'respected',name:'Menus respectés',color:'#467b65'},{key:'quantityOk',name:'Quantités adaptées',color:'#d29d4d'},{key:'balanced',name:'Plats évalués positivement',color:'#7772ae'},{key:'containersGood',name:'Récipients adaptés',color:'#bb7787'}];
      const series=defs.map(item=>({...item,points:list.map((r,i)=>{
        if(!r.meals)return null;
        return {x:pad+(list.length<=1?0.5:i/(list.length-1))*(width-pad*2),y:height-pad-(r[item.key]/r.meals)*(height-pad*2),pct:Math.round(r[item.key]/r.meals*100),label:r.label,n:r.meals};
      }),segments:[]}));
      for(const line of series){let group=[];for(const point of line.points){if(point)group.push(point.x+','+point.y);else if(group.length){line.segments.push(group.join(' '));group=[];}}if(group.length)line.segments.push(group.join(' '));}
      return {width,height,labels:list.map(x=>x.label),series};
    });
    const dashboardNav=computed(()=>data.dashboardWidgets.filter(id=>IS_MOBILE||dashboardShouldShow(id)).map(id=>dashboardCatalogue.find(x=>x.id===id)).filter(Boolean).map(x=>({id:x.id,name:x.name})));
    function jumpDashboard(id){nextTick(()=>document.getElementById('dashboard-'+id)?.scrollIntoView({behavior:'smooth',block:'start'}));}
    const goodHabitsHomeOpen = ref(true);
    // V4 : vue mobile légère. Les objets source et règles de calcul restent inchangés.
    const mobileTaskScope=ref('today');
    const mobileTaskQuery=ref('');
    const mobileTaskProject=ref('');
    const mobileTaskCategory=ref('');
    const mobileTaskSort=ref('due');
    const mobileLastDone=ref('');
    const mobileTasks=computed(()=>{
      const q=mobileTaskQuery.value.trim().toLocaleLowerCase('fr');
      return data.tasks.filter(t=>{
        if(t.scope==='work'||t.status==='done')return false;
        const due=taskDue(t);
        const start=t.startDate||'';
        const active=start&&start<=today.value&&(!due||due>=today.value);
        const todayFlag=due===today.value||!!active;
        if(mobileTaskScope.value==='today'&&!todayFlag)return false;
        if(mobileTaskScope.value==='late'&&!(due&&due<today.value))return false;
        if(mobileTaskScope.value==='upcoming'&&!(due&&due>today.value))return false;
        if(mobileTaskProject.value&&t.projectId!==mobileTaskProject.value)return false;
        if(mobileTaskCategory.value&&t.category!==mobileTaskCategory.value)return false;
        if(q){const p=data.projects.find(x=>x.id===t.projectId);
          if(![t.title,t.category,p?.name].some(x=>String(x||'').toLocaleLowerCase('fr').includes(q)))return false;}
        return true;
      }).sort((a,b)=>{
        if(mobileTaskSort.value==='title')return (a.title||'').localeCompare(b.title||'','fr');
        if(mobileTaskSort.value==='project')return (data.projects.find(p=>p.id===a.projectId)?.name||'').localeCompare(data.projects.find(p=>p.id===b.projectId)?.name||'','fr');
        if(mobileTaskSort.value==='points')return (Number(b.points)||0)-(Number(a.points)||0);
        return (taskDue(a)||'9999-12-31').localeCompare(taskDue(b)||'9999-12-31');
      });
    });
    function mobilePostponeTask(t){
      if(!t||t.status==='done')return;
      // Décaler uniquement la date d'échéance ; les dates initiales restent dans le reste du système.
      changeDue(t,dateAdd(today.value,1));
      notify('Tâche reportée à demain');
    }
    const mobileCalendarDays=computed(()=>calMode.value==='day'?[calAnchor.value]:calendarDays.value);
    const badHabitsHomeOpen = ref(true);
    /* V88 : sélection journalière, sans copie ni modification des objets sources. */
    const dailyDate=ref(today.value), dailyPicker=ref(false), dailySearch=ref(''), dailyKind=ref('all');
    const dailyShowPoints=ref(ui.dailyShowPoints!==false);
    watch(dailyShowPoints,v=>{ui.dailyShowPoints=!!v;});
    watch(today,(next,old)=>{if(dailyDate.value===old)dailyDate.value=next;});
    const dailyRefs=computed(()=>data.dailyLists[dailyDate.value]||[]);
    const dailyKey=(kind,id)=>kind+':'+id;
    function dailySource(entry){return (entry.kind==='task'?data.tasks:data.habits).find(x=>x.id===entry.sourceId);}
    function dailyHabitAllowed(h){return !h.malus&&!h.completed&&(!h.endDate||h.endDate>=dailyDate.value)&&(!h.pausedUntil||h.pausedUntil<dailyDate.value)&&(h.startDate||h.createdAt||'0000')<=dailyDate.value;}
    function dailyTaskLabel(t){
      const project=projectName(t.projectId);
      return project?project+' — '+t.title:t.title;
    }
    function dailyIsDone(entry,source){
      if(!source)return false;
      return entry.kind==='task'?source.status==='done'&&(!source.doneAt||source.doneAt<=dailyDate.value):(source.history||[]).includes(dailyDate.value);
    }
    function dailyPoints(entry,source,done){
      if(!source)return null;
      if(entry.kind==='task')return taskValue(source);
      const date=dailyDate.value;
      if(done)return habitAwards(source).find(a=>a.date===date)?.points??null;
      if(date!==today.value||!dailyHabitAllowed(source))return null;
      const candidate={...source,history:[...(source.history||[]),date]};
      const q=habitQuantity(source);
      return Math.round(((habitAwards(candidate).find(a=>a.date===date)?.points??0)+(q?q.done*Math.max(0,Number(source.quantityBonus)||0):0))*100)/100;
    }
    const dailyRows=computed(()=>dailyRefs.value.map(entry=>{
      const source=dailySource(entry),done=dailyIsDone(entry,source);
      const canCheck=!!source&&dailyDate.value===today.value&&(entry.kind==='task'||(!source.malus&&(done||dailyHabitAllowed(source))));
      return {...entry,title:source?(entry.kind==='task'?dailyTaskLabel(source):source.title):'Élément supprimé ou indisponible',done,canCheck,points:dailyPoints(entry,source,done),quantity:!!source?.quantityEnabled&&entry.kind==='habit'};
    }));
    const dailyDoneCount=computed(()=>dailyRows.value.filter(x=>x.done).length);
    const dailyChoices=computed(()=>{
      const date=dailyDate.value,selected=new Set(dailyRefs.value.map(x=>x.id)),q=dailySearch.value.trim().toLocaleLowerCase('fr');
      const rows=[
        ...data.tasks.filter(t=>t.status!=='done'&&taskIsDueOn(t,date)).map(t=>({kind:'task',sourceId:t.id,title:dailyTaskLabel(t),id:dailyKey('task',t.id)})),
        ...data.habits.filter(h=>!h.malus&&habitDueOn(h,date)&&!(h.history||[]).includes(date)).map(h=>({kind:'habit',sourceId:h.id,title:h.title,id:dailyKey('habit',h.id)}))
      ];
      return rows.filter(x=>!selected.has(x.id)&&(dailyKind.value==='all'||x.kind===dailyKind.value)&&String(x.title||'').toLocaleLowerCase('fr').includes(q)).sort((a,b)=>String(a.title).localeCompare(String(b.title),'fr'));
    });
    function dailySetDate(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T12:00:00Z')))return;dailyDate.value=date;dailyCancelDrag();}
    function dailyShift(days){dailySetDate(dateAddSafe(dailyDate.value,days));}
    function dailyAdd(choice){
      if(!choice||!dailyChoices.value.some(x=>x.id===choice.id))return;
      data.dailyLists[dailyDate.value]=[...dailyRefs.value,{id:choice.id,kind:choice.kind,sourceId:choice.sourceId}];
    }
    function dailyRemove(id){data.dailyLists[dailyDate.value]=dailyRefs.value.filter(x=>x.id!==id);}
    function dailyMove(id,target){
      const list=[...dailyRefs.value],from=list.findIndex(x=>x.id===id),to=list.findIndex(x=>x.id===target);
      if(from<0||to<0||from===to)return;
      list.splice(to,0,...list.splice(from,1));data.dailyLists[dailyDate.value]=list;
    }
    function dailyStep(id,offset){const i=dailyRefs.value.findIndex(x=>x.id===id),target=dailyRefs.value[i+offset];if(i>=0&&target)dailyMove(id,target.id);}
    function dailyToggle(row,event){
      // La case reflète toujours la donnée réelle, y compris si une confirmation est annulée.
      const source=dailySource(row);
      if(source&&dailyDate.value===today.value&&row.canCheck){
        if(row.kind==='task'){
          if(source.status==='done'){
            if(confirm('Rouvrir « '+source.title+' » ? Les points seront retirés.'))changeStatus(source,'todo');
          }else if((source.subtasks||[]).some(s=>!s.done)){notify('Valide les sous-tâches dans la page des tâches.');}
          else changeStatus(source,'done');
        }else if(habitDoneToday(source)){undoHabit(source);}
        else if(dailyHabitAllowed(source)){
          if(source.quantityEnabled){
            const current=habitQuantity(source);
            const answer=prompt('Quantité effectuée pour « '+source.title+' » (objectif : '+current.max+') :',String(current.done));
            if(answer===null||answer.trim()===''||!Number.isFinite(Number(answer))||Number(answer)<0||Number(answer)>current.max){if(answer!==null)notify('Quantité invalide');if(event)event.target.checked=habitDoneToday(source);return;}
            const previous=source.dailyQuantities?clone(source.dailyQuantities):null;
            setHabitQuantity(source,'done',Number(answer));
            completeHabit(source);
            if(!habitDoneToday(source)){if(previous===null)delete source.dailyQuantities;else source.dailyQuantities=previous;}
          }else completeHabit(source);
        }
      }
      if(event)event.target.checked=dailyIsDone(row,source);
    }
    // Pointer Events : même poignée pour souris, stylet et doigt, sans bloquer le défilement ailleurs.
    const dailyDrag=ref(''), dailyOver=ref('');
    let dailyPointer=null;
    function dailyStartDrag(id,event){
      if(event.button!==0||!event.isPrimary||dailyPointer!==null)return;
      dailyPointer=event.pointerId;dailyDrag.value=id;dailyOver.value=id;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    function dailyTrackDrag(event){
      if(event.pointerId!==dailyPointer)return;
      const row=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-tq-daily-id]');
      if(row)dailyOver.value=row.getAttribute('data-tq-daily-id');
    }
    function dailyEndDrag(event){
      if(event.pointerId!==dailyPointer)return;
      dailyTrackDrag(event);dailyMove(dailyDrag.value,dailyOver.value);dailyCancelDrag();
    }
    function dailyCancelDrag(){dailyPointer=null;dailyDrag.value='';dailyOver.value='';}

    return {
      dailyDate,dailyPicker,dailySearch,dailyKind,dailyShowPoints,dailyRows,dailyDoneCount,dailyChoices,dailySetDate,dailyShift,dailyAdd,dailyRemove,dailyStep,dailyToggle,dailyDrag,dailyOver,dailyStartDrag,dailyTrackDrag,dailyEndDrag,dailyCancelDrag,
      actionDraft,actionDraftSign,actionNextPoints,actionPeriod,actionPeriodStats,actionsActive,actionAwardTotal,actionGoodToday,actionBadToday,actionRecent,actionCountToday,actionSpentToday,editGoodBadAction,saveGoodBadAction,recordGoodBadAction,undoGoodBadAction,toggleGoodBadArchive,
      v86Period,v86Scope,v86Analytics,downloadV86Csv,localSaveError,localSaveAt,taskTemplateDraft,saveTaskListTemplate,createTasksFromTemplate,processScheduledTaskTemplates,removeTaskListTemplate,fillTaskTemplateFromProject,v85WeeklyTrends,ticketSearch,ticketTypeFilter,ticketStatusFilter,filteredDisplayedTickets,addTicketEvent,extendCooling,reminderDraft,addCustomReminder,removeCustomReminder,snoozeReminder,
      quickWord,quickWordPoints,addQuickWord,ticketTaskSuggestions,frequentTicketTasks,ticketQuickMode,ticketView,coolingTickets,displayedTickets,ticketInCooling,coolingDaysLeft,startCooling,reopenCooling,processCooling,ticketAgeHours,setTicketAgeHours,menuSimple,updateSimpleMeal,quickMealState,updateQuickMealActual,remindersOpen,reminderItems,dismissReminder,openReminder,
      routineDraft,saveRoutine,removeRoutine,routineProgress,routineHabits,routineStatsPeriod,routineStatsAnchor,routineStatsRange,routineStats,ingredientWeekDate,ingredientWeekStart,ingredientWeekEnd,ingredientWeekMeals,selectIngredientWeek,shiftIngredientWeek,groceryExcludedIds,groceryShoppingExists,leftoverDraft,addLeftover,consumeLeftover,planLeftover,removeLeftover,leftoverPlanDate,leftoverPlanKind,planLeftoverSelected,menuIngredientNeeds,addNeededIngredients,moodQuestionDraft,addMoodQuestion,removeMoodQuestion,moodCalendarMonth,moodCalendarDays,moodEntriesForDate,moodQuestionsAnswers,openMoodDay,workStatMonth,plannedPurchaseDraft,plannedPurchaseTotal,addPlannedPurchase,markPurchaseBought,removePlannedPurchase,workDetailed,workStatPeriod,dayView,dayOverview,dayMilestones,nextDeadlineDays,upcomingMilestones,openMilestoneItem,openDayItem,toggleHabitPause,setSubtaskPoints,openChooserChoice,
      wellnessTimeline,globalQuery,globalResults,openGlobalResult,chooserEnergy,chooserKind,chooserChoice,chooserPool,chooserFilteredPool,chooseQuickAction,chooserTime,chooserEffort,chooserOperator,chooserUnknown,chooserTaskDurationLabel,chooserTaskCategoryColor,chooserTaskProjectColor,chooserTaskInfo,chooseAction,dayTasks,dayHabits,contextPeriod,focusTask,startFocus,waitingPersonFilter,waitingPeople,workLoad,notificationItems,dismissNotification,automationRules,envelopeMonth,envelopeRows,envelopeKey,dashboardLive,addFormSubtask,removeFormSubtask,toggleTaskSubtask,
      sportFocusOpen,sportFocusIndex,startSportFocus,closeSportFocus,sportFeedback,sportMode,sportLevel,sportDraft,sportDraftKind,sportMinutes,sportActualMinutes,sportDraftTotalSeconds,sportDraftDoneSeconds,sportTimeLabel,sportPassages,setSportTargetMinutes,sportLongExerciseCount,sportPick,sportWalkSteps,sportProgress,sportHistory,sportPreferenceQuery,sportPreferenceExercises,setSportPreference,sportReminder,walkCycleStart,sportExerciseForm,sportLocationName,generateSport,replaceSportExercise,completeSport,deleteSportSession,addSportExercise,removeSportExercise,addSportLocation,removeSportLocation,weightForm,weightRecent,weightLatest,weightWeekly,saveWeight,deleteWeight,foodForm,foodReview,foodReviewKey,openFoodReview,addFoodContainer,foodContainerNew,saveFoodReview,foodSummary,foodWeekReviews,foodReminder,closeFoodReminder,reviewReminderMeal,cancelFoodReview,wellnessRange,wellnessGrouping,wellnessPeriodCharts,wellnessWeeks,wellnessTotals,wellnessFeelGroups,wellnessPct,wellnessMaxMinutes,wellnessMaxMeals,wellnessWeightChart,wellnessPaired,wellnessTrend,wellnessFoodCategories,wellnessContainers,wellnessSportTypes,
      projectAlterFilter,alterForm,alterTab,alterAssignment,alterActivityDraft,addAlterActivity,removeAlterActivity,alterDayFor,currentAlter,saveAlter,editAlter,removeAlter,assignAlterDay,alterWeekDays,alterReviewQuestions,alterReviewConfigOpen,newAlterReviewQuestion,addAlterReviewQuestion,removeAlterReviewQuestion,moveAlterReviewQuestion,alterReviewForm,uniqueAlterReviews,editAlterReview,dismissAlterReview,saveAlterReview,pendingAlterReview,openPendingAlterReview,moodForm,newMoodType,moodChartDays,moodChart,moodTypeFor,moodEntryTypes,moodTone,moodTypeValue,normalizeMoodOrder,draggedMood,dropMoodType,saveMoodType,removeMoodType,saveMood,editMoodEntry,removeMoodEntry,moodPromptOpen,moodPromptDate,openMoodPrompt,dismissMoodPrompt,nowMinute,dashboardNav,jumpDashboard,dashboardNewNoteType,appointmentWeek,
      ingredientOwnedFilter,pantryExpiring,pantryOverdue,calMode,calAnchor,calendarTitle,calendarDays,appointmentsOn,calendarLayers,calendarTasksOn,calendarMilestonesOn,openCalendarTask,openCalendarMilestone,categoryFor,appointmentUpcoming,appointmentToday,appointmentNext3,weekDate,linkedLabel,reminderChoices,toggleReminder,createLinkedTask,createLinkedProject,pendingDeadlineAlert,acknowledgeDeadlineAlert,moveCalendar,openAppointment,apptForm,saveAppointment,deleteAppointment,apptCategoryName,apptCategoryColor,draggedCategory,draggedAppointment,addAppointmentCategory,renameAppointmentCategory,deleteAppointmentCategory,dropAppointmentCategory,dropAppointment,pendingAppointment,postponeDate,confirmAppointment,rescheduleAppointment,achievementForm,openAchievement,saveAchievement,removeAchievement,sortedHabits,
      ingredientEditId,ingredientEditName,startIngredientEdit,saveIngredientEdit,shoppingEditId,money,suggestedMealDraft,openSuggestedMeal,confirmSuggestedMeal,ticketItemBlocker,validateTicketDependency,groceryExpected,groceryPaid,dashboardCatalogue,dashboardEdit,dashboardDisplayModes,dashboardWidgetMode,dashboardShouldShow,dashboardEssentialSummary,widgetVisible,setWidgetVisible,moveDashboardWidget,dashboardSorted,dashboardDragged,dropDashboardWidget,depPicker,dependencyMatches,dependencyChoices,setTaskDependency,blockingTask,plannerDate,plannerCandidates,plannedTasks,plannedMinutes,availableDishes,suggestionMode,suggestionLeftovers,suggestMeal,groceryTotal,groceryRemaining,successProgress,v29Date,
      dishLevelDraft,addDishLevel,renameDishLevel,deleteDishLevel,dishLevelDragged,reorderDishLevel,dishDifficultyFilter,dishTimeFilter,dishSort,
      randomNoteDraft,randomNoteTypeDraft,randomNoteNewType,randomNoteEditing,randomNoteDragged,randomNoteTypeDragged,randomNoteTypeFilter,randomNoteSearch,randomNoteStatus,toggleRandomNoteFavorite,toggleRandomNoteArchive,randomNoteToTask,addRandomNote,addRandomNoteType,renameRandomNoteType,deleteRandomNoteType,reorderRandomNoteType,deleteRandomNote,dropRandomNote,randomNoteGroups,visibleRandomNotes,taskSuggestFocused,ingredientSuggestFocused,taskSuggestions,ingredientSuggestions,shoppingSuggestions,
      dishEditSearch,toggleDishIngredient,dishCategoryOpen,dishCategoryDragged,dishCategoryIsOpen,toggleDishCategory,reorderDishCategory,ticketWaiting,ticketCreatedLabel,ingredientCategoryOpen,ingredientCategoryDragged,ingredientIsOpen,toggleIngredientCategory,reorderIngredientCategory,deleteIngredientCategory,renameMilestone,ticketColorState,ticketStale,ticketNeedsAction,touchTicket,noteEditing,showArchivedNotes,noteDragged,visibleNotes,toggleNoteArchive,dropNote,menuRulesEditing,dishEditing,dishCategoryNew,dishDragged,ingredientDragged,dishCategoryList,addDishCategory,renameDishCategory,deleteDishCategory,dropDishCategory,dropIngredientCategory,renameIngredientCategory,saveDishEdit,shoppingEstimatedDraft,shoppingPriceItem,shoppingPriceInput,confirmShoppingPrice,finishShopping,
      favoriteDish,addReplacedMealToCatalogue,dishCats,setDishCats,dishFoodTypes,dishCategoryFilter,dishFoodTypeFilter,suggestDishCategory,suggestFoodType,suggestPage,suggestPageSize,suggestedDishPages,paginatedDishes,menuTab,dishQuery,ingredientQuery,dishIngredientQuery,dishIngredientChoices,shoppingQuery,dishDraft,ingredientDraft,ingredientCategoryDraft,newIngredientCategory,ingredientLocationDraft,newIngredientLocation,ingredientLocationList,addIngredientLocation,ingredientCategoryList,groupedDishIngredients,groupedIngredients,groupedShopping,shoppingDraft,shoppingQuantityDraft,shoppingIngredientId,shoppingAddMode,shoppingIngredientSearch,shoppingIngredientChoices,shoppingCategoryDraft,shoppingStoreDraft,shoppingStoreFilter,shoppingView,shoppingGroupBy,shoppingStores,pendingMeal,shoppingVisible,filteredDishes,filteredIngredients,addIngredient,addIngredientCategory,setIngredientOwned,moveShoppingCategory,shoppingCategoryDragged,addIngredientToShopping,addDish,dishName,dishIngredients,assignDish,confirmDishMissing,addShoppingItem,checkShoppingItem,removeShoppingItem,removeDish,removeIngredient,restoreTrash,emptyTrash,todayMeals,mealStats,habitStats,suggestedTasks,refreshPriorities,milestoneDraft,milestoneTaskDraft,milestoneDrag,startMilestoneTaskDrag,endMilestoneTaskDrag,dropTaskIntoMilestone,milestoneTaskLabel,milestoneTasks,milestoneDone,linkMilestoneTask,addMilestone,addMilestoneTask,toggleMilestone,setMilestonePoints,removeMilestone,milestones,weekSummary,
      menuWeekOffset,menuWeekStart,menuWeekDays,mealSlot,setMeal,dragMeal,dropMeal,setMealState,menuDragged,goodHabitsHomeOpen,badHabitsHomeOpen,pausedDashboardHabits,
      // état
      budgetMonth,budgetSection,budgetCategories,budgetCategoryName,reorderDrag,startReorder,dropReorder,cashForm,cashBalance,cashIncome,cashExpenses,addCashEntry,removeCashEntry,moveBudgetCategory,addBudgetCategory,renameBudgetCategory,deleteBudgetCategory,budgetEntryForm,budgetRecurringForm,budgetSwileForm,budgetItems,budgetDisplayItems,budgetSummary,budgetSwileSource,budgetSwileNext,recurringForMonth,money,changeBudgetMonth,monthAfter,addBudgetEntry,addBudgetRecurring,addBudgetSwile,overrideRecurring,resetRecurringOverride,removeBudgetEntry,removeBudgetRecurring,removeBudgetSwile,
      usualDragged,usualNewItem,addUsualList,removeUsualList,showArchivedUsualLists,toggleUsualListArchive,textToUsualList,addUsualHeading,addUsualItem,toggleUsualItem,resetUsualList,deleteUsualItem,startUsualDrag,dropUsualItem,
      addTicketType,deleteTicketType,safeTicketUrl,
      ticketSort,hideWaitingTickets,ticketDragged,ticketDragStart,ticketDrop,ticketDraft,ticketInputs,collapsedTickets,isTicketCollapsed,toggleTicketCollapse,renameTicket,updateTicketItemPoints,openTickets,closedTickets,createTicket,addTicketItem,toggleTicketItem,finishTicket,reopenTicket,removeTicket,removeTicketItem,ticketPoints,ticketItemValue,doneStats,statistics,
      data, ui, view, setTab, pageTitle, today, toast, doneScope, doneRecent, doneArchive, doneCutoff, tabs: TABS, navGroups: NAV_GROUPS, viewMetaOf, notify, dayDiff, activeTasks, hubDay99,hubFit99,hubPis99,hubShift99,hubDayLabel99,loadHub99,hubSport99,sportName99,hubPisItems99,hubPisMaj99,pisUrl99,hubRp99,hubAgenda99,hubNext99,when99,hubGo99,hubBase99,LEARN_STATUS99,LEARN_UNITS99,learnTab99,learnCat99,learnOpen99,learnNotes99,learnPage99,learnEdit99,learnCatsOpen99,learnForm99,learnSess99,learnQuick99,learnNewCat99,learnCourses99,learnCount99,learnCatOf99,learnList99,learnNextList99,learnCur99,learnProg99,learnLast99,learnStale99,openLearnForm99,saveLearnForm99,deleteLearn99,setLearnStatus99,learnStep99,addLearnSession99,delLearnSession99,addLearnCat99,delLearnCat99,learnNoteCourse99,learnNotePage99,openLearnNotes99,addLearnPage99,delLearnPage99,dropLearnPage99,startDragLearnPage99,touchLearnPage99,learnIns99,md99,learnNoteInfo99,RESET99,RESET_GROUPS99,reset99,resetCount99,openReset99,doReset99,upcomingAll97,upcoming97,goUpcoming97,persoUrl97,proj96Tab,proj96Sort,proj96Alter,proj96Open,proj96Draft,proj96Ms,proj96MsOpen,proj96Info,proj96Counts,proj96List,proj96Finished,proj96AddTask,proj96AddMs,proj96MsDate,proj96EditMs,proj96Archive,proj96Delete,proj96SetMs,clearMeal96,setSessionBof96,saveAction96,rpActive96,rpOld96,rpPpSearch96,rpPpAdd96,rpPpDel96,rpMetaOld96,rpImg96,rpImgBad96,homeTaskTab95,homeTaskList95,clearMeal95,mealProposal95,proposeMeals95,rerollMeal95,applyMeals95,checkShop95,finishShopping95,setSessionTotal95,rewardTab95,alter2For95,setAlter2Day95,currentAlter2,actionFormOpen95,openActionForm95,saveAction95,actionsToday95,undoEvent95,rpSave95,rpQuickMeta95,rpQuickAdd95,spoonsNext94,spoonOn94,spoonsHtml94,homeSpoon94,formSpoon94,spend94Edit,editSpend94,saveSpend94,deleteSpend94,fixed94Edit,editFixed94,saveFixed94,deleteFixed94,habitQty94,habitBlocked94,projectName94,pickNoteType94,dishMissing94,pickMeal94,fillMealGaps94,OPT94,optNew94,optItems94,optCount94,optAdd94,optRename94,optDelete94,optSort94,ing94Edit,editIng94,saveIng94,deleteIng94,setDishCat94,lastShop94,finishShopping94,shopToBudget94,setAlterDay94,RP94_STATUSES,RP94_LABEL,RP94_VIEWS,rpStatus94,rpView94,rpEdit94,rpMetaFind94,rpListFor94,rpList94,rpPartners94,rpForm94,rpOpen94,rpTogglePartner94,rpSave94,rpReplied94,rpSetStatus94,rpDelete94,rpSince94,rpDeadline94,RP94_META,rpMetaEdit94,rpMetaOpen94,rpMetaSave94,rpMetaDelete94,rpMetaOld94,rpAvatar94, formatLongDate, taskValue, showLegacy, headerSaveAmount, headerDeposit, euro, shortDate, budget93Tab, monthMoney, fixedGroups, budgetHistory, spend93, addSpend93, fixed93, addFixed93, overdueTasks, postponeOverdueToWeekend, MOOD_FACES, todayMoodEntry, quickMoodSet, homeHabits, homeTasks, toggleHomeTask, toggleHomeHabit, notesTypeFilter, notes93, notesTypeCounts, notes93Visible, textSel, textEdit, textShowArchived, texts93, textCurrent, newText93, listSel, listShowArchived, listNewItem, lists93, listCurrent, newList93, addListItem93, renameList93, fillMealGaps, dishSel, dishIngSearch, dishGroups93, dishIngMatches, createIngredientFromSearch, ingGroups93, shoppingGroupTotal, rewardCat93, rewardIcon, rewardCatColor, rewardCatNames, rewards93, rewardPct, moodMonth93, moodMonthDays, moveMoodMonth, pickMoodDay, agendaMonth93, agendaGrid, moveAgendaMonth, apptsOnDay, apptColor, addApptCategory93, sport93, SPORT93, logSport93, sportWeek93, weightSpark, fitQuestUrl, prepAlterReview, setReviewAlter, lastAlterReviews, alterReviewScore, alterColor,  MOOD_ENERGY, moodDayScore, moodDayEnergy, moodFaceSvg, setMoodDateOffset, dateAdd, catColor, welcomeBackDays, showWelcomeBack, quickAppt, addQuickAppointment, dismissWelcomeBack, quickSpend, spentThisMonth, addQuickSpend, statuses: STATUSES, tagStyle,
      // cloud
      firebaseReady, user, syncState, syncLabel, signIn, signOut,
      // catégories
      categories, rewardCategories, newRewardCategory, addRewardCategory, deleteRewardCategory, categoryForm, openCategoryForm, saveCategory, deleteCategory, categoryUsage, setCategoryColor,
      // urgences & difficultés
      newLevel, levelUsage, addLevel, renameLevel, setLevelColor, moveLevel, deleteLevel,
      // points
      earned, balance, challengeTotal, nextReward, favoriteReward, rewardRemaining, formatPoints, toggleRewardFavorite, depositReward, depositRandomReward, randomRewardCategory, randomRewardExcludeFavorite, randomRewardEligible, withdrawReward, gratitudeTotal, savedTotal, gratitudeDraft, gratitudeMoment, todayGratitude, sortedGratitude, saveGratitude, deleteGratitude, workCategories, newWorkCategory, addWorkCategory, deleteWorkCategory, addWorkDifficulty, deleteWorkDifficulty, addWorkUrgency, deleteWorkUrgency, moveWorkLevel, moveTicketType, balanceForm, openBalanceForm, applyBalance, resetBalance,
      rewardFilters, visibleRewards, groupedRewards, visibleInventory, unusedInventory, usedInventory, rewardClaimCount, setInventoryUsed,
      // filtres
      lowEnergyToday, toggleLowEnergy, lowEnergyItems,
      filters, resetFilters, activeFilterCount, taskDue, todayTasks, upcomingTasks, undatedTasks, allTasks, workTasks, doneTasks, doneWorkTasks, copyForm, copyText, copyTaskTitles,
      // tâches
      quickForm, openQuickForm, toggleQuickForm, addQuickRow, removeQuickRow, applyQuickDue, saveQuick, pastePreview, savePaste,
      taskForm, openTaskForm, toggleTaskForm, saveTask, duplicateTask, deleteTask, changeStatus, changePoints, changeDue, updateTask, projectName, incompleteFilter,incompleteOpen,incompleteFieldOptions,incompleteRequiredFields,toggleIncompleteRequiredField,incompleteDirtyCount,saveAllIncompleteDrafts,cancelAllIncompleteDrafts,taskMissingFields,missingFieldLabels,incompleteTasks,incompleteCount,incompleteDrafts,incompleteDraftValue,setIncompleteDraft,cancelIncompleteDraft,saveIncompleteDraft,dashboardTasksMode,
      selection, toggleSelect, selectMany, deselectMany, editSelected, deleteSelected, bulkForm, saveBulk,
      todayPoints, upcomingPoints,
      // projets
      projectForm, openProjectForm, addDraftTask, saveProject, setProjectColor, projectTasks, projectStats, projectTopUrgency,
      sortedProjects, activeProjects, finishedProjects, setProjectCompleted, isProjectOpen, toggleProjectOpen, setAllProjectsOpen,
      projectSelection, onProjectClick, toggleProjectSelect, selectAllProjects, clearProjectSelection, editSelectedProject, deleteSelectedProjects,
      dragProject, onProjectDragStart, onProjectDragOver, onProjectDrop, onProjectDragEnd, moveProject,
      // récompenses
      rewardForm, openRewardForm, saveReward, addRewardCondition, rewardConditionsMet, canClaimReward, deleteReward, claimReward,
      // inventaire
      invForm, startEditInv, saveInv, deleteInv, refundInv,
      // données
      v80Period,v80Stats,v80Audit,v80RunAudit,v80DownloadReport,
      mobileTaskScope,mobileTaskQuery,mobileTaskProject,mobileTaskCategory,mobileTaskSort,mobileLastDone,mobileTasks,mobilePostponeTask,mobileCalendarDays,
      exportData, importData, resetAll,
      CHALLENGE_KINDS, challengeForm, openChallengeForm,newChallengeFromHabit, saveChallenge, deleteChallenge, toggleChallenge, hideChallengeHome, currentChallenges, challengeHistory, challengeProgress,
      habitForm, habitWeekdays,addHabitProgressionStep,removeHabitProgressionStep,activateHabitProgression,habitProgressionCompleted,openHabitForm, saveHabit, dashboardHabits, habitIsFinished, markHabitFinished, habitDue, habitDoneToday, completeHabit, postponeHabit, completeHabitPast, postponeLateHabit, undoHabitPast, habitPeriodStats, undoHabit, deleteHabit, habitCount, habitAwards, habitLateDays, habitQuantity, setHabitQuantity, habitTotal, habitPenaltiesToday, penalizeHabit, undoHabitPenalty,
      activityForm, randomActivity, pickRandomActivity, openActivityForm, saveActivity, deleteActivity, createFromActivity,
      // utilitaires
      formatDate, mealMode, setMealMode, mealDishSearch, isMealEditing, toggleMealEditing, closeMealEditing, chooseMealDish, clearMealChoice, eveningPreview, renderEveningMarkdown, addTextarea, removeTextarea, openWorkQuickPaste,
    };
  },
});

app.config.errorHandler = (error, instance, info) => {
  console.error('[Todo Quest] Erreur Vue :', info, error);
  let panel = document.getElementById('todo-error-banner');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'todo-error-banner';
    panel.setAttribute('role', 'alert');
    panel.style.cssText = 'position:fixed;bottom:12px;left:12px;right:12px;max-height:35vh;overflow:auto;z-index:99999;padding:12px 16px;background:#fff0f0;border:2px solid #b91c1c;color:#7f1d1d;font:14px Arial,sans-serif;box-shadow:0 4px 14px #0003';
    document.body.appendChild(panel);
  }
  panel.textContent = 'Todo Quest : erreur sur la page. ' + (error?.message || String(error)) + ' (section : ' + info + '). Copie ce message pour le diagnostic. Tes données ne sont pas supprimées.';
};
app.component('task-list', TaskList);
app.mount('#app');
