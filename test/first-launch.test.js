'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {SavePreview}=require('../src/save-preview');
const {probeFRM,findFRM}=require('../src/live-diagnostics');
const {getLiveSnapshot}=require('../src/telemetry');
const t0=Date.parse('2026-01-01T00:01Z');
const f=(path,age=3000,bytes=100)=>({path,bytes,modifiedAt:new Date(t0-age).toISOString()});

test('no local saves returns a setup hint rather than an error',async()=>{
  const local=new SavePreview({list:async()=>[],load:()=>assert.fail('must not load')});
  assert.deepEqual(await local.latest(),{status:'no-saves'});
});
test('recently written save is skipped and newest readable fallback is marked',async()=>{
  const seen=[];
  const local=new SavePreview({now:()=>t0,list:async()=>[f('writing.sav',100),f('bad.sav'),f('previous.sav')],
    load:async path=>{seen.push(path);if(path==='bad.sav')throw Error('corrupt');return {name:path,mode:'save'};}});
  assert.deepEqual(await local.latest(),{status:'ready',older:true,snapshot:{name:'previous.sav',mode:'save'}});
  assert.deepEqual(seen,['bad.sav','previous.sav']);
});
test('automatic refresh deduplicates reads and reloads only changed snapshots',async()=>{
  let size=100,reads=0;
  const local=new SavePreview({now:()=>t0,list:async()=>[f('latest.sav',3000,size)],load:async()=>({reads:++reads})});
  const [a,b]=await Promise.all([local.latest(),local.latest()]);
  assert.deepEqual(a,b);
  assert.deepEqual(await local.latest(),a);
  assert.equal(reads,1);
  size++;
  assert.equal((await local.latest()).snapshot.reads,2);
});
test('HTTP service rejects non-FRM replies, does not follow redirects, and skips unnecessary machine reads',async t=>{
  let inventory='wrong', machineCalls=0;
  const server=http.createServer((req,res)=>{
    if(req.url==='/getWorldInv'){
      if(inventory==='redirect'){res.writeHead(302,{Location:'/forwarded'});return res.end();}
      if(inventory==='wrong')return res.end('<h1>Steam DevTools</h1>');
      return res.end(JSON.stringify([{ClassName:'Desc_IronPlate_C',Name:'Iron Plate',Amount:164}]));
    }
    if(req.url==='/getCloudInv')return res.end(JSON.stringify([{ClassName:'Desc_IronPlate_C',Amount:36}]));
    if(req.url==='/getProdStats')return res.end(JSON.stringify([{ClassName:'Desc_IronPlate_C',CurrentProd:20,CurrentConsumed:5}]));
    if(req.url==='/getFactory')machineCalls++;
    res.writeHead(404);res.end();
  });
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const {port}=server.address();
  assert.equal((await probeFRM(port)).kind,'wrong-service');
  inventory='redirect';
  assert.equal((await probeFRM(port)).ok,false);
  inventory='valid';
  const live=await findFRM(port,{manual:true,config:{}});
  assert.equal(live.ok,true);
  const snapshot=await getLiveSnapshot(port,{world:live.world});
  assert.equal(machineCalls,0);
  assert.equal(snapshot.items[0].total,200);
  assert.equal(snapshot.items[0].net,15);
});
