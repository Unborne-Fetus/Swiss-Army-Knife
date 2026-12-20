'use strict';

const el=id=>document.getElementById(id);
const state={
  tab:'dashboard',port:8080,session:'',mode:'connecting',adBlocking:true,
  snapshot:null,savePreviewBusy:false,saveMode:'auto',frmEnabled:localStorage.getItem('sak-frm')==='enabled',sortField:'name',sortDirection:'asc',
  busy:false,scanning:false,catalogLoaded:false,
  catalogPage:{isDetail:false,canGoBack:false}
};
const TOOL_TABS=new Set(['map','production','power']);
const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const num=value=>value==null?'—':fmt.format(value);
const signed=value=>value==null?'—':(value>0?'+':'')+fmt.format(value);
const icons=new Map();
let toastTimer;

function toast(message,error=false){
  const node=el('toast');
  node.textContent=String(message||'Unknown error');
  node.classList.toggle('error',error);
  node.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>node.classList.remove('visible'),6000);
}
async function action(fn){
  try{await fn();}catch(error){toast(error.message||String(error),true);}
}
function setConnection(status,message){
  state.mode=status;
  const connected=status==='live';
  el('connectionDot').classList.toggle('online',connected);
  el('liveDot').classList.toggle('online',connected);
  el('connectionText').textContent=connected?'Live factory connected':'Watching local saves';
  el('liveTitle').textContent=connected?'Connected to Satisfactory':'Automatic save tracking';
  el('liveMessage').textContent=message||'Start Satisfactory with Ficsit Remote Monitoring enabled.';
  el('settingsStatus').textContent=connected?
    (state.snapshot?.source==='own-mod'?'Swiss Army Knife live telemetry is active.':'FRM connected on port '+state.port+'.'):
    'Saved inventory works without a mod. Live telemetry is optional.';
  el('connectionHelp').hidden=connected;
}
function setMetrics(items,available){
  const sum=key=>items.reduce((total,item)=>total+(Number(item[key])||0),0);
  el('metricTypes').textContent=available?num(items.length):'—';
  el('metricItems').textContent=available?num(sum('total')):'—';
  const rates=available&&state.snapshot?.mode==='live'&&state.snapshot.rateSource!=='unavailable';
  el('metricProd').textContent=rates?num(sum('produced')):'—';
  el('metricCons').textContent=rates?num(sum('consumed')):'—';
}
function makeCell(value,klass=''){
  const td=document.createElement('td');td.className=klass;td.textContent=value;return td;
}
function showIcon(slot,source){
  if(!source)return;
  const img=document.createElement('img');
  img.src=source;img.alt='';img.width=30;img.height=30;
  img.decoding='async';img.loading='lazy';
  slot.replaceChildren(img);
}
function requestIcon(item,slot){
  const id=item.id;
  slot.dataset.iconId=id;
  slot.textContent=(item.name||'?').slice(0,1).toUpperCase();
  const cached=icons.get(id);
  if(cached&&cached.data){showIcon(slot,cached.data);return;}
  if(cached&&(cached.loading||Date.now()<cached.retryAt))return;
  const record={loading:true,data:null,retryAt:0};
  icons.set(id,record);
  window.sak.getItemIcon(id).then(data=>{
    record.data=data||null;
    record.retryAt=data?Number.MAX_SAFE_INTEGER:Date.now()+45000;
    record.loading=false;
    if(!data)return;
    for(const box of document.querySelectorAll('[data-icon-id]')){
      if(box.dataset.iconId===id)showIcon(box,data);
    }
  }).catch(()=>{
    record.loading=false;record.retryAt=Date.now()+45000;
  });
}
function renderTable(){
  const tbody=el('itemRows');tbody.replaceChildren();
  const query=el('itemSearch').value.trim().toLowerCase();
  const all=state.snapshot?.items||[];
  const sorted=window.SAKSort.sortItems(
    all.filter(item=>item.name.toLowerCase().includes(query)||item.id.toLowerCase().includes(query)),
    state.sortField,state.sortDirection
  );
  if(!sorted.length){
    const tr=document.createElement('tr');
    const td=makeCell(all.length?'No matching items.':
      state.snapshot?'No inventory items are reported yet.':'Waiting for live inventory data…','empty');
    td.colSpan=7;tr.append(td);tbody.append(tr);
    return;
  }
  for(const item of sorted){
    const tr=document.createElement('tr');
    const name=document.createElement('td');name.className='item-name';
    const line=document.createElement('div');line.className='item-line';
    const icon=document.createElement('span');icon.className='item-icon';
    if(state.snapshot?.mode==='live' && state.mode==='live' && state.snapshot.source!=='own-mod')requestIcon(item,icon);
    else icon.textContent=(item.name||'?').slice(0,1).toUpperCase();
    const details=document.createElement('span');details.className='item-details';
    const title=document.createElement('strong');title.textContent=item.name;
    const subtitle=document.createElement('small');subtitle.textContent=item.id;
    details.append(title,subtitle);line.append(icon,details);name.append(line);
    tr.append(name,
      makeCell(num(item.stored),'numeric'),
      makeCell(num(item.cloud),'numeric'),
      makeCell(num(item.total),'numeric accent'),
      makeCell(num(item.produced),'numeric'),
      makeCell(num(item.consumed),'numeric'),
      makeCell(signed(item.net),'numeric '+(item.net>0?'positive':item.net<0?'negative':'')));
    tbody.append(tr);
  }
}
function updateSortHeading(){
  for(const button of document.querySelectorAll('[data-sort]')){
    const active=button.dataset.sort===state.sortField;
    button.classList.toggle('active',active);
    button.querySelector('.sort-arrow').textContent=active?(state.sortDirection==='asc'?'↑':'↓'):'';
    button.closest('th').setAttribute('aria-sort',active?
      (state.sortDirection==='asc'?'ascending':'descending'):'none');
  }
}
function selectSort(field){
  if(field===state.sortField){
    state.sortDirection=state.sortDirection==='asc'?'desc':'asc';
  }else{
    state.sortField=field;
    state.sortDirection=field==='name'?'asc':'desc';
  }
  updateSortHeading();renderTable();
}
function renderLive(snapshot){
  state.snapshot=snapshot;
  setConnection('live','Real-time telemetry · Updated '+new Date(snapshot.capturedAt).toLocaleTimeString());
  el('snapshotTitle').textContent='Live factory overview';
  el('snapshotSubtitle').textContent='Last sync: '+new Date(snapshot.capturedAt).toLocaleString()+
    (snapshot.rateSource==='unavailable'?' · Production-rate integration unavailable':' · Production rates available');
  el('itemsHeldSource').textContent='Storage and dimensional depot';
  el('syncTag').textContent=snapshot.source==='own-mod'?'LIVE · LOCAL MOD':'LIVE · FRM';
  el('sourceNote').textContent=(snapshot.warnings||[]).join(' ')||
    'Totals are storage and dimensional depot counts; production/consumption are the reported per-minute machine rates.';
  setMetrics(snapshot.items||[],true);renderTable();
}
function renderSave(snapshot,older=false){
  state.snapshot={...snapshot,older:Boolean(older)};
  el('connectionText').textContent='Showing local save';
  el('liveTitle').textContent='Automatic save tracking';
  el('snapshotTitle').textContent='Saved inventory';
  el('snapshotSubtitle').textContent=(snapshot.session||snapshot.name)+' · Saved '+new Date(snapshot.capturedAt).toLocaleString()+(older?' · Last readable save':'');
  el('syncTag').textContent='LOCAL SAVE · NOT LIVE';
  el('itemsHeldSource').textContent='Items in parsed save inventories';
  el('sourceNote').textContent=(snapshot.warnings||[]).join(' ');
  setMetrics(snapshot.items||[],true);renderTable();
}
async function previewSave(manual=false,explicit=false){
  if(state.savePreviewBusy)return;
  state.savePreviewBusy=true;
  el('previewSaveBtn').disabled=true;
  el('chooseSaveBtn').disabled=true;
  if(explicit || state.snapshot?.mode!=='save')el('savePreviewStatus').textContent='Reading saved inventory…';
  try {
    const result=manual?{status:'ready',snapshot:await window.sak.chooseSave()}:await window.sak.previewSave();
    if(!result.snapshot){
      if(!manual)el('savePreviewStatus').textContent=({
        'no-saves':'No save found in the default folder. Save your world in Satisfactory or choose a file.',
        saving:'Satisfactory is writing a save. Checking again shortly.',
        unreadable:'Could not read a recent save. Try choosing an earlier save.'
      })[result.status]||'No saved inventory was available.';
      else el('savePreviewStatus').textContent='No save selected.';
      return;
    }
    if(state.mode!=='live' && (state.snapshot?.mode!=='save' ||
      state.snapshot.capturedAt!==result.snapshot.capturedAt ||
      state.snapshot.session!==result.snapshot.session ||
      state.snapshot.name!==result.snapshot.name ||
      state.snapshot.older!==Boolean(result.older)))renderSave(result.snapshot,result.older);
    el('savePreviewStatus').textContent=manual?'Showing the file you selected.':'Looking for new local saves while live data is unavailable.';
  }catch(error){
    el('savePreviewStatus').textContent='Could not read the save: '+(error.message||String(error));
  }finally{
    state.savePreviewBusy=false;
    el('previewSaveBtn').disabled=false;
    el('chooseSaveBtn').disabled=false;
  }
}
function renderDisconnected(reason){
  setConnection('offline',reason);
  el('connectionErrorText').textContent=reason;
  if(state.snapshot?.mode==='save'){
    el('connectionText').textContent='Showing local save';
    el('liveTitle').textContent='Automatic save tracking';
  }else{
    el('snapshotSubtitle').textContent=state.snapshot?
      'Connection interrupted · Values below are from your last successful sync.':
      'Show your latest local save or connect live monitoring.';
    el('syncTag').textContent=state.snapshot?'LAST LIVE SYNC':'WAITING FOR SAVE';
  }
  if(state.saveMode==='auto')void previewSave();
}
const setupMessages={
  'bundle-missing':'This build does not include a compiled live mod. Saved inventory updates automatically after each save.',
  'loader-missing':'Satisfactory Mod Loader is not installed. Save tracking works without it.',
  'installed':'Swiss Army Knife Telemetry has been installed. Restart Satisfactory and host or load your world.',
  'already-installed':'Load a locally hosted world to start Swiss Army Knife Telemetry.',
  'game-not-found':'Could not locate your Steam installation. Local saves still update automatically.',
  'checking':'Checking for live telemetry. Local saves work without setup.',
  'install-failed':'The bundled mod could not be installed. Your existing files were left alone.'
};
async function readLive(silent=false){
  if(state.busy)return;
  state.busy=true;
  try{
    const own=await window.sak.ownLive();
    if(own.snapshot){
      renderLive(own.snapshot);
      if(!silent)toast('Local live inventory synchronized.');
      return;
    }
    if(!state.frmEnabled){
      renderDisconnected(setupMessages[own.installation]||'Watching locally saved inventory. Load and save a world to refresh.');
      if(!silent && state.saveMode==='auto')await previewSave(false,true);
      return;
    }
    const result=await window.sak.livePoll();
    if(result.connected){
      state.port=result.port;
      el('monitorPort').value=result.port;
      renderLive(result.snapshot);
      if(!silent)toast('Factory data synchronized on port '+result.port+'.');
      return;
    }
    renderDisconnected(result.message||'Ficsit Remote Monitoring is not responding.');
    if(!silent)toast('Not connected yet. Follow the instructions on the dashboard.',true);
  }catch(error){
    renderDisconnected(error.message||'Unable to check the local monitoring service.');
    if(!silent)toast(error.message||String(error),true);
  }finally{state.busy=false;}
}
async function scanAutomatically(){
  if(state.scanning)return;
  state.scanning=true;
  try{
    const result=await window.sak.autoScan();
    const was=state.session;
    state.session=result.selectedSession||'';
    if(was!==state.session){
      el('currentSession').textContent=state.session?'Session: '+state.session:'No session detected';
      await refreshSessions();
      if(state.session)await updateInstalled();
      refreshCatalogInstallButton();
    }
    el('autoSessionHint').textContent=result.latest?
      'Automatically detected game session: '+result.latest.session:
      'No game session detected yet. Save your world to enable automatic blueprint installation.';
  }finally{state.scanning=false;}
}
function rectFor(id){
  const r=el(id).getBoundingClientRect();
  return {x:r.x,y:r.y,width:r.width,height:r.height};
}
let embeddedTick=0;
async function syncEmbedded(){
  const tab=state.tab;
  const call=++embeddedTick;
  const isCatalog=tab==='blueprints';
  await window.sak.catalogShow(isCatalog,isCatalog?rectFor('catalogView'):null);
  if(call!==embeddedTick)return;
  await window.sak.toolShow(TOOL_TABS.has(tab)?tab:null,
    TOOL_TABS.has(tab)?rectFor('toolView-'+tab):null);
  if(call!==embeddedTick)return;
  if(isCatalog&&!state.catalogLoaded){
    try{await window.sak.catalogOpen();state.catalogLoaded=true;}
    catch(error){toast('Blueprint library unavailable: '+error.message,true);}
  }
}
function switchTab(tab){
  state.tab=tab;
  for(const button of document.querySelectorAll('[data-tab]'))
    button.classList.toggle('active',button.dataset.tab===tab);
  for(const view of document.querySelectorAll('.view'))
    view.classList.toggle('current',view.id==='tab-'+tab);
  const names={dashboard:'FACTORY DASHBOARD',map:'INTERACTIVE MAP',production:'PRODUCTION PLANNER',
    power:'POWER PLANNER',blueprints:'BLUEPRINT MANAGER',settings:'SETTINGS'};
  el('crumb').textContent=names[tab]||'WORKSPACE';
  syncEmbedded().catch(e=>toast(e.message,true));
}
async function refreshSessions(){
  const sessions=await window.sak.sessions();
  const select=el('sessionSelect');select.replaceChildren();
  select.add(new Option('Choose a session…',''));
  for(const session of sessions)select.add(new Option(session,session));
  if(state.session&&sessions.includes(state.session))select.value=state.session;
}
async function chooseSession(name){
  if(!name)throw Error('Enter or choose a session name.');
  const result=await window.sak.selectSession(name);
  state.session=result.session;
  el('currentSession').textContent='Session: '+state.session+' · Manual override';
  el('newSession').value='';
  await refreshSessions();renderInstalled(result.installed);refreshCatalogInstallButton();
  toast('Blueprint destination set to '+state.session);
}
function renderInstalled(files){
  const box=el('installedList');box.replaceChildren();
  if(!files.length){
    const div=document.createElement('div');div.className='empty';
    div.textContent='No blueprints installed in this session.';box.append(div);return;
  }
  for(const file of files){
    const row=document.createElement('div');row.className='installed-row';
    const icon=document.createElement('span');icon.className='blueprint-icon';icon.textContent='▤';
    const name=document.createElement('span');name.textContent=file;
    row.append(icon,name);box.append(row);
  }
}
async function updateInstalled(){
  if(state.session)renderInstalled(await window.sak.installed());
}
function refreshCatalogInstallButton(){
  el('catalogInstall').disabled=!state.catalogPage.isDetail||!state.session;
}
document.querySelectorAll('[data-tab]').forEach(button=>
  button.addEventListener('click',()=>switchTab(button.dataset.tab)));
document.querySelectorAll('[data-sort]').forEach(button=>
  button.addEventListener('click',()=>selectSort(button.dataset.sort)));
el('refreshBtn').addEventListener('click',()=>action(()=>readLive(false)));
el('previewSaveBtn').addEventListener('click',()=>{
  state.saveMode='auto';
  void previewSave(false,true);
});
el('chooseSaveBtn').addEventListener('click',()=>{
  state.saveMode='manual';
  void previewSave(true,true);
});
el('copyMonitorBtn').addEventListener('click',()=>action(async()=>{
  await window.sak.copyMonitorCommand();
  toast('Command copied. Paste it into Satisfactory’s in-game chat.');
}));
el('retryConnectionBtn').addEventListener('click',()=>action(()=>{
  state.frmEnabled=true;
  localStorage.setItem('sak-frm','enabled');
  el('enableFrm').checked=true;
  return readLive(false);
}));
el('enableFrm').addEventListener('change',()=>{
  state.frmEnabled=el('enableFrm').checked;
  if(state.frmEnabled)localStorage.setItem('sak-frm','enabled');
  else localStorage.removeItem('sak-frm');
  void readLive(true);
});
el('openConnectionSettingsBtn').addEventListener('click',()=>switchTab('settings'));
el('installFRMBtn').addEventListener('click',()=>action(()=>window.sak.openSiteExternally('mod-install')));
el('autoDetectPortBtn').addEventListener('click',()=>action(async()=>{
  const result=await window.sak.autoPort();
  state.port=result.port;
  el('monitorPort').value=result.port;
  await readLive(false);
}));
el('itemSearch').addEventListener('input',renderTable);
el('savePortBtn').addEventListener('click',()=>action(async()=>{
  const port=Number(el('monitorPort').value);
  await window.sak.savePort(port);state.port=port;
  await readLive(false);
  toast('Connection port saved: '+port);
}));
el('openModInfo').addEventListener('click',()=>action(()=>window.sak.openSiteExternally('mod')));
for(const button of document.querySelectorAll('[data-reload-tool]')){
  button.addEventListener('click',()=>action(()=>window.sak.toolReload(button.dataset.reloadTool)));
}
for(const button of document.querySelectorAll('[data-external-tool]')){
  button.addEventListener('click',()=>action(()=>window.sak.openSiteExternally(button.dataset.externalTool)));
}
el('catalogBack').addEventListener('click',()=>action(()=>window.sak.catalogBack()));
el('catalogHome').addEventListener('click',()=>action(()=>window.sak.catalogHome()));
el('catalogInstall').addEventListener('click',()=>action(async()=>{
  await window.sak.catalogInstall();
  toast('Blueprint download started for '+state.session+'.');
}));
window.sak.onCatalogPage(page=>{state.catalogPage=page;el('catalogBack').disabled=!page.canGoBack;refreshCatalogInstallButton();});
window.sak.onToolStatus(value=>{
  const node=el('toolView-'+value.name);
  if(!node)return;
  if(value.kind==='error')toast(value.name+' cannot load inside the app: '+value.detail,true);
});
function syncPosition(){
  if(state.tab==='blueprints'||TOOL_TABS.has(state.tab))
    syncEmbedded().catch(()=>{});
}
window.addEventListener('resize',syncPosition);
window.addEventListener('scroll',syncPosition,true);
el('browseBlueprintsBtn').addEventListener('click',()=>action(async()=>{
  if(!state.session)throw Error('No blueprint session found; start or save a game first.');
  await window.sak.openSite('blueprints');
}));
el('selectSessionBtn').addEventListener('click',()=>action(()=>chooseSession(el('sessionSelect').value)));
el('autoSessionBtn').addEventListener('click',()=>action(async()=>{
  const result=await window.sak.useActiveSession();
  state.session=result.selectedSession||'';
  await scanAutomatically();
  toast('Automatic session detection enabled.');
}));
el('createSessionBtn').addEventListener('click',()=>action(()=>chooseSession(el('newSession').value.trim())));
el('importBlueprintsBtn').addEventListener('click',()=>action(async()=>{
  if(!state.session)throw Error('Start or save Satisfactory to detect your blueprint session.');
  const result=await window.sak.importBlueprints();
  if(result){await updateInstalled();toast('Installed '+result.installed.length+' blueprint file(s).');}
}));
el('openFolderBtn').addEventListener('click',()=>action(async()=>{
  if(!state.session)throw Error('No blueprint session selected.');
  const error=await window.sak.openBlueprintFolder();
  if(error)throw Error(error);
}));
window.sak.onNotice(payload=>{
  toast(payload.message,payload.isError);
  if(!payload.isError)updateInstalled().catch(()=>{});
});
function renderProtection(result){
  if(!result)return;
  el('adBlockingCheck').checked=!!result.enabled;
  const count=Number(result.blockedRequests)||0;
  const limited=result.source==='fallback';
  el('adBlockingStatus').textContent=result.active?
    ('Protection is active ('+(limited?'basic fallback':'full community rules')+
      '). '+count+' ad/tracker requests blocked this session.'+
      (result.error?' '+result.error:'')) :
    result.error?'Protection is INACTIVE: '+result.error:
    result.enabled?'Preparing ad/tracker filter lists…':
    'Ad/tracker protection is disabled.';
}
el('adBlockingCheck').addEventListener('change',()=>action(async()=>{
  const result=await window.sak.setAdBlocking(el('adBlockingCheck').checked);
  renderProtection(result);
}));
window.sak.onAdBlockState(renderProtection);
el('retryProtectionBtn').addEventListener('click',()=>action(async()=>{
  renderProtection(await window.sak.setAdBlocking(true));
}));
setInterval(async()=>{
  if(state.tab!=='settings')return;
  try{renderProtection(await window.sak.getAdBlocking());}catch{}
},5000);
async function initialize(){
  const settings=await window.sak.settings();
  state.port=settings.port||8080;state.session=settings.session||'';
  const bridge=await window.sak.bridgeStatus();
  const compatible=!!bridge&&bridge.protocol===2;
  el('coreMismatch').hidden=compatible;
  el('coreVersionStatus').textContent=compatible?
    'Main process '+bridge.version+' · Live telemetry and privacy IPC available.' :
    'Old main process detected. Quit and relaunch the updated executable.';
  window.sak.getAdBlocking().then(renderProtection).catch(()=>{});
  el('monitorPort').value=state.port;
  el('enableFrm').checked=state.frmEnabled;
  if(state.session)el('currentSession').textContent='Session: '+state.session;
  if(state.saveMode==='auto')void previewSave();
  await Promise.allSettled([readLive(true),refreshSessions(),scanAutomatically(),state.session?updateInstalled():null]);
}
updateSortHeading();
initialize().catch(error=>toast(error.message,true));
setInterval(()=>{readLive(true).catch(()=>{});},5000);
setInterval(()=>{scanAutomatically().catch(()=>{});},15000);
