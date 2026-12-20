'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const MOD='SwissArmyKnifeTelemetry';

async function isFile(file){
  try{return (await fs.lstat(file)).isFile();}catch{return false;}
}
async function findSteamGame(steamRoots){
  for(const root of steamRoots.filter(Boolean)){
    const libraries=new Set([root]);
    try {
      const list=await fs.readFile(path.join(root,'steamapps','libraryfolders.vdf'),'utf8');
      for(const m of list.matchAll(/"path"\s+"([^"]+)"/gi))libraries.add(m[1].replace(/\\\\/g,'\\'));
    }catch{}
    for(const library of libraries){
      if(!path.isAbsolute(library))continue;
      const game=path.join(library,'steamapps','common','Satisfactory');
      if(await isFile(path.join(game,'FactoryGame.exe'))) return game;
    }
  }
  return null;
}
function sha(bytes) {return createHash('sha256').update(bytes).digest('hex');}
function safeRelative(name){
  return typeof name==='string' && /^[A-Za-z0-9_.\/-]+$/.test(name) &&
    name.split('/').every(part=>part && part!=='.' && part!=='..');
}
async function installBundledTelemetry({bundle,game}){
  let manifest;
  try {
    manifest=JSON.parse(await fs.readFile(path.join(bundle,'manifest.json'),'utf8'));
  }catch(err){return {status:err.code==='ENOENT'?'bundle-missing':'bundle-invalid'};}
  if(!game)return {status:'game-not-found'};
  if(!await isFile(path.join(game,'FactoryGame.exe')))return {status:'game-not-found'};
  const mods=path.join(game,'FactoryGame','Mods');
  const target=path.join(mods,MOD);
  // Respect an existing profile: never overwrite another package or use the
  // mod manager's apply command, which could reconcile/remove unrelated mods.
  try { await fs.lstat(target); return {status:'already-installed'}; }
  catch(err){if(err.code!=='ENOENT')throw err;}
  if(!await isFile(path.join(mods,'SML','SML.uplugin')))return {status:'loader-missing'};
  const modsStat=await fs.lstat(mods);
  if(!modsStat.isDirectory() || modsStat.isSymbolicLink())return {status:'unsafe-folder'};
  if(manifest.mod!==MOD || !Array.isArray(manifest.files) || manifest.files.length>250 ||
     !manifest.files.some(f=>f.path===MOD+'.uplugin') ||
     !manifest.files.some(f=>/^Binaries\/Win64\/.+\.dll$/i.test(f.path)))return {status:'bundle-invalid'};
  const files=new Map();
  let total=0;
  for(const row of manifest.files){
    if(!row || !safeRelative(row.path) || !/^[a-f0-9]{64}$/.test(row.sha256) ||
       !Number.isInteger(row.bytes) || row.bytes<1 || (total+=row.bytes)>128*1024*1024 ||
       files.has(row.path.toLowerCase()))return {status:'bundle-invalid'};
    const source=path.join(bundle,MOD,row.path);
    const stat=await fs.lstat(source).catch(()=>null);
    if(!stat?.isFile() || stat.size!==row.bytes)return {status:'bundle-invalid'};
    const bytes=await fs.readFile(source);
    if(sha(bytes)!==row.sha256)return {status:'bundle-invalid'};
    files.set(row.path.toLowerCase(),{path:row.path,bytes});
  }
  const staging=await fs.mkdtemp(path.join(mods,'.sak-staging-'));
  try {
    for(const {path:relative,bytes} of files.values()){
      const dest=path.join(staging,relative);
      await fs.mkdir(path.dirname(dest),{recursive:true});
      await fs.writeFile(dest,bytes,{flag:'wx'});
    }
    await fs.rename(staging,target);
    return {status:'installed'};
  }finally{await fs.rm(staging,{recursive:true,force:true});}
}
module.exports={findSteamGame,installBundledTelemetry,safeRelative};
