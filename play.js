const moods = {calm:'Na luzie',action:'Akcja',story:'Fabularnie',challenge:'Wyzwanie'};
let departures = [];

async function loadGamePass() {
  const urls = [
    'https://raw.githubusercontent.com/y33bau/checkpoint/news-data/gamepass.json',
    'assets/gamepass.json?v=afterglow9',
  ];
  for(const url of urls){
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(5000)});
      if(!response.ok)continue;
      const rows=await response.json();
      if(!Array.isArray(rows))continue;
      departures=rows.filter(row=>typeof row?.title==='string' && /^\d{4}-\d\d-\d\d$/.test(row.date) &&
        web(row.url)?.startsWith('https://news.xbox.com/'));
      if(active() || ['', '#now','#library'].includes(location.hash)) {
        if(!dialog.open && !recording)render();
      }
      return;
    }catch{continue}
  }
}

function gamePassNotice(game,link=false) {
  if(!game.runs.Xbox)return '';
  const today=new Date().toLocaleDateString('sv-SE');
  const title=catalogText(game.title);
  const match=departures.find(row=>row.date>=today && catalogText(row.title)===title);
  if(!match)return '';
  const date=new Intl.DateTimeFormat(appLocale(),{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(match.date));
  const text=t('Opuszcza Game Pass')+' · '+date;
  return link?'<a class="pass-notice" href="'+esc(match.url)+'" target="_blank" rel="noopener noreferrer">'+text+'</a>':
    '<small class="pass-notice">'+text+'</small>';
}

const eveningDurations = {30:'30 min',60:'1 h',120:'2 h',180:'3 h',unlimited:'Bez limitu'};
const eveningOrders = {
  default:'Metacritic + Steam',
  steam:'Steam (opinie graczy)',
  metacritic:'Metacritic (oceny krytyków)',
};
const eveningQuickScopes={library:'Z mojej biblioteki',discover:'Odkryj nową grę'};
const eveningScopes={...eveningQuickScopes,playing:'Kontynuuj',queue:'Z mojej kolejki',catalogue:'Katalog globalny'};

function compareEveningRatings(a,b) {
  return (b?.value??-1)-(a?.value??-1)||(b?.reviews??0)-(a?.reviews??0);
}

function rankEveningHit(order,critic,review) {
  const meta=Number.isInteger(critic)?critic:null;
  const steam=review?.reviews>=1000?review:null;
  const provenSteam=steam?.reviews>=5000&&steam.value>=.90;
  if(order==='steam'&&!provenSteam)return;
  if(order==='metacritic'&&!(meta>=87))return;
  if(order==='default'&&!(meta>=87||provenSteam||(meta>=80&&steam?.value>=.88)))return;
  const adjusted=steam?(steam.value*steam.reviews+850)/(steam.reviews+1000)*100:0;
  const value=order==='steam'?adjusted:order==='metacritic'?meta:
    meta!==null&&steam?meta*.55+adjusted*.45+2:(meta??adjusted)-3;
  return {value,critic:meta,steam,reviews:steam?.reviews};
}

async function eveningRatingData(order,needGenres) {
  const [critics,steam]=await Promise.allSettled([
    order==='steam'&&!needGenres?Promise.resolve(null):criticIndex(),
    steamReviewIndex(),
  ]);
  return {critics:critics.value,steam:steam.value,genres:genreIndex,
    partial:critics.status==='rejected'||steam.status==='rejected'};
}

function eveningRatingLookup({critics,steam},order) {
  return (game,platform)=>{
    const versions=game.catalogVersions?.[platform]||game.versions||[];
    const critic=game.criticScores?.[platform]?.critics??
      (critics&&matchCriticScore(critics,game.title,platform,versions)?.critics);
    const review=steam&&findSteamReview(steam,game);
    return rankEveningHit(order,critic,review);
  };
}

function eveningRatingMarkup(order,rating) {
  if(!rating)return '';
  const badges=[];
  if(order!=='steam'&&rating.critic!==null){
    badges.push('<span>Metacritic <strong>'+rating.critic+'/100</strong></span>');
  }
  if(order!=='metacritic'&&rating.steam){
    const {value,reviews}=rating.steam;
    const percent=value.toLocaleString(appLocale(),{style:'percent',maximumFractionDigits:0});
    badges.push('<span>Steam <strong>'+esc(percent)+'</strong> · '+
      esc(reviews.toLocaleString(appLocale()))+' '+t('opinii')+'</span>');
  }
  return badges.length?'<div class="evening-ratings">'+badges.join('')+'</div>':'';
}

function eveningRatingSource(order) {
  const sources=[];
  if(order!=='steam')sources.push([criticProject,'Metacritic · '+t('Dane z migawki 7.10.2025')]);
  if(order!=='metacritic')sources.push([steamReviewProject,'The Game Census · CC BY 4.0']);
  return '<small class="evening-rating-sources">'+sources.map(([url,label])=>
    '<a class="text-link" href="'+url+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>').join(' · ')+'</small>';
}

let eveningDuration;
let eveningSettings;

function eveningQuickScope() {
  const {scope}=eveningSettings||savedEveningSettings();
  return scope==='playing'||scope==='queue'?'library':scope;
}

function syncEveningControls() {
  for(const button of app.querySelectorAll('[data-evening-scope]')){
    button.setAttribute('aria-pressed',String(button.dataset.eveningScope===eveningQuickScope()));
  }
  for(const button of app.querySelectorAll('[data-act^="evening:"]')){
    button.setAttribute('aria-pressed',String(button.dataset.act==='evening:'+eveningDuration));
  }
}

function selectEveningScope(scope) {
  if(!Object.hasOwn(eveningQuickScopes,scope))return;
  eveningSettings={...(eveningSettings||savedEveningSettings()),scope};
  preferences.evening=eveningSettings;
  savePreferences();
  if(eveningDuration)pickEveningDuration(eveningDuration);
  else syncEveningControls();
}

function eveningCatalogueScope(scope) {
  return scope==='catalogue'||scope==='discover';
}

function excludeEveningLibrary() {
  const titles=new Set(games.map(game=>catalogText(game.title)));
  const steamIds=new Set(games.map(game=>game.steamAppId).filter(Boolean).map(Number));
  return (title,steamId)=>titles.has(title)||steamIds.has(steamId);
}

function eveningPanel() {
  const scopes=Object.entries(eveningQuickScopes).map(([id,label])=>
    '<button type="button" data-act="evening-scope:'+id+'" data-evening-scope="'+id+'" aria-pressed="'+
    (id===eveningQuickScope())+'">'+t(label)+'</button>').join('');
  const choices=Object.entries(eveningDurations).map(([id,label])=>
    '<button type="button" data-act="evening:'+id+'" aria-pressed="'+(id===eveningDuration)+'">'+t(label)+'</button>').join('');
  return '<section class="panel feature-panel evening-panel" aria-labelledby="evening-title">'+
    '<div class="evening-heading"><h1 id="evening-title">'+t('Wylosuj grę')+'</h1>'+
    btn(t('Zmień filtry'),'evening-filters','evening-filter-button')+'</div>'+
    '<div class="evening-quick-scopes" role="group" aria-label="'+t('Zakres wyboru')+'">'+scopes+'</div>'+
    '<div class="evening-durations" role="group" aria-label="'+t('Czas na grę')+'">'+choices+
    '</div><div id="evening-results" aria-live="polite"></div></section>';
}

function savedEveningSettings() {
  const saved=preferences.evening||{};
  return {
    scope:Object.hasOwn(eveningScopes,saved.scope)?saved.scope:'discover',
    order:Object.hasOwn(eveningOrders,saved.order)?saved.order:'default',
    platform:saved.platform??'',
    mood:saved.mood||'',genre:saved.genre||'',ratedOnly:saved.ratedOnly??false,
  };
}

function pickEveningDuration(duration,settings=eveningSettings||savedEveningSettings()) {
  eveningDuration=duration;
  eveningSettings=settings;
  syncEveningControls();
  const result=app.querySelector('#evening-results');
  if(result)showEveningPicks(result,duration==='unlimited'?null:Number(duration),settings,++drawRequest);
}

function eveningLibraryProfile(game,platform,genre,now) {
  const run=game.runs[platform];
  const sessions=run.sessions||[];
  const logged=sessions.filter(session=>Number.isFinite(session.minutes)&&session.minutes>0)
    .slice(-5).map(session=>session.minutes).sort((a,b)=>a-b);
  const typical=game.sessionHint?.minutes;
  const goal=Boolean(run.goal?.trim()||game.tasks?.some(task=>task.pinned&&!task.done));
  const note=Boolean(run.resumeNote?.trim()||sessions.at(-1)?.note?.trim());
  const lastPlayed=sessions.reduce((last,session)=>Math.max(last,historicalSessionTime(session)),run.importedPlayedAt||0);
  const profile=eveningSessionProfile(game.title||'',genre,!game.genreOverride);
  const entry=profile?.[1]??5;
  const dormant=lastPlayed>0&&now-lastPlayed>=21*86400000;
  const reentry=dormant&&!goal&&!note?Math.min(12,entry):0;
  const declared=Number.isFinite(typical)&&typical>0;
  const learned=!declared&&logged.length>=3;
  const recent=Math.floor(logged.length/2);
  const baseline=declared?typical:learned?Math.round((logged[recent]+logged[Math.floor((logged.length-1)/2)])/2):
    profile&&profile[0]+Math.max(2,entry-(goal||note?Math.ceil(entry/2):0))+profile[2];
  const finish=run.progress>=75&&run.progress<100&&
    /\b(?:ostatni[ae]? (?:misj[aę]|rozdzia[łl]|boss)|fina[łl]|last (?:mission|chapter|boss)|final (?:mission|chapter|boss))\b/iu.test(run.goal||'');
  return {minutes:baseline?baseline+reentry:null,source:declared?'declared':learned?'history':profile?'estimate':'',
    goal,note,dormant,reentry,finish};
}

function eveningPicks(minutes,mood,platform,rate,{scope='library',genre='',ratedOnly=false,limit=3,genres,now=Date.now()}={}) {
  const candidates=games.filter(game=>!game.archived&&(!platform||game.runs[platform])&&
    (scope!=='playing'||game.status==='Gram')&&(scope!=='queue'||game.pinnedAt)).flatMap(game=>{
    const selectedPlatform=platform||game.system;
    const versions=genres?.get(catalogText(game.title||''));
    const indexed=(criticPlatforms[selectedPlatform]||[]).map(version=>versions?.get(version)).find(Boolean);
    const gameType=gameGenre(game)||indexed||'';
    const gameMood=game.sessionHint?.mood||'';
    if((genre&&gameType!==genre)||(mood&&gameMood!==mood))return [];
    const rating=rate?.(game,selectedPlatform);
    if(ratedOnly&&!rating)return [];
    const profile=eveningLibraryProfile(game,selectedPlatform,gameType,now);
    const fit=eveningFitTier(minutes,profile.minutes);
    if(fit<0)return [];
    const timing=estimateTimeFit(minutes,profile.minutes);
    const score=scoreForSession(game,selectedPlatform,timing);
    const momentum=Number(profile.goal||profile.note)*2+Number(profile.finish&&(minutes===60||minutes===120))*3+
      Number(game.status==='Gram'&&!profile.dormant)-Number(profile.dormant&&minutes&&minutes<=60&&!profile.goal&&!profile.note);
    return [{game,genre:gameType,mood:gameMood,fit,profile,rating,score,momentum}];
  });
  return candidates.sort((a,b)=>b.fit-a.fit||b.momentum-a.momentum||compareEveningRatings(a.rating,b.rating)||
    (b.score?.value??-1)-(a.score?.value??-1)||(a.game.title||a.game.id).localeCompare(b.game.title||b.game.id)).slice(0,limit);
}

function eveningLibraryRoles(choices) {
  const continuation=choices.find(({game})=>game.status==='Gram');
  const queued=choices.find(item=>item!==continuation&&item.game.pinnedAt&&item.game.status!=='Ukończona');
  const reference=continuation||queued;
  const alternative=choices.find(item=>item!==continuation&&item!==queued&&(!reference||
    (item.genre&&reference.genre&&item.genre!==reference.genre)||(item.mood&&reference.mood&&item.mood!==reference.mood)));
  const featured=[[continuation,'Kontynuuj'],[alternative,'Zmień klimat'],[queued,'Z kolejki']].filter(([item])=>item);
  return {
    choices:[...featured.map(([item,role])=>({...item,role})),...choices.filter(item=>item!==continuation&&item!==alternative&&item!==queued)],
    visible:featured.length||eveningPageSize,
  };
}

let drawnCatalogue=[];
let drawRequest=0;
let eveningPage;
const eveningPageSize=3;

function eveningPickReason(item,available,queued) {
  const {profile}=item;
  const detail=profile?.finish&&(available===60||available===120)?t('Masz zapisany cel na finał.'):profile?.reentry?t('Powrót po przerwie uwzględniony w czasie.'):
    profile?.goal?t('Masz zapisany następny cel'):profile?.note?t('Masz notatkę z ostatniej sesji.'):
    queued?t('Z Twojej kolejki'):'';
  const messages={
    declared:'Twój plan sesji: około {minutes} min z wejściem i wyjściem.',
    history:'Z Twoich ostatnich sesji: około {minutes} min z wejściem i wyjściem.',
    estimate:'Szacunek sesji: około {minutes} min z wejściem i wyjściem.',
  };
  const minutes=profile?.minutes||(available?item.sessionMinutes:0);
  const label=messages[profile?.source]||messages.estimate;
  const reason=minutes?t(label).replace('{minutes}',new Intl.NumberFormat(appLocale()).format(minutes)):'';
  return [reason,detail].filter(Boolean).join(' · ')||
    (item.rating?t('Polecana ze względu na oceny graczy lub krytyków.'):t('Czas sesji nieustalony'));
}

function renderEveningPage(result,page,appendFrom=0) {
  const rows=page.choices.slice(appendFrom,page.visible);
  const html=rows.map((item,index)=>{
    const catalogue=!item.game;
    const owned=catalogue?libraryMatch(item):item.game;
    const platform=catalogue?item.store:(page.platform||owned.system);
    const game=owned&&!owned.archived&&owned.runs[platform]?owned:undefined;
    const title=esc(game?.title||item.title||owned.title);
    const slot=appendFrom+index;
    const art=game?featureArtwork(game,{loading:'lazy',artId:item.artId}):
      featureArtwork(item,{loading:'lazy',artId:item.artId});
    const titleAction=game?'data-game="'+esc(game.id)+'"':'data-act="draw-add:'+slot+'"';
    const queueAction=catalogue?'catalogue:'+slot:'library:'+esc(owned.id);
    const queued=owned&&!owned.archived&&owned.pinnedAt;
    const reason=eveningPickReason(item,page.minutes,queued);
    const status=[game?.status==='Gram'?t('Gram teraz'):'',game?.demo?t('Demo'):''];
    const details=item.score?'<small>'+esc(t(item.score.verdict))+' · '+
      item.score.value.toLocaleString(appLocale(),{maximumFractionDigits:2})+' / 5</small>':'';
    return '<li class="evening-pick">'+
      '<div class="evening-cover" aria-hidden="true">'+art+'</div><div class="evening-pick-text">'+
      '<small class="evening-platform">'+[item.role?t(item.role):'',platform,item.genre?t(item.genre):'',...status].filter(Boolean).map(esc).join(' · ')+'</small>'+
      '<button type="button" class="evening-game-link" '+titleAction+'>'+title+'</button>'+
      '<small class="evening-reason">'+esc(reason)+'</small>'+eveningRatingMarkup(page.order,item.rating)+details+'</div>'+
      '<button type="button" class="evening-queue-button" data-act="evening-queue:'+queueAction+'"'+
      (queued?' disabled':'')+'>'+t(queued?'W kolejce':'Do kolejki')+'</button></li>';
  }).join('');
  const visible=Math.min(page.visible,page.choices.length);
  const hasMore=visible<page.choices.length;
  const moreLabel=t('Pokaż kolejne')+' · '+visible+' / '+page.choices.length;
  if(appendFrom){
    result.querySelector('.evening-picks').insertAdjacentHTML('beforeend',html);
    const more=result.querySelector('[data-act="evening-more"]');
    if(hasMore)more.textContent=moreLabel;
    else more.parentElement.remove();
  }else result.innerHTML=(page.notice?'<p class="muted">'+t(page.notice)+'</p>':'')+
    (rows.length?'<div class="evening-results-heading"><h3>'+t('Propozycje na teraz')+'</h3>'+
      '<span class="evening-result-time">'+t(eveningDurations[page.minutes??'unlimited'])+'</span>'+
      '<small>'+t(eveningScopes[page.scope])+'</small></div><ul class="evening-picks">'+html+'</ul>':
      '<p class="muted">'+t(page.empty)+'</p>')+eveningRatingSource(page.order)+
    (hasMore?'<div class="library-more">'+btn(moreLabel,'evening-more')+'</div>':'')+
    (!rows.length?'<div class="actions">'+btn(t('Zmień filtry'),'evening-filters')+
      
      (games.some(game=>!game.archived&&game.pinnedAt)?btn(t('Zobacz całą kolejkę'),'evening-shelf'):'')+'</div>':'');

  for(const [index,cover] of [...result.querySelectorAll('.evening-cover')].slice(appendFrom).entries()){
    const item=rows[index];
    const store=item.store||page.platform||item.game?.system;
    if(cover.querySelector('img')||!Object.hasOwn(storeCatalogs,store))continue;
    findCatalogGames(item.title||item.game.title,store,true).then(matches=>{
      if(!cover.isConnected||cover.querySelector('img'))return;
      const match=matches.find(entry=>entry.cover);
      if(match){
        cover.innerHTML=featureArtwork(match,{loading:'lazy'});
        observeIgdbMetadata(cover);
      }
    }).catch(()=>{});
  }
  observeIgdbMetadata(result);
}

function currentEveningDraw(result,ticket) {
  return ticket===drawRequest&&document.querySelector('#evening-results')===result;
}

function nextEveningPage() {
  const result=document.querySelector('#evening-results');
  if(!result||!eveningPage||eveningPage.visible>=eveningPage.choices.length)return;
  const firstNew=eveningPage.visible;
  eveningPage.visible+=eveningPageSize;
  renderEveningPage(result,eveningPage,firstNew);
  const firstLink=result.querySelectorAll('.evening-game-link')[firstNew];
  firstLink?.focus({preventScroll:true});
  firstLink?.closest('.evening-pick')?.scrollIntoView({block:'nearest'});
}

function queueEveningPick(kind,id) {
  const choice=kind==='catalogue'?drawnCatalogue[Number(id)]:null;
  if(choice)placeCatalogueGame('queue',choice,choice.store);
  else {
    const item=games.find(game=>game.id===id&&!game.archived);
    if(!item)return;
    placeGame('queue',item);
  }
  persist();
  const button=[...app.querySelectorAll('#evening-results [data-act^="evening-queue:"]')]
    .find(button=>button.dataset.act==='evening-queue:'+kind+':'+id);
  if(button){button.disabled=true;button.textContent=t('W kolejce')}
  render();
  button?.closest('.evening-pick')?.querySelector('.evening-game-link')?.focus({preventScroll:true});
}

async function showEveningPicks(result,minutes,settings,ticket) {
  const {scope,platform,order,mood,genre,ratedOnly}=settings;
  drawnCatalogue=[];
  eveningPage=null;
  result.innerHTML='<div class="evening-loading" role="status"><span aria-hidden="true"></span>'+
    t('Szukam najlepszych gier…')+' · '+t(eveningDurations[minutes??'unlimited'])+'</div>';
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(!currentEveningDraw(result,ticket))return;

  const catalogue=eveningCatalogueScope(scope);
  const data=await eveningRatingData(order,Boolean(genre||minutes));
  if(!currentEveningDraw(result,ticket))return;
  const rate=eveningRatingLookup(data,order);
  const exclude=scope==='discover'?excludeEveningLibrary():undefined;
  const ranked=catalogue?rankedCatalogueGames(data,platform,genre,order,{minutes,exclude}):
    eveningPicks(minutes,mood,platform,rate,{scope,genre,ratedOnly,genres:data.genres,limit:Infinity});
  const {choices,visible}=scope==='library'?eveningLibraryRoles(ranked):{choices:ranked,visible:eveningPageSize};
  const unavailable=order==='steam'?!data.steam:order==='metacritic'?!data.critics:
    !data.steam&&!data.critics;
  const empty=unavailable&&(catalogue||ratedOnly)?'Oceny chwilowo niedostępne. Spróbuj ponownie lub zmień sortowanie.':
    minutes?'Brak gier pasujących do tego czasu i filtrów. Wybierz dłuższą sesję lub zmień filtry.':
    catalogue||ratedOnly?'Brak wysoko ocenionych gier dla tych filtrów.':'Brak pasujących gier w bibliotece. Zmień kryteria.';
  const notice=data.partial&&!unavailable?'Jedno lub więcej źródeł ocen jest niedostępnych.':'';
  if(catalogue)drawnCatalogue=choices;
  eveningPage={scope,platform,order,choices,notice,empty,minutes,visible};
  renderEveningPage(result,eveningPage);
}

function openEvening(duration=eveningDuration||'30') {
  const saved=eveningSettings||savedEveningSettings();
  const {order,scope,platform}=saved;
  const scopes=Object.entries(eveningScopes).map(([id,label])=>
    '<label><input type="radio" name="draw-mode" value="'+id+'"'+(scope===id?' checked':'')+'><span>'+t(label)+'</span></label>').join('');
  openForm(t('Wybierz grę na wieczór'),
    '<fieldset class="evening-scopes"><legend>'+t('Zakres wyboru')+'</legend><div>'+scopes+'</div></fieldset>'+
    select(t('Platforma'),'platform',['',...systems],platform,value=>value||t('Dowolna'))+
    select(t('Sortowanie'),'evening-order',Object.keys(eveningOrders),order,id=>t(eveningOrders[id]))+
    '<label id="evening-duration">'+t('Czas na grę')+'<select name="duration">'+
    options(Object.keys(eveningDurations),duration,id=>t(eveningDurations[id]))+'</select></label>'+
    '<details class="extra-options"'+(saved.mood||saved.genre||saved.ratedOnly?' open':'')+'><summary>'+t('Więcej filtrów')+'</summary>'+
    '<div id="evening-mood">'+
    select(t('Nastrój'),'mood',['',...Object.keys(moods)],saved.mood,id=>t(moods[id]||'Dowolny'))+'</div>'+
    '<div>'+
    select(t('Gatunek'),'evening-genre',['',...gameGenres],saved.genre,id=>t(id||'Wszystkie gatunki'))+'</div>'+
    '<label class="compact-check"><input type="checkbox" name="rated-only"'+(saved.ratedOnly?' checked':'')+'>'+
    t('Tylko gry z oceną')+'</label></details>',()=>{});
  document.querySelector('#save').textContent=t('Pokaż propozycje');
  const {mood}=form.elements;
  const genre=form.elements['evening-genre'];
  const rated=form.elements['rated-only'];
  const sorting=form.elements['evening-order'];
  const modes=form.elements['draw-mode'];
  function syncScope() {
    const catalogue=eveningCatalogueScope(modes.value);
    fields.querySelector('#evening-mood').hidden=catalogue;
    mood.disabled=rated.disabled=catalogue;
    rated.closest('label').hidden=catalogue;
  }
  for(const radio of modes)radio.onchange=syncScope;
  syncScope();
  form.onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(form);
    const settings={
      scope:data.get('draw-mode'),platform:data.get('platform'),order:sorting.value,
      mood:data.get('mood')||'',genre:genre.value,ratedOnly:rated.checked,
    };
    preferences.evening=settings;
    savePreferences();
    dialog.close();
    pickEveningDuration(data.get('duration')||duration,settings);
  };
}

function editSessionHint(game) {
  const hint=game.sessionHint || {};
  openForm(t('Profil krótkiej sesji'),
    input(t('Typowa sesja (min)'),'minutes',hint.minutes??'','type="number" min="5" max="600"')+
    '<label>'+t('Nastrój')+'<select name="mood"><option value="">'+t('Dowolny')+'</option>'+
    Object.entries(moods).map(([id,label])=>'<option value="'+id+'" '+(id===hint.mood?'selected':'')+'>'+t(label)+'</option>').join('')+'</select></label>',data=>{
    game.sessionHint={minutes:Number(data.get('minutes')),mood:data.get('mood')};
  });
}

function lastPlayedMarkup(run) {
  const imported=Number.isFinite(run.importedPlayedAt)?run.importedPlayedAt:0;
  const timestamp=Math.max(imported,run.sessions.reduce((latest,session)=>Math.max(latest,historicalSessionTime(session)),0));
  const date=new Date(timestamp);
  if(timestamp<=0||!Number.isFinite(date.valueOf()))return '';
  const today=new Date();
  const calendarDay=value=>Date.UTC(value.getFullYear(),value.getMonth(),value.getDate());
  const days=Math.max(0,Math.round((calendarDay(today)-calendarDay(date))/86400000));
  const label=new Intl.RelativeTimeFormat(appLocale(),{numeric:'auto'}).format(-days,'day');
  return '<p class="resume-last-played">'+t('Ostatnio grane')+' · <time datetime="'+date.toISOString()+
    '" title="'+esc(date.toLocaleDateString(appLocale()))+'">'+esc(label)+'</time></p>';
}

function resumeNote(run) {
  return run.resumeNote||run.sessions.findLast(session=>session.note?.trim())?.note||'';
}

function featuredReturnPanel(game,run) {
  const note=resumeNote(run);
  const goal=run.goal||game.tasks.find(task=>task.pinned&&!task.done)?.name;
  const noteItem=note?'<div><dt>'+t('Gdzie skończyłem')+'</dt><dd>'+esc(note)+'</dd></div>':'';
  const goalItem=goal?'<div><dt>'+t('Następny cel')+'</dt><dd>'+esc(goal)+'</dd></div>':'';
  return '<section class="featured-resume" aria-labelledby="featured-resume-title">'+
    '<div class="row"><h3 id="featured-resume-title">'+t('Wróć do gry')+'</h3>'+
    '<button type="button" class="resume-edit" data-act="edit-return" aria-label="'+esc(t('Edytuj kartę powrotu'))+'">'+t('Edytuj')+'</button></div>'+
    lastPlayedMarkup(run)+
    (noteItem||goalItem?'<dl class="resume-details">'+noteItem+goalItem+'</dl>':
      '<p class="muted resume-empty">'+t('Zapisz, gdzie skończyłeś, albo dodaj kolejny cel.')+'</p>')+
    '<div id="featured-voice"></div></section>';
}

function returnPanel(game,run) {
  const recent=run.sessions.at(-1);
  const pinned=game.tasks.map((task,index)=>({task,index})).filter(({task})=>task.pinned&&!task.done).slice(0,3);
  return '<section class="panel feature-panel"><div class="row"><h2>'+t('Wróć do gry')+'</h2>'+
    btn(t('Edytuj kartę powrotu'),'edit-return')+'</div>'+
    '<div class="return-grid"><div><small>'+t('Gdzie skończyłem')+'</small><p>'+esc(run.resumeNote||recent?.note||t('Dodaj krótką notatkę o ostatniej sesji.'))+'</p></div>'+
    '<div><small>'+t('Następny cel')+'</small><p>'+esc(run.goal||t('Zapisz kolejny cel po sesji.'))+'</p></div></div>'+
    (pinned.length?'<div class="return-tasks">'+pinned.map(({task,index})=>goalRow(task,index,false)).join('')+'</div>':'')+
    '<div class="actions">'+btn(t('Profil krótkiej sesji'),'edit-hint')+'</div></section>';
}

function editReturn(game) {
  const run=game.runs[game.system];
  openForm(t('Karta powrotu'),
    '<label>'+t('Gdzie skończyłem')+'<textarea name="resume" rows="3" maxlength="1000">'+esc(resumeNote(run))+'</textarea></label>'+
    input(t('Następny cel'),'goal',run.goal,'maxlength="180"'),data=>{
      run.resumeNote=data.get('resume').trim();
      run.goal=data.get('goal').trim();
    });
}

function goalRow(task,index,allowPin=true) {
  return '<div class="goal-row"><label><input type="checkbox" data-task="'+index+'" '+(task.done?'checked':'')+'>'+esc(task.name)+'</label>'+
    (allowPin?'<button data-act="pin-goal:'+index+'" aria-pressed="'+Boolean(task.pinned)+'" aria-label="'+
      esc(t(task.pinned?'Odepnij cel':'Przypnij cel')+' · '+task.name)+'">'+(task.pinned?'★':'☆')+'</button>':'')+'</div>';
}

function toggleGoalPin(game,index) {
  const task=game.tasks[index];
  if(!task)return;
  if(!task.pinned && game.tasks.filter(goal=>goal.pinned).length>=3){
    window.alert(t('Możesz przypiąć maksymalnie trzy cele.'));
    return;
  }
  task.pinned=!task.pinned;
  persist();
  render();
}

function chroniclePanel(game) {
  const review=game.chronicle?.review || '';
  return '<section class="panel feature-panel"><h2>'+t('Kronika gracza')+'</h2>'+
    (review?'<p class="review-text">'+esc(review)+'</p>':'<p class="muted">'+t('Zapisz wrażenia, dodaj zrzut i przygotuj kartę do udostępnienia.')+'</p>')+
    '<div class="actions">'+btn(t('Napisz recenzję'),'chronicle-edit')+
    '<label class="attachment-picker">'+t('Dodaj zrzut')+'<input type="file" id="chronicle-file" accept="image/png,image/jpeg,image/webp"></label>'+
    btn(t('Przygotuj kartę'),'chronicle-generate','primary')+'</div>'+
    '<div id="chronicle-screenshot"></div><p id="chronicle-status" role="status"></p><div id="chronicle-card"></div></section>';
}

function editChronicle(game) {
  openForm(t('Kronika gracza'),'<label>'+t('Krótka recenzja')+'<textarea name="review" maxlength="500" rows="4">'+esc(game.chronicle?.review||'')+'</textarea></label>',data=>{
    game.chronicle={review:data.get('review').trim()};
  });
}

function chronicleStatus(label) {
  const status=document.querySelector('#chronicle-status');
  if(status)status.textContent=t(label);
}

async function saveScreenshot(game,file) {
  if(!game||!file||deviceBusy)return;
  if(file.size>8*1024*1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)){
    chronicleStatus('Wybierz zrzut PNG, JPEG lub WebP do 8 MB.');
    return;
  }
  try {
    await saveMedia({id:'shot-'+game.id,gameId:game.id,kind:'screenshot',created:Date.now(),blob:file});
    if(active()?.id===game.id)render();
  }catch{chronicleStatus('Zapis mediów jest niedostępny.')}
}

function drawLines(ctx,text,x,y,width,lineHeight,maxLines) {
  const words=text.split(/\s+/);
  for(let line=0;line<maxLines && words.length;line++){
    let content=words.shift();
    while(words.length && ctx.measureText(content+' '+words[0]).width<=width)content+=' '+words.shift();
    if(line===maxLines-1 && words.length)content+='…';
    ctx.fillText(content,x,y+line*lineHeight,width);
  }
}

async function cardBitmap(blob) {
  try {return blob?await createImageBitmap(blob):null}catch{return null}
}

function drawCardImage(ctx,bitmap,x,y,width,height) {
  const scale=Math.max(width/bitmap.width,height/bitmap.height);
  const w=width/scale,h=height/scale;
  ctx.drawImage(bitmap,(bitmap.width-w)/2,(bitmap.height-h)/2,w,h,x,y,width,height);
  bitmap.close();
}

let preparedCard;
async function prepareChronicle(game) {
  if(!game)return;
  chronicleStatus('Przygotowuję kartę…');
  try {
    const media=await gameMedia(game.id).catch(()=>[]);
    const shot=media.find(row=>row.gameId===game.id&&row.kind==='screenshot');
    const art=gameCoverSource(game);
    const [cover,screenshot,brandMark]=await Promise.all([
      art?fetch(art,{signal:AbortSignal.timeout(6000)}).then(response=>response.blob()).then(cardBitmap).catch(()=>null):null,
      cardBitmap(shot?.blob),
      fetch('assets/checkpoint-neon-192.png',{signal:AbortSignal.timeout(3500)}).then(response=>response.ok?response.blob():null).then(cardBitmap).catch(()=>null),
    ]);
    const canvas=document.createElement('canvas');
    canvas.width=1080;canvas.height=720;
    const ctx=canvas.getContext('2d');
    const bg=ctx.createLinearGradient(0,0,1080,720);
    bg.addColorStop(0,'#151125');bg.addColorStop(1,'#42283e');
    ctx.fillStyle=bg;ctx.fillRect(0,0,1080,720);
    if(screenshot){drawCardImage(ctx,screenshot,0,0,1080,720);ctx.fillStyle='#0e0a19dc';ctx.fillRect(0,0,1080,720)}
    if(cover)drawCardImage(ctx,cover,770,105,264,396);
    if(brandMark) drawCardImage(ctx,brandMark,60,30,60,60);
    ctx.fillStyle='#ffb1b8';ctx.font='700 26px system-ui';ctx.fillText('CHECKPOINT',brandMark?134:60,70);
    ctx.fillStyle='#fff1f6';ctx.font='800 58px system-ui';
    drawLines(ctx,game.title,60,172,cover?650:920,68,3);
    const rating=score(game);
    const time=(libraryMetrics(game).minutes/60).toLocaleString(appLocale(),{maximumFractionDigits:1});
    ctx.fillStyle='#94e4d5';ctx.font='700 28px system-ui';
    ctx.fillText((rating===null?'':rating.toLocaleString(appLocale(),{maximumFractionDigits:1})+' / 10  ·  ')+time+' h',60,417);
    ctx.fillStyle='#f1dce9';ctx.font='400 26px system-ui';
    drawLines(ctx,game.chronicle?.review||'',60,472,cover?650:920,34,6);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error('Image unavailable');
    if(active()?.id!==game.id || !document.querySelector('#chronicle-card'))return;
    preparedCard=new File([blob],'checkpoint-kronika.png',{type:'image/png'});
    const container=document.querySelector('#chronicle-card');
    const url=URL.createObjectURL(blob);mediaUrls.push(url);
    container.innerHTML='<img src="'+esc(url)+'" alt="'+t('Karta gry')+'"><div class="actions">'+
      (navigator.canShare?.({files:[preparedCard]})?btn(t('Udostępnij'),'chronicle-share','primary'):'')+
      btn(t('Pobierz kartę PNG'),'chronicle-download')+'</div>';
    chronicleStatus(art&&!cover?'Karta gotowa. Sklep nie udostępnił okładki do eksportu.':'Karta gotowa.');
  }catch{chronicleStatus('Nie udało się przygotować karty.')}
}

function openSessionForm(game) {
  const run=game.runs[game.system];
  const minutes=input(t('Czas gry (min)'),'minutes',30,'type="number" min="1" max="1440" required');
  const locked=checklistProgressLocked(game);
  const progress=input(t(locked?'Postęp (%) · liczony z misji':'Postęp (%)'),'progress',run.progress,'type="number" min="0" max="100" required'+(locked?' readonly':''));
  const notes=input(t('Co udało się zrobić?'),'note')+input(t('Następny cel'),'goal',run.goal);
  const presets=[15,30,60].map(value=>'<button type="button" data-minutes="'+value+'" aria-pressed="'+(value===30)+'">'+value+' min</button>').join('');
  const extras='<details><summary>'+t('Dodaj szczegóły')+'</summary>'+notes+'</details>';
  openForm(t('Zapisz sesję'),'<p>'+esc(game.title)+'</p><div class="session-presets">'+presets+'</div>'+
    minutes+progress+'<div class="session-voice">'+voiceButton()+'</div><p data-session-media-status role="status"></p>'+extras,data=>{
      const playedAt=Date.now();
      const note=data.get('note').trim();
      run.sessions.push({playedAt,date:new Date(playedAt).toLocaleDateString(appLocale()),minutes:Number(data.get('minutes')),note});
      run.goal=data.get('goal');
      if(note)run.resumeNote=note;
      run.progress=Number(data.get('progress'));
    });
  dialog.classList.add('quick-sheet');
  const duration=form.elements.minutes;
  const buttons=[...fields.querySelectorAll('[data-minutes]')];
  const markDuration=()=>buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.minutes===duration.value)));
  duration.addEventListener('input',markDuration);
  for(const button of buttons)button.onclick=()=>{duration.value=button.dataset.minutes;markDuration()};
  fields.querySelector('.session-voice button').onclick=()=>toggleVoice(game);
}

function syncSessionVoice() {
  const target=fields.querySelector('.session-voice button');
  if(!dialog.open||!target)return;
  target.textContent=t(voiceLabel());
  target.disabled=Boolean(recording&&recording.state!=='recording');
}
