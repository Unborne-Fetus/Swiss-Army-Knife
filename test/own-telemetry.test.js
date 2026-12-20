'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const os=require('node:os');
const path=require('node:path');
const fs=require('node:fs/promises');
const {createHash}=require('node:crypto');
const {currentSnapshot}=require('../src/own-telemetry');
const {findSteamGame,installBundledTelemetry}=require('../src/telemetry-installer');
const now=Date.parse('2026-12-20T07:00:00Z');
const sample={schema:1,session:'1'.repeat(32),capturedAt:new Date(now).toISOString(),
  items:[{id:'Desc_IronPlate_C',stored:70,cloud:30}]};
test('local telemetry is live only for fresh, validated sample data',()=>{
  const live=currentSnapshot(sample,now+1000);
  assert.equal(live.source,'own-mod');
  assert.equal(live.items[0].total,100);
  assert.equal(live.items[0].produced,null);
  assert.equal(currentSnapshot(sample,now+21000),null);
  assert.equal(currentSnapshot({...sample,items:[...sample.items,...sample.items]},now),null);
  assert.equal(currentSnapshot({...sample,items:[{...sample.items[0],cloud:-1}]},now),null);
});
const mod='SwissArmyKnifeTelemetry';
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'sak-installer-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const steam=path.join(root,'steam'), game=path.join(steam,'steamapps','common','Satisfactory');
  const mods=path.join(game,'FactoryGame','Mods');
  const bundle=path.join(root,'bundle');
  const put=async(file,content)=>{await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,content);};
  await put(path.join(game,'FactoryGame.exe'),'test game');
  const files=[];
  for(const relative of [mod+'.uplugin','Binaries/Win64/FactoryGame-'+mod+'.dll']){
    const bytes=Buffer.from('test fixture '+relative);
    await put(path.join(bundle,mod,relative),bytes);
    files.push({path:relative,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  await put(path.join(bundle,'manifest.json'),JSON.stringify({mod,files}));
  return {steam,game,mods,bundle,put,files,root};
}
test('installer detects Steam and installs only the bundled mod with SML present',async t=>{
  const f=await fixture(t);
  assert.equal(await findSteamGame([f.steam]),f.game);
  assert.equal((await installBundledTelemetry(f)).status,'loader-missing');
  await f.put(path.join(f.mods,'SML','SML.uplugin'),'loader');
  await f.put(path.join(f.mods,'OtherMod','keep.txt'),'unchanged');
  assert.equal((await installBundledTelemetry(f)).status,'installed');
  assert.equal((await installBundledTelemetry(f)).status,'already-installed');
  assert.equal(await fs.readFile(path.join(f.mods,'OtherMod','keep.txt'),'utf8'),'unchanged');
  assert.deepEqual((await fs.readdir(f.mods)).sort(),['OtherMod','SML',mod].sort());
});
test('missing or malformed bundles never create a mod directory',async t=>{
  const f=await fixture(t);
  await f.put(path.join(f.mods,'SML','SML.uplugin'),'loader');
  assert.equal((await installBundledTelemetry({...f,bundle:path.join(f.root,'missing')})).status,'bundle-missing');
  const corrupted={...f.files[0],path:'../../bad.dll'};
  await f.put(path.join(f.bundle,'manifest.json'),JSON.stringify({mod,files:[...f.files,corrupted]}));
  assert.equal((await installBundledTelemetry(f)).status,'bundle-invalid');
  assert.deepEqual(await fs.readdir(f.mods),['SML']);
});
