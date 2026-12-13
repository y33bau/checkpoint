import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {test} from 'node:test';

const template=JSON.parse(readFileSync(new URL('../assets/checklists/gta6.json',import.meta.url),'utf8'));

function load(globals={}) {
  const context=createContext({
    URL,AbortSignal,Intl,crypto,
    appLocale:()=>'pl',t:label=>label,esc:value=>String(value??''),web:value=>value,bar:()=>'',btn:()=>'',
    systems:['Xbox','Steam','PlayStation','Nintendo','PC'],statuses:['Gram','W kolejce','Ukończona'],
    persist(){},render(){},savePreferences(){},app:{querySelector:()=>null},active:()=>null,
    location:{hash:''},featuredGame:()=>null,games:[],preferences:{},
    ...globals,
  });
  for(const file of ['gta-art.js','checklists.js','media.js'])runInContext(readFileSync(new URL('../'+file,import.meta.url),'utf8'),context);
  runInContext('this.loaded=checklistLoaded',context);
  context.loaded.set('gta6',template);
  return context;
}

const gta=(extra={})=>({id:'g1',title:'Grand Theft Auto VI',system:'PlayStation',catalog:'Moje gry',status:'Gram',
  runs:{PlayStation:{progress:0,goal:'',sessions:[]}},scores:[],maps:[],tasks:[],...extra});

test('the GTA 6 template has unique ids per section, known kinds and the full 100% list',()=>{
  const kinds=new Set(['story','optional','side','requirement']);
  const all=new Map();
  for(const section of template.sections){
    const ids=new Set();
    for(const item of section.items){
      assert.match(item.id,/^[a-zA-Z0-9_-]{1,80}$/);
      assert(!ids.has(item.id),item.id);
      ids.add(item.id);
      assert(kinds.has(item.kind),item.kind);
      if(all.has(item.id))assert.equal(all.get(item.id),item.name,'shared ids keep the same name');
      all.set(item.id,item.name);
    }
  }
  const sections=template.sections.map(section=>section.id);
  assert.deepEqual(sections,['prologue','c1','c2','c3','c4','c5','strangers','h-tasks','h-exploration','h-discovery']);
  const requirements=template.sections.filter(section=>section.type==='completion').flatMap(section=>section.items);
  assert.equal(requirements.length,35);
  assert(requirements.every(item=>item.auto||Number.isInteger(item.target)));
});

test('the template matches GTA 6 titles but not other GTA games',()=>{
  const {checklistTemplateId}=load();
  assert.equal(checklistTemplateId({title:'Grand Theft Auto VI'}),'gta6');
  assert.equal(checklistTemplateId({title:'GTA 6'}),'gta6');
  assert.equal(checklistTemplateId({title:'Grand Theft Auto V'}),'');
  assert.equal(checklistTemplateId({title:'Grand Theft Auto: Vice City'}),'');
});

test('ticking missions computes story and 100% progress, and manual mode leaves progress alone',()=>{
  const context=load();
  const game=gta();
  context.setMissionDone(game,'prologue-prologue',true);
  assert.equal(game.checklist.progressMode,'story');
  assert.equal(game.checklist.template,'gta6');
  assert(game.checklist.done['prologue-prologue']>0);
  const model=context.checklistModel(game,template);
  const story=[...model.items.values()].filter(item=>item.kind==='story');
  for(const item of story.slice(0,Math.ceil(story.length/2)))context.setMissionDone(game,item.id,true);
  assert.equal(game.runs.PlayStation.progress,Math.floor(Math.ceil(story.length/2)/story.length*100));
  context.changeChecklistMode(game,'all');
  assert(game.runs.PlayStation.progress<10);
  context.changeChecklistMode(game,'manual');
  game.runs.PlayStation.progress=42;
  context.setMissionDone(game,story.at(-1).id,true);
  assert.equal(game.runs.PlayStation.progress,42);
  assert.equal(context.checklistProgressLocked(game),false);
});

test('a game with manual progress starts its checklist in manual mode',()=>{
  const context=load();
  const game=gta({runs:{PlayStation:{progress:60,goal:'',sessions:[]}}});
  context.setMissionDone(game,'c1-gone-fishing',true);
  assert.equal(game.checklist.progressMode,'manual');
  assert.equal(game.runs.PlayStation.progress,60);
});

test('requirement counters clamp to the total and the optional counter includes ticked side missions',()=>{
  const context=load();
  const game=gta();
  context.setRequirementCount(game,'h-gang-operations-cleared',99);
  assert.equal(game.checklist.counts['h-gang-operations-cleared'],39);
  context.setMissionDone(game,'c1-buy-flowers',true);
  context.setMissionDone(game,'sf-kirk-search-for-tree-effigies',true);
  const model=context.checklistModel(game,template);
  assert.equal(context.requirementValue(model.items.get('h-optional-tasks-completed'),model,game.checklist),2);
});

test('future missions stay hidden until revealed one by one, by chapter or all at once',()=>{
  const context=load();
  const game=gta();
  const {list}=context.currentChecklist(game);
  const model=context.checklistModel(game,template);
  const next=context.nextStoryMission(model,list);
  assert.equal(next.id,'prologue-prologue');
  const c3=model.sections.find(section=>section.id==='c3');
  const hidden=c3.items[0];
  const requirement=model.sections.find(section=>section.id==='h-tasks');
  assert.equal(context.missionRevealed(list,requirement,requirement.items[1],next.id),true);
  assert.equal(context.missionRevealed(list,c3,hidden,next.id),false);
  context.missionAction(game,'mission-reveal:'+hidden.id);
  assert.equal(context.missionRevealed(list,c3,hidden,next.id),true);
  assert.equal(context.missionRevealed(list,c3,c3.items[1],next.id),false);
  context.missionAction(game,'mission-reveal-section:c3');
  assert.equal(context.missionRevealed(list,c3,c3.items[1],next.id),true);
  const c4=model.sections.find(section=>section.id==='c4');
  context.missionAction(game,'mission-reveal-all');
  assert.equal(context.missionRevealed(list,c4,c4.items[5],next.id),true);
  context.missionAction(game,'mission-hide-all');
  assert.equal(context.missionRevealed(list,c3,hidden,next.id),false);
});

test('a pasted list becomes chapters with story and optional missions',()=>{
  const {parseChecklistText}=load();
  let n=0;
  const sections=parseChecklistText('# Act 1\n1. Wake up\n- Optional – Feed the cat\n\n# Act 2\nLeave home',()=>'id'+(++n));
  assert.equal(sections.length,2);
  assert.equal(sections[0].name,'Act 1');
  assert.deepEqual(JSON.parse(JSON.stringify(sections[0].items.map(item=>[item.name,item.kind]))),[['Wake up','story'],['Feed the cat','optional']]);
  assert.equal(sections[1].items[0].name,'Leave home');
});

test('backups accept games with and without a checklist and reject a broken one',()=>{
  const context=load();
  const game=gta();
  context.setMissionDone(game,'prologue-prologue',true);
  context.missionAction(game,'mission-reveal:c2-new-look');
  const backup=games=>({format:'checkpoint-backup',version:1,games,preferences:{},connections:{},media:[]});
  const old=gta({id:'g2'});
  assert.doesNotThrow(()=>context.validateBackup(JSON.parse(JSON.stringify(backup([game,old])))));
  const broken=JSON.parse(JSON.stringify(game));
  broken.checklist.done['bad id!']=1;
  assert.throws(()=>context.validateBackup(backup([broken])));
  const mode=JSON.parse(JSON.stringify(game));
  mode.checklist.progressMode='auto';
  assert.throws(()=>context.validateBackup(backup([mode])));
});

test('a whole chapter can be marked done, undone with Cofnij, and unticked after confirming',()=>{
  let answer=false;
  const context=load({window:{confirm:()=>answer}});
  const game=gta();
  context.setMissionDone(game,'c2-new-look',true);
  const before=game.checklist.done['c2-new-look'];
  context.missionAction(game,'mission-section-done:c2');
  const c2=template.sections.find(section=>section.id==='c2').items;
  assert(c2.every(item=>game.checklist.done[item.id]));
  context.missionAction(game,'mission-undo');
  assert.deepEqual(Object.keys(game.checklist.done),['c2-new-look']);
  assert.equal(game.checklist.done['c2-new-look'],before);
  context.missionAction(game,'mission-section-done:c2');
  context.missionAction(game,'mission-section-undone:c2');
  assert.equal(Object.keys(game.checklist.done).length,c2.length,'declined confirmation keeps the ticks');
  answer=true;
  context.missionAction(game,'mission-section-undone:c2');
  assert.equal(Object.keys(game.checklist.done).length,0);
  context.missionAction(game,'mission-section-done:h-tasks');
  assert.equal(Object.keys(game.checklist.done).length,0,'100% sections have no bulk tick');
});

test('the home card shows the next mission of the featured game and ticks it',()=>{
  const game=gta();
  const context=load({games:[game],featuredGame:()=>game,preferences:{},location:{hash:'#now'},btn:(label,act)=>'<button data-act="'+act+'">'+label+'</button>'});
  const html=context.missionsHomeCard();
  assert.match(html,/Prologue/);
  assert.match(html,/mission-next-done/);
  assert.equal(context.checklistTarget().id,'g1');
  context.missionAction(game,'mission-next-done');
  assert(game.checklist.done['prologue-prologue']);
  assert.match(context.missionsHomeCard(),/Gone Fishing/);
  const hades=gta({title:'Hades'});
  assert.equal(load({games:[hades],featuredGame:()=>hades}).missionsHomeCard(),'');
});

test('the GTA VI tab finds GTA VI in the library, can add it, and the home card falls back to it',()=>{
  const library=[gta({id:'old',status:'W kolejce'}),gta({id:'arch',archived:true})];
  const hades=gta({id:'h',title:'Hades'});
  const context=load({games:library,featuredGame:()=>hades,location:{hash:'#gta6'},
    game:(title,system)=>({id:'new',title,system,status:'W kolejce',runs:{[system]:{progress:0,goal:'',sessions:[]}},scores:[],maps:[],tasks:[]})});
  assert.equal(context.gtaGame().id,'old');
  assert.equal(context.checklistTarget().id,'old');
  assert.equal(context.homeMissionGame().id,'old','Hades has no list, so the home card shows GTA VI');
  context.addGtaGame('PlayStation');
  assert.equal(library.length,2,'no second copy while one exists');
  library.splice(0,1);
  context.addGtaGame('Xbox');
  assert.equal(context.gtaGame().id,'new');
  assert.equal(context.gtaGame().status,'Gram');
  assert.equal(context.gtaGame().system,'Xbox');
});

test('every GTA VI section has its own banner and the banners have unique SVG ids',()=>{
  const context=load();
  const ids=new Set();
  for(const section of template.sections){
    const svg=context.gtaBanner(section.id);
    assert.match(svg,/^<svg [^>]*viewBox="0 0 400 120"/,section.id);
    for(const [,id] of svg.matchAll(/id="([^"]+)"/g)){assert(!ids.has(id),id);ids.add(id)}
  }
  assert.match(context.gtaHeroBanner(40),/<svg/);
  assert.notEqual(context.gtaHeroBanner(0),context.gtaHeroBanner(0,{compact:true}));
});
