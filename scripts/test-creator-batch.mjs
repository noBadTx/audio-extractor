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
import {chromium} from 'playwright';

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
    fixture = previewCreatorFixture(origin);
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
  browser = await chromium.launch(); const ctx = await browser.newContext();
  const page = await ctx.newPage(); await page.goto(origin);
  const panel = page.locator('[data-tool-id=batch]');
  const upload = async()=>{await panel.locator('[type=file]').setInputFiles([file,file]);await panel.locator('select').selectOption(sample.given.format);await panel.locator('[data-tool-primary]').click()};
  await upload(); await page.waitForSelector('[data-tool-id=batch][data-state=error]');
  console.log('Anonymous:',await panel.locator('[role=status]').innerText());
  assert.equal(await panel.locator('[download]').count(),0);
  if (fixture) await fixture.install(ctx);
  else await ctx.addCookies([{name:'shipsite_session',value:token,url:origin,httpOnly:true}]);
  await page.reload(); await upload();
  await page.waitForSelector('[data-tool-id=batch][data-state=success]',{timeout:8000});
  for(const action of sample.actions.filter(a=>a.do==='download')){
    const pending = page.waitForEvent('download'); await panel.locator(action.target).click();
    const download = await pending; const bytes = await readFile(await download.path());
    assert.equal(bytes.toString('ascii',0,4),'RIFF'); assert.equal(bytes.toString('ascii',8,12),'WAVE');
    let rate=0, length=0;
    for(let i=12;i+8<=bytes.length;){const key=bytes.toString('ascii',i,i+4),len=bytes.readUInt32LE(i+4);assert.ok(i+8+len<=bytes.length);if(key==='fmt ')rate=bytes.readUInt32LE(i+16);if(key==='data')length=len;i+=8+len+(len%2)}
    assert.ok(rate>0 && length/rate>=action.minSeconds,`WAV too short: ${length/rate}s`);
    console.log(download.suggestedFilename(),bytes.length,'bytes,',length/rate,'seconds');
  }
  assert.equal((await (await ctx.request.get(origin+'/api/batch/allowance')).json()).remaining,198);
} finally {
  if (fixture) fixture.dispose();
  await browser?.close(); if(server?.pid && server.exitCode===null)process.kill(-server.pid,'SIGTERM');
  await rm(dir,{recursive:true,force:true,maxRetries:3});
}
