// Run after npm run build. Exercise the real Worker and UI using a disposable local D1.
import {previewCreatorFixture} from './preview-creator-fixture.mjs';
import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {randomUUID, createHash} from 'node:crypto';
import {mkdtemp, rm, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium, webkit} from 'playwright';
import {ZipReader, Uint8ArrayReader, Uint8ArrayWriter} from '@zip.js/zip.js';

const tool = JSON.parse(await readFile('lib/site-config.json')).toolSpecs.find(t=>t.id==='batch');
const sample = tool.acceptance.find(c=>c.id==='verified-creator-pair');
const {name,mimeType,base64} = sample.files.videos;
const file = {name,mimeType,buffer:Buffer.from(base64,'base64')};
const dir = await mkdtemp(path.join(tmpdir(),'creator-batch-'));
const cli = 'node_modules/.bin/wrangler';
const flags = ['--env','preview','--local','--persist-to',dir];
// --preview replays the same acceptance case on the deployed preview Worker.
const preview = process.argv.includes('--preview');
let origin, token, fixture, browser, server;
try {
  if (preview) {
    origin = 'https://shipsite-site-prj-6f99a18d-6db-audio-extractor-preview.herry-xiang-com.workers.dev';
  } else {
    token = randomUUID(); const hash = createHash('sha256').update(token).digest('hex');
    const expiry = Date.now()+3600000;
    execFileSync(cli,['d1','migrations','apply','DB',...flags],{stdio:['ignore','pipe','pipe']});
    execFileSync(cli,['d1','execute','DB',...flags,'--command',
      `INSERT INTO shipsite_sessions VALUES ('session','${hash}','user','test@example.invalid','${new Date(expiry).toISOString()}'); INSERT INTO subscriptions VALUES ('user','creator',${expiry});`]);
    const socket = net.createServer(); await new Promise(r=>socket.listen(0,'127.0.0.1',r));
    const {port} = socket.address(); await new Promise(r=>socket.close(r));
    origin = `http://127.0.0.1:${port}`;
    server = spawn(cli,['dev',...flags,'--ip','127.0.0.1','--port',String(port)],{detached:true,stdio:'ignore'});
  }
  let response;
  for(let n=0;n<100;n++){try{response=await fetch(origin+'/api/batch/allowance');break}catch{await delay(200)}}
  assert.equal(response?.status,401,'anonymous allowance');
  assert.equal((await fetch(origin+'/api/batch/reserve',{method:'POST',body:JSON.stringify({key:randomUUID(),count:2})})).status,401,'anonymous reservation');
  async function save(page, control, name) {
    const [download] = await Promise.all([page.waitForEvent('download', {timeout:10000}), control.click()]);
    assert.equal(download.suggestedFilename(),name);
    assert.equal(await download.failure(),null);
    return readFile(await download.path());
  }
  async function play(page, bytes, format, selector, minSeconds) {
    if(format==='wav'){
      assert.equal(bytes.toString('ascii',0,4),'RIFF'); assert.equal(bytes.toString('ascii',8,12),'WAVE');
      let rate=0, length=0;
      for(let i=12;i+8<=bytes.length;){const key=bytes.toString('ascii',i,i+4),len=bytes.readUInt32LE(i+4);assert.ok(i+8+len<=bytes.length);if(key==='fmt ')rate=bytes.readUInt32LE(i+16);if(key==='data')length=len;i+=8+len+(len%2)}
      assert.ok(rate>0 && length/rate>=minSeconds,`WAV too short: ${length/rate}s`);
    }
    const proof = await page.evaluate(async ({base64,format,selector})=>{
      const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
      const player=selector?document.querySelector(selector):new Audio();
      if(!player)throw Error('Missing visible audio player');
      const context=new AudioContext();
      let url;
      try {
        const decoded=await context.decodeAudioData(bytes.buffer.slice(0));
        if(!selector){url=URL.createObjectURL(new Blob([bytes],{type:format==='wav'?'audio/wav':'audio/mpeg'}));player.src=url;}
        player.currentTime=0;
        await player.play();
        const deadline=performance.now()+4000;
        while(player.currentTime<0.08 && performance.now()<deadline)await new Promise(r=>setTimeout(r,30));
        player.pause();
        return {seconds:decoded.duration,played:player.currentTime,paused:player.paused};
      } finally {player.pause();if(url)URL.revokeObjectURL(url);await context.close();}
    },{base64:bytes.toString('base64'),format,selector});
    assert.ok(proof.seconds>=minSeconds && proof.played>=0.08 && proof.paused,JSON.stringify(proof));
    return proof;
  }
  for(const engine of [chromium,webkit]){
    browser=await engine.launch();
    const ctx=await browser.newContext({acceptDownloads:true});
    const page=await ctx.newPage();
    await page.goto(origin);
    const panel=page.locator('[data-tool-id=batch]');
    const upload=async format=>{await panel.locator('[type=file]').setInputFiles([file,file]);await panel.locator('select').selectOption(format);await panel.locator('[data-tool-primary]').click()};
    await upload(sample.given.format);
    await page.waitForSelector('[data-tool-id=batch][data-state=error]');
    console.log(engine.name(),'anonymous denied:',await panel.locator('[role=status]').innerText());
    assert.equal(await panel.locator('[download]').count(),0);
    const extract=page.locator('[data-tool-id=extract]');
    await extract.locator('[type=file]').setInputFiles(file);
    await extract.locator('select').selectOption('wav');
    await extract.locator('[data-tool-primary]').click();
    const single=await save(page,extract.getByRole('button',{name:'Download audio',exact:true}),'Lesson.wav');
    console.log(engine.name(),'anonymous single WAV saved',single.length,await play(page,single,'wav','[data-tool-id=extract] audio',0.5));
    if(preview)fixture=previewCreatorFixture(origin);
    if(fixture)await fixture.install(ctx);
    else await ctx.addCookies([{name:'shipsite_session',value:token,url:origin,httpOnly:true}]);
    const remaining=async()=>(await (await ctx.request.get(origin+'/api/batch/allowance')).json()).remaining;
    const before=await remaining();
    await page.reload();
    for(const format of [sample.given.format,'mp3']){
      console.log(engine.name(),format,'start export');
      await upload(format);
      try{await page.waitForSelector('[data-tool-id=batch][data-state=success]',{timeout:8000});}
      catch(e){throw Error(`Batch did not finish (${engine.name()} ${format}): ${await panel.innerText()}`,{cause:e});}
      const names=[`Lesson.${format}`,`Lesson-2.${format}`];
      const steps=sample.actions.filter(a=>a.do==='download');
      const rows=[];
      for(const [i,name] of names.entries()){
        const control=format===sample.given.format?panel.locator(steps[i].target):panel.getByRole('link',{name,exact:true});
        const bytes=await save(page,control,name);
        assert.ok(bytes.length>=(format==='wav'?(steps[i].minBytes??1):1));
        rows.push(bytes);
        console.log(engine.name(),name,'row saved',bytes.length,await play(page,bytes,format,`[data-tool-id=batch] li:nth-child(${i+1}) audio`,steps[i].minSeconds));
      }
      const archive=panel.locator('[data-batch-archive]');
      await archive.waitFor({state:'visible',timeout:5000});
      console.log(engine.name(),format,'ZIP ready; clicking visible save link');
      const zip=await save(page,archive,`extracted-audio-${format}.zip`);
      const reader=new ZipReader(new Uint8ArrayReader(zip));
      try{
        const entries=await reader.getEntries();
        assert.deepEqual(entries.map(e=>e.filename).sort(),[...names].sort());
        for(const entry of entries){
          assert.equal(entry.directory,false);
          const bytes=Buffer.from(await entry.getData(new Uint8ArrayWriter(),{checkSignature:true}));
          assert.deepEqual(bytes,rows[names.indexOf(entry.filename)]);
          console.log(engine.name(),entry.filename,'ZIP entry saved and played',bytes.length,await play(page,bytes,format,null,0.5));
        }
      }finally{await reader.close();}
      assert.equal(await remaining(),before-(format===sample.given.format?2:4));
      console.log(engine.name(),format,'ZIP saved',zip.length,'bytes');
    }
    if(fixture){fixture.dispose();fixture=undefined;}
    await browser.close(); browser=undefined;
  }
} finally {
  if (fixture) fixture.dispose();
  await browser?.close(); if(server?.pid && server.exitCode===null)process.kill(-server.pid,'SIGTERM');
  await rm(dir,{recursive:true,force:true,maxRetries:3});
}
