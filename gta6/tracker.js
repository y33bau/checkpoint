// GTA VI Tracker: the GTA VI tab of Checkpoint as its own app, with its own storage.
checklistTemplates.gta6.file='../assets/checklists/gta6.json?v=tracker1';
if(location.hash!=='#gta6')history.replaceState(null,'','#gta6');

function trackerStatus(text){document.querySelector('#tracker-status').textContent=text}

// Checkpoint lives on the same site, so its GTA VI progress can be copied in once.
function checkpointGta() {
  try{
    const rows=JSON.parse(localStorage.getItem('checkpoint-diary-v1')||'[]');
    return rows.find(row=>!row.archived&&checklistTemplateId(row)==='gta6'&&row.checklist&&validChecklist(row.checklist))||null;
  }catch{return null}
}

function render() {
  if(location.hash!=='#gta6')history.replaceState(null,'','#gta6');
  const source=!gtaGame()&&checkpointGta();
  app.innerHTML=renderGtaView()+(source?'<section class="panel tracker-import"><p>'+
    'W Checkpoint masz już postęp GTA VI ('+Object.keys(source.checklist.done).length+' zaliczonych).</p>'+
    btn('Wczytaj postęp z Checkpoint','tracker-from-checkpoint','primary')+'</section>':'');
}

function copyFromCheckpoint() {
  const source=checkpointGta();
  if(!source||gtaGame())return;
  const system=['PlayStation','Xbox'].includes(source.system)?source.system:'PlayStation';
  const entry=game('Grand Theft Auto VI',system);
  entry.checklist=JSON.parse(JSON.stringify(source.checklist));
  entry.runs[system].progress=source.runs?.[source.system]?.progress||0;
  games.push(entry);
  persist();
  render();
  trackerStatus('Wczytano postęp z Checkpoint.');
}

function exportProgress() {
  const blob=new Blob([JSON.stringify({format:'gta-vi-tracker',version:1,games})],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='gta-vi-tracker-'+new Date().toISOString().slice(0,10)+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  trackerStatus('Plik z postępem jest gotowy.');
}

function validTrackerFile(data) {
  return data?.format==='gta-vi-tracker'&&data.version===1&&Array.isArray(data.games)&&data.games.length<=5&&
    data.games.every(row=>row&&typeof row.title==='string'&&['PlayStation','Xbox'].includes(row.system)&&row.runs?.[row.system]&&
      (row.checklist===undefined||validChecklist(row.checklist)));
}

async function importProgress(file) {
  if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(!validTrackerFile(data))throw Error('Format');
    if(games.length&&!confirm('Zastąpić obecny postęp danymi z pliku?'))return;
    games=data.games;
    persist();
    render();
    trackerStatus('Wczytano postęp z pliku.');
  }catch{trackerStatus('To nie jest plik z GTA VI Tracker.')}
}

document.addEventListener('click',event=>{
  const target=event.target.closest('[data-act]');
  if(!target)return;
  const act=target.dataset.act;
  if(act==='tracker-export'){exportProgress();return}
  if(act==='tracker-from-checkpoint'){copyFromCheckpoint();return}
  if(act.startsWith('gta6-add:')){addGtaGame(act.slice(9));return}
  const game=checklistTarget();
  if(act.startsWith('mission')&&game)missionAction(game,act);
});
document.addEventListener('change',event=>{
  const target=event.target;
  if(target.id==='tracker-file'){importProgress(target.files?.[0]);target.value='';return}
  const game=checklistTarget();
  if(!game)return;
  if(target.id==='mission-mode')changeChecklistMode(game,target.value);
  else if(target.dataset.mission!==undefined)setMissionDone(game,target.dataset.mission,target.checked);
  else if(target.dataset.missionCount!==undefined)setRequirementCount(game,target.dataset.missionCount,target.value);
});
render();
