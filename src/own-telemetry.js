'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {saveRoot}=require('./saves');
const {prettyName}=require('./inventory');
const MAX_BYTES=2*1024*1024;
function currentSnapshot(payload,now=Date.now()) {
  const at=Date.parse(payload?.capturedAt);
  if(payload?.schema!==1 || typeof payload.session!=='string' ||
    !/^[a-f0-9]{32}$/i.test(payload.session) || !Number.isFinite(at) ||
    at>now+5000 || now-at>20000 || !Array.isArray(payload.items) || payload.items.length>15000)return null;
  const ids=new Set(), items=[];
  for(const row of payload.items){
    if(!row || typeof row.id!=='string' || !/^[A-Za-z0-9_]{1,160}$/.test(row.id) ||
      ids.has(row.id) || ![row.stored,row.cloud].every(n=>Number.isSafeInteger(n)&&n>=0) ||
      !Number.isSafeInteger(row.stored+row.cloud))return null;
    ids.add(row.id);
    items.push({id:row.id,name:prettyName(row.id),stored:row.stored,cloud:row.cloud,
      total:row.stored+row.cloud,produced:null,consumed:null,net:null});
  }
  return {mode:'live',source:'own-mod',rateSource:'unavailable',capturedAt:new Date(at).toISOString(),
    session:payload.session,items:items.sort((a,b)=>a.name.localeCompare(b.name)),
    warnings:['Live storage and Dimensional Depot counts. Changes in inventory are not machine throughput.']};
}
async function readOwnTelemetry(file=path.join(path.dirname(saveRoot()),'SwissArmyKnife','telemetry.json')){
  let handle;
  try {
    const info=await fs.lstat(file);
    if(!info.isFile() || info.size>MAX_BYTES)return null;
    handle=await fs.open(file,'r');
    const bytes=Buffer.alloc(info.size+1);
    const {bytesRead}=await handle.read(bytes,0,bytes.length,0);
    if(bytesRead!==info.size)return null;
    return currentSnapshot(JSON.parse(bytes.subarray(0,bytesRead).toString('utf8')));
  }catch{return null;}finally{if(handle)await handle.close();}
}
module.exports={currentSnapshot,readOwnTelemetry};
