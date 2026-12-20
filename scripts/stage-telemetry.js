'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {safeRelative}=require('../src/telemetry-installer');
const mod='SwissArmyKnifeTelemetry';

(async()=>{
  if(process.argv.length!==3)throw Error('Usage: node scripts/stage-telemetry.js /path/to/Alpakit/SwissArmyKnifeTelemetry');
  const input=await fs.realpath(process.argv[2]);
  const root=path.resolve(__dirname,'..','telemetry-bundle');
  const files=[];
  async function walk(dir='',depth=0){
    if(depth>8)throw Error('Unexpected package layout');
    for(const item of await fs.readdir(path.join(input,dir),{withFileTypes:true})){
      const name=path.posix.join(dir,item.name);
      if(!safeRelative(name) || item.isSymbolicLink())throw Error('Unsafe package member');
      if(item.isDirectory())await walk(name,depth+1);
      else if(item.isFile()){
        if(files.length>=250)throw Error('Too many package members');
        const bytes=await fs.readFile(path.join(input,name));
        files.push({path:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
      }
    }
  }
  await walk();
  if(!files.some(x=>x.path===mod+'.uplugin')||
     !files.some(x=>/^Binaries\/Win64\/.+SwissArmyKnifeTelemetry\.dll$/i.test(x.path)))
    throw Error('No packaged Windows telemetry DLL and descriptor found');
  await fs.mkdir(root); // Refuses to overwrite a previously staged bundle.
  for(const file of files){
    const dest=path.join(root,mod,file.path);
    await fs.mkdir(path.dirname(dest),{recursive:true});
    await fs.copyFile(path.join(input,file.path),dest);
  }
  await fs.writeFile(path.join(root,'manifest.json'),JSON.stringify({mod,files},null,2));
  console.log('Verified Windows telemetry bundle staged for electron-builder.');
})().catch(err=>{console.error(err.message);process.exitCode=1;});
