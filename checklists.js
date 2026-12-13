// Mission checklists: chapters with story, optional and side missions, plus 100% completion requirements.
// Templates live in assets/checklists/*.json and are loaded on demand. The game keeps only its own state in
// game.checklist = { template?, templateVersion?, done:{id:timestamp}, counts:{id:number}, revealed:[id],
// revealedSections:[id], revealAll?, progressMode:'story'|'all'|'manual', custom?:{sections:[{id,name,items}]} }.
const checklistTemplates={
  gta6:{file:'assets/checklists/gta6.json?v=missions1',match:['grand theft auto vi','grand theft auto 6','gta vi','gta 6','gta6']},
};
const checklistModes=['story','all','manual'];
const checklistKinds=['story','optional','side','requirement'];
const checklistLoads=new Map();
const checklistLoaded=new Map();
let checklistFilter='all';
let checklistWho='';
let checklistHideDone=false;
let checklistUndo;

function checklistText(value) {
  return String(value??'').normalize('NFKD').toLowerCase().replace(/[̀-ͯ™®©]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

function checklistTemplateId(game) {
  if(game?.checklist?.template&&Object.hasOwn(checklistTemplates,game.checklist.template))return game.checklist.template;
  const title=checklistText(game?.title);
  if(!title)return '';
  for(const [id,entry] of Object.entries(checklistTemplates)){
    if(entry.match.some(name=>title===name||title.startsWith(name+' ')))return id;
  }
  return '';
}

function loadChecklistTemplate(id) {
  if(!Object.hasOwn(checklistTemplates,id))return Promise.reject(Error('Unknown checklist'));
  if(!checklistLoads.has(id)){
    checklistLoads.set(id,fetch(checklistTemplates[id].file,{signal:AbortSignal.timeout(8000)})
      .then(response=>{if(!response.ok)throw Error('Checklist unavailable');return response.json()})
      .then(template=>{checklistLoaded.set(id,template);return template})
      .catch(error=>{checklistLoads.delete(id);throw error}));
  }
  return checklistLoads.get(id);
}

function newChecklist(game,template) {
  const progress=game.runs?.[game.system]?.progress||0;
  const list={done:{},counts:{},revealed:[],revealedSections:[],progressMode:progress>0?'manual':'story'};
  if(template){list.template=template.id;list.templateVersion=template.version}
  return list;
}

// Sections and items of the template followed by the player's own lists. Items can appear in two sections
// (a Strangers & Freaks quest is also an optional mission of its chapter); their state is shared through the id.
function checklistModel(game,template) {
  const sections=[...(template?.sections||[]),...(game.checklist?.custom?.sections||[]).map(section=>({...section,type:'custom',spoiler:false}))];
  const items=new Map();
  for(const section of sections)for(const item of section.items)if(!items.has(item.id))items.set(item.id,{...item,section:section.id});
  return {template,sections,items};
}

const missionDone=(list,id)=>Boolean(list?.done?.[id]);

function nextStoryMission(model,list) {
  for(const section of model.sections){
    if(section.type!=='chapter'&&section.type!=='custom')continue;
    const item=section.items.find(entry=>entry.kind==='story'&&!missionDone(list,entry.id));
    if(item)return item;
  }
  return null;
}

function requirementValue(item,model,list) {
  if(item.auto==='story'){
    const story=[...model.items.values()].filter(entry=>entry.kind==='story');
    return story.length&&story.every(entry=>missionDone(list,entry.id))?1:0;
  }
  const stored=Number(list?.counts?.[item.id])||0;
  if(item.auto==='optional'){
    const done=[...model.items.values()].filter(entry=>['optional','side'].includes(entry.kind)&&missionDone(list,entry.id)).length;
    return Math.max(stored,done);
  }
  return stored;
}

function requirementFraction(item,model,list) {
  if(item.auto==='story')return requirementValue(item,model,list);
  const target=item.target||1;
  return Math.min(1,requirementValue(item,model,list)/target);
}

function checklistStats(model,list) {
  const unique=[...model.items.values()];
  const count=kinds=>{
    const rows=unique.filter(item=>kinds.includes(item.kind));
    return {done:rows.filter(item=>missionDone(list,item.id)).length,total:rows.length};
  };
  const requirements=unique.filter(item=>item.kind==='requirement');
  const completion=requirements.length?requirements.reduce((sum,item)=>sum+requirementFraction(item,model,list),0)/requirements.length:null;
  return {story:count(['story']),side:count(['optional','side']),requirements:requirements.length,completion};
}

function sectionStats(section,model,list) {
  if(section.type==='completion'){
    const rows=section.items;
    return {done:rows.filter(item=>requirementFraction(item,model,list)>=1).length,total:rows.length};
  }
  return {done:section.items.filter(item=>missionDone(list,item.id)).length,total:section.items.length};
}

function checklistProgress(model,list) {
  const stats=checklistStats(model,list);
  if(list?.progressMode==='all'&&stats.completion!==null)return Math.floor(stats.completion*100);
  const pool=stats.story.total?stats.story:stats.side;
  return pool.total?Math.floor(pool.done/pool.total*100):0;
}

function applyChecklistProgress(game,model) {
  const list=game.checklist;
  if(!list||list.progressMode==='manual')return;
  const run=game.runs[game.system];
  if(run)run.progress=checklistProgress(model,list);
}

function missionRevealed(list,section,item,nextId) {
  if(!section.spoiler||item.kind==='requirement')return true;
  if(missionDone(list,item.id)||item.id===nextId)return true;
  return Boolean(list?.revealAll||list?.revealedSections?.includes(section.id)||list?.revealed?.includes(item.id));
}

function missionVisible(item,list) {
  if(checklistHideDone&&item.kind!=='requirement'&&missionDone(list,item.id))return false;
  if(checklistWho&&item.who&&item.who!==checklistWho)return false;
  return true;
}

function sectionVisible(section) {
  if(checklistFilter==='story')return section.type==='chapter'||section.type==='custom';
  if(checklistFilter==='side')return section.type==='side'||section.type==='chapter'||section.type==='custom';
  if(checklistFilter==='completion')return section.type==='completion';
  return true;
}

function itemMatchesFilter(item) {
  if(checklistFilter==='story')return item.kind==='story';
  if(checklistFilter==='side')return item.kind==='optional'||item.kind==='side';
  return true;
}

function missionTags(item,section) {
  const tags=[];
  if(item.who)tags.push(esc(item.who));
  if(item.heist&&section.type==='chapter')tags.push(esc(item.heist));
  if(item.group&&section.type!=='side')tags.push(esc(item.group));
  if(item.kind==='optional'&&section.type==='chapter')tags.push(t('opcjonalna'));
  if(item.solo)tags.push(t('solo'));
  if(item.night)tags.push(t('w nocy'));
  if(item.edition)tags.push('Ultimate Edition');
  const warn=item.missable||item.timed?'<span class="mission-warn" title="'+t('Można przegapić')+'">⌛</span>':'';
  return warn+(tags.length?'<small>'+tags.join(' · ')+'</small>':'');
}

// A run of hidden missions shows as one row; tapping it reveals the first of them.
function hiddenMissionRow(run) {
  const first=run[0].index+1,last=run.at(-1).index+1;
  const label=run.length===1?t('Misja')+' '+first+' · '+t('ukryta'):t('Misje')+' '+first+'–'+last+' · '+t('ukryte')+' ('+run.length+')';
  const warn=run.some(({item})=>item.missable||item.timed)?'<span class="mission-warn" title="'+t('Można przegapić')+'">⌛</span>':'';
  return '<div class="mission-row is-hidden">'+
    '<button type="button" data-act="mission-reveal:'+esc(run[0].item.id)+'" aria-label="'+esc(t('Odkryj misję')+' '+first)+'">'+
    '<span>'+label+'</span>'+warn+'<small>'+t(run.length===1?'Stuknij, aby odkryć':'Stuknij, aby odkryć następną')+'</small></button></div>';
}

function missionRows(rows,section,list,nextId) {
  let html='',run=[];
  const flush=()=>{if(run.length)html+=hiddenMissionRow(run);run=[]};
  for(const row of rows){
    if(!missionRevealed(list,section,row.item,nextId)){run.push(row);continue}
    flush();
    html+=missionRow(row.item,section,list,nextId);
  }
  flush();
  return html;
}

function missionRow(item,section,list,nextId) {
  const done=missionDone(list,item.id);
  return '<label class="mission-row'+(item.id===nextId?' is-next':'')+'">'+
    '<input type="checkbox" data-mission="'+esc(item.id)+'"'+(done?' checked':'')+'>'+
    '<span class="mission-name">'+esc(item.name)+(item.hint?' <em>'+esc(item.hint)+'</em>':'')+'</span>'+missionTags(item,section)+'</label>';
}

function requirementRow(item,model,list) {
  const locale=new Intl.NumberFormat(appLocale());
  if(item.auto==='story'){
    const done=requirementValue(item,model,list)>=1;
    return '<div class="mission-row requirement'+(done?' is-complete':'')+'"><span class="mission-name">'+esc(item.name)+'</span>'+
      '<small>'+t(done?'Fabuła ukończona':'Liczone z misji fabularnych')+'</small></div>';
  }
  const value=requirementValue(item,model,list);
  const money=item.unit==='usd';
  const target=(money?'$':'')+locale.format(item.target)+(item.total&&item.total!==item.target?' / '+locale.format(item.total):'');
  const complete=value>=item.target;
  return '<div class="mission-row requirement'+(complete?' is-complete':'')+'">'+
    '<span class="mission-name">'+esc(item.name)+'<small>'+t('Cel')+': '+target+(item.auto==='optional'?' · '+t('wlicza odhaczone misje'):'')+'</small></span>'+
    '<span class="mission-counter"><input type="number" inputmode="numeric" min="0" step="'+(money?1000:1)+'"'+(item.total?' max="'+item.total+'"':'')+
    ' value="'+value+'" data-mission-count="'+esc(item.id)+'" aria-label="'+esc(item.name)+'">'+
    (money?'':'<button type="button" data-act="mission-plus:'+esc(item.id)+'" aria-label="'+esc('+1 · '+item.name)+'">+1</button>')+'</span></div>';
}

function sectionTitle(section,model,list,nextId) {
  return t(section.name);
}

function checklistSection(section,model,list,nextId) {
  if(!sectionVisible(section))return '';
  const rows=section.items.map((item,index)=>({item,index})).filter(({item})=>itemMatchesFilter(item)&&missionVisible(item,list));
  if(!rows.length&&checklistHideDone)return '';
  const stats=sectionStats(section,model,list);
  const percent=stats.total?Math.round(stats.done/stats.total*100):0;
  const current=section.items.some(item=>item.id===nextId);
  const hidden=section.spoiler&&section.items.some(item=>!missionRevealed(list,section,item,nextId));
  let body='';
  if(section.type==='side'&&section.groups){
    for(const group of section.groups){
      const members=rows.filter(({item})=>item.group===group.name);
      if(!members.length)continue;
      body+='<h4>'+esc(group.name)+(group.trophy?' <small>'+t('liczy się do trofeum')+'</small>':'')+'</h4>'+
        missionRows(members,section,list,nextId);
    }
  } else {
    body=section.type==='completion'?rows.map(({item})=>requirementRow(item,model,list)).join(''):missionRows(rows,section,list,nextId);
  }
  return '<details class="mission-section"'+(current||section.type==='completion'&&checklistFilter==='completion'?' open':'')+' data-section="'+esc(section.id)+'">'+
    '<summary><span>'+esc(sectionTitle(section,model,list,nextId))+'</span><span class="mission-count">'+stats.done+' / '+stats.total+'</span>'+bar(percent)+'</summary>'+
    (hidden?'<div class="actions">'+btn(t('Odkryj rozdział'),'mission-reveal-section:'+section.id)+'</div>':'')+
    (body||'<p class="muted">'+t('Brak pozycji dla tych filtrów.')+'</p>')+'</details>';
}

function checklistFilters(model) {
  const filters=[['all','Wszystko'],['story','Fabuła'],['side','Poboczne']];
  if(model.sections.some(section=>section.type==='completion'))filters.push(['completion','100%']);
  const who=[...new Set([...model.items.values()].map(item=>item.who).filter(Boolean))];
  return '<div class="mission-filters" role="group" aria-label="'+t('Filtr misji')+'">'+
    filters.map(([id,label])=>'<button type="button" data-act="mission-filter:'+id+'" aria-pressed="'+(checklistFilter===id)+'">'+t(label)+'</button>').join('')+
    (who.length?who.map(name=>'<button type="button" data-act="mission-who:'+esc(name)+'" aria-pressed="'+(checklistWho===name)+'">'+esc(name)+'</button>').join(''):'')+
    '<button type="button" data-act="mission-hide-done" aria-pressed="'+checklistHideDone+'">'+t('Ukryj zaliczone')+'</button></div>';
}

function checklistSummary(game,model,list) {
  const stats=checklistStats(model,list);
  const locale=new Intl.NumberFormat(appLocale());
  const mode=list?.progressMode||'story';
  const modes={story:'Z misji fabularnych',all:'Z wymagań 100%',manual:'Ręcznie'};
  const available=checklistModes.filter(id=>id!=='all'||stats.requirements);
  return '<div class="mission-summary">'+
    '<p><strong>'+stats.story.done+' / '+stats.story.total+'</strong> '+t('fabuła')+
    ' · <strong>'+stats.side.done+' / '+stats.side.total+'</strong> '+t('opcjonalne i poboczne')+
    (stats.completion!==null?' · <strong>'+locale.format(Math.floor(stats.completion*100))+'%</strong> '+t('wymagań 100%'):'')+'</p>'+
    '<label class="mission-mode">'+t('Procent przejścia')+'<select id="mission-mode">'+
    available.map(id=>'<option value="'+id+'"'+(id===mode?' selected':'')+'>'+t(modes[id])+'</option>').join('')+'</select></label></div>';
}

function missionsPanel(game) {
  const templateId=checklistTemplateId(game);
  const template=templateId?checklistLoaded.get(templateId):null;
  if(templateId&&!template){
    loadChecklistTemplate(templateId).then(()=>refreshMissionsPanel(game)).catch(()=>{
      const target=app.querySelector('#missions-panel');
      if(target)target.innerHTML='<p class="muted" role="status">'+t('Nie udało się wczytać listy misji. Spróbuj ponownie później.')+'</p>';
    });
    return '<section class="panel feature-panel missions" id="missions-panel"><h2>'+t('Misje')+'</h2><p class="muted" role="status">'+t('Wczytuję listę misji…')+'</p></section>';
  }
  return '<section class="panel feature-panel missions" id="missions-panel">'+missionsPanelContent(game,template)+'</section>';
}

function missionsPanelContent(game,template) {
  const list=game.checklist;
  const model=checklistModel(game,template);
  const header='<div class="row"><h2>'+t('Misje')+'</h2><div class="actions">'+btn(t('Wklej listę'),'mission-paste')+'</div></div>';
  if(!model.sections.length){
    return header+'<p class="muted">'+t('Ta gra nie ma jeszcze gotowej listy misji. Wklej listę z poradnika: linia zaczynająca się od # to rozdział, każda kolejna linia to misja.')+'</p>';
  }
  const next=nextStoryMission(model,list);
  const hiddenAny=model.sections.some(section=>section.spoiler&&section.items.some(item=>!missionRevealed(list,section,item,next?.id)));
  const spoilerActions=model.sections.some(section=>section.spoiler)?
    '<div class="actions mission-spoilers">'+(hiddenAny?btn(t('Pokaż wszystkie nazwy'),'mission-reveal-all'):'')+
    (list?.revealAll||list?.revealed?.length||list?.revealedSections?.length?btn(t('Ukryj ponownie'),'mission-hide-all'):'')+'</div>':'';
  const undo=checklistUndo&&checklistUndo.gameId===game.id?
    '<p class="mission-undo" role="status">'+t('Zaliczone')+': '+esc(checklistUndo.name)+' '+btn(t('Cofnij'),'mission-undo')+'</p>':'<p class="mission-undo" role="status"></p>';
  const source=template?.sources?.length?'<p class="muted mission-source">'+t('Lista')+': '+
    template.sources.map(item=>'<a href="'+esc(web(item.url))+'" target="_blank" rel="noopener noreferrer">'+esc(item.name)+'</a>').join(', ')+
    (template.checkedAt?' · '+esc(template.checkedAt):'')+'</p>':'';
  const custom=list?.custom?.sections?.length?'<div class="actions">'+btn(t('Usuń moją listę'),'mission-custom-remove')+'</div>':'';
  return header+checklistSummary(game,model,list)+
    (next?'<p class="mission-next"><span>'+t('Następna misja')+'</span><strong>'+esc(next.name)+'</strong></p>':'')+
    checklistFilters(model)+spoilerActions+undo+
    model.sections.map(section=>checklistSection(section,model,list,next?.id)).join('')+custom+source;
}

function refreshMissionsPanel(game) {
  const target=app.querySelector('#missions-panel');
  if(!target||active()?.id!==game.id)return;
  const open=new Set([...target.querySelectorAll('details.mission-section[open]')].map(item=>item.dataset.section));
  const focused=document.activeElement&&target.contains(document.activeElement)?
    (document.activeElement.dataset.mission?'[data-mission="'+CSS.escape(document.activeElement.dataset.mission)+'"]':
     document.activeElement.dataset.missionCount?'[data-mission-count="'+CSS.escape(document.activeElement.dataset.missionCount)+'"]':
     document.activeElement.dataset.act?'[data-act="'+CSS.escape(document.activeElement.dataset.act)+'"]':''):'';
  const templateId=checklistTemplateId(game);
  target.innerHTML=missionsPanelContent(game,templateId?checklistLoaded.get(templateId):null);
  for(const details of target.querySelectorAll('details.mission-section'))if(open.has(details.dataset.section))details.open=true;
  if(focused)target.querySelector(focused)?.focus({preventScroll:true});
}

function currentChecklist(game) {
  const templateId=checklistTemplateId(game);
  const template=templateId?checklistLoaded.get(templateId):null;
  game.checklist??=newChecklist(game,template);
  const list=game.checklist;
  list.done??={};list.counts??={};list.revealed??=[];list.revealedSections??=[];
  if(!checklistModes.includes(list.progressMode))list.progressMode='story';
  return {list,model:checklistModel(game,template)};
}

function saveChecklist(game,model) {
  applyChecklistProgress(game,model);
  persist();
  refreshMissionsPanel(game);
}

function setMissionDone(game,id,done) {
  const {list,model}=currentChecklist(game);
  const item=model.items.get(id);
  if(!item||item.kind==='requirement')return;
  if(done)list.done[id]=Date.now();
  else delete list.done[id];
  checklistUndo=done?{gameId:game.id,id,name:item.name}:undefined;
  saveChecklist(game,model);
}

function setRequirementCount(game,id,value) {
  const {list,model}=currentChecklist(game);
  const item=model.items.get(id);
  if(!item||item.kind!=='requirement'||item.auto==='story')return;
  const limit=item.total||Number.MAX_SAFE_INTEGER;
  const number=Math.max(0,Math.min(limit,Math.round(Number(value)||0)));
  if(number)list.counts[id]=number;
  else delete list.counts[id];
  saveChecklist(game,model);
}

// Parses a pasted list: "# Name" starts a section, every other line is a mission.
// Lines starting with "Optional", "Opcjonalna", "Side" or "Poboczna" become optional missions.
function parseChecklistText(text,makeId=()=>crypto.randomUUID()) {
  const sections=[];
  let section;
  for(const raw of String(text).split(/\r?\n/)){
    const line=raw.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s*/i,'').trim();
    if(!line)continue;
    if(/^#+\s*/.test(raw.trim())){
      const name=raw.trim().replace(/^#+\s*/,'').slice(0,120);
      if(!name)continue;
      section={id:'u-'+makeId(),name,items:[]};
      sections.push(section);
      continue;
    }
    if(!section){section={id:'u-'+makeId(),name:t('Moja lista'),items:[]};sections.push(section)}
    if(section.items.length>=500)continue;
    const optional=/^(optional|opcjonalna|opcjonalne|side|poboczna|poboczne)\b\s*[-–—:]?\s*/i;
    const kind=optional.test(line)?'optional':'story';
    const name=line.replace(optional,'').slice(0,160)||line.slice(0,160);
    section.items.push({id:'u-'+makeId(),name,kind});
  }
  return sections.filter(item=>item.items.length).slice(0,40);
}

function openChecklistPaste(game) {
  openForm(t('Wklej listę misji'),'<p class="muted">'+t('Linia zaczynająca się od # to rozdział. Każda kolejna linia to misja. Dopisz „Optional –” na początku misji opcjonalnej.')+'</p>'+
    '<label>'+t('Lista')+'<textarea name="list" rows="10" required placeholder="# Rozdział 1&#10;Pierwsza misja&#10;Optional – Misja poboczna"></textarea></label>',data=>{
    const sections=parseChecklistText(data.get('list'));
    if(!sections.length)throw Error(t('Nie znaleziono żadnej misji.'));
    const {list,model}=currentChecklist(game);
    list.custom={sections:[...(list.custom?.sections||[]),...sections]};
    applyChecklistProgress(game,checklistModel(game,model.template));
  });
}

function missionAction(game,act) {
  if(act==='mission-paste'){openChecklistPaste(game);return true}
  if(act.startsWith('mission-filter:')){
    const value=act.slice(15);
    if(['all','story','side','completion'].includes(value))checklistFilter=value;
    refreshMissionsPanel(game);return true;
  }
  if(act.startsWith('mission-who:')){
    const value=act.slice(12);
    checklistWho=checklistWho===value?'':value;
    refreshMissionsPanel(game);return true;
  }
  if(act==='mission-hide-done'){checklistHideDone=!checklistHideDone;refreshMissionsPanel(game);return true}
  if(act==='mission-undo'){
    if(checklistUndo?.gameId===game.id)setMissionDone(game,checklistUndo.id,false);
    checklistUndo=undefined;refreshMissionsPanel(game);return true;
  }
  if(act.startsWith('mission-plus:')){
    const id=act.slice(13);
    const {list,model}=currentChecklist(game);
    const item=model.items.get(id);
    if(item)setRequirementCount(game,id,requirementValue(item,model,list)+1);
    return true;
  }
  const {list,model}=currentChecklist(game);
  if(act.startsWith('mission-reveal:')){
    const id=act.slice(15);
    if(model.items.has(id)&&!list.revealed.includes(id))list.revealed.push(id);
  } else if(act.startsWith('mission-reveal-section:')){
    const id=act.slice(23);
    if(model.sections.some(section=>section.id===id)&&!list.revealedSections.includes(id))list.revealedSections.push(id);
  } else if(act==='mission-reveal-all'){
    list.revealAll=true;
  } else if(act==='mission-hide-all'){
    list.revealAll=false;list.revealed=[];list.revealedSections=[];
  } else if(act==='mission-custom-remove'){
    if(!window.confirm(t('Usunąć Twoją wklejoną listę misji razem z jej odhaczeniami?')))return true;
    for(const section of list.custom?.sections||[])for(const item of section.items)delete list.done[item.id];
    delete list.custom;
  } else return false;
  saveChecklist(game,checklistModel(game,model.template));
  return true;
}

function changeChecklistMode(game,mode) {
  if(!checklistModes.includes(mode))return;
  const {list,model}=currentChecklist(game);
  list.progressMode=mode;
  applyChecklistProgress(game,model);
  persist();
  render();
}

function checklistProgressLocked(game) {
  return Boolean(game?.checklist&&game.checklist.progressMode!=='manual');
}

function validChecklist(value) {
  const plainObject=item=>item&&typeof item==='object'&&!Array.isArray(item);
  const id=item=>typeof item==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(item);
  const text=(item,max)=>typeof item==='string'&&item.length>0&&item.length<=max;
  if(!plainObject(value)||!plainObject(value.done)||!plainObject(value.counts))return false;
  if(value.template!==undefined&&!id(value.template))return false;
  if(value.templateVersion!==undefined&&!Number.isInteger(value.templateVersion))return false;
  if(!checklistModes.includes(value.progressMode))return false;
  if(value.revealAll!==undefined&&typeof value.revealAll!=='boolean')return false;
  for(const key of ['revealed','revealedSections'])if(!Array.isArray(value[key])||!value[key].every(id))return false;
  if(!Object.entries(value.done).every(([key,at])=>id(key)&&Number.isFinite(at)&&at>=0))return false;
  if(!Object.entries(value.counts).every(([key,count])=>id(key)&&Number.isFinite(count)&&count>=0))return false;
  if(value.custom!==undefined){
    if(!plainObject(value.custom)||!Array.isArray(value.custom.sections))return false;
    for(const section of value.custom.sections){
      if(!plainObject(section)||!id(section.id)||!text(section.name,120)||!Array.isArray(section.items))return false;
      if(!section.items.every(item=>plainObject(item)&&id(item.id)&&text(item.name,160)&&checklistKinds.includes(item.kind)&&item.kind!=='requirement'))return false;
    }
  }
  return true;
}
