// node scripts/test-preview-export.mjs https://<deployed-preview>/
// Public, credited Apollo 11 example; no account or test database needed.
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium, webkit} from 'playwright';
import {ZipReader, Uint8ArrayReader, Uint8ArrayWriter} from '@zip.js/zip.js';

const origin = new URL(process.argv[2]).origin;
const root = path.resolve(process.env.EXPORT_EVIDENCE_DIR ?? '.cache/export-evidence');
await mkdir(root,{recursive:true});
const dir = await mkdtemp(path.join(root,'preview-'));
const source = path.join(dir,'apollo-11-first-steps.mp4');
const response = await fetch(new URL('/examples/apollo-11-first-steps.mp4',origin));
assert.ok(response.ok, `Example fetch: ${response.status}`);
await writeFile(source,Buffer.from(await response.arrayBuffer()));
const decode = async (page,file,play,format='mp3') => page.evaluate(async ({base64,play,format})=>{
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const ctx=new AudioContext();
    try {
      const seconds=(await ctx.decodeAudioData(bytes.buffer.slice(0))).duration;
      if(!play)return {seconds};
      const url=URL.createObjectURL(new Blob([bytes],{type:format==='wav'?'audio/wav':'audio/mpeg'}));
      const audio=new Audio(url);
      try {
        await audio.play();
        const deadline=performance.now()+5000;
        while(audio.currentTime<0.2 && performance.now()<deadline)await new Promise(r=>setTimeout(r,30));
        return {seconds,played:audio.currentTime};
      } finally {audio.pause();URL.revokeObjectURL(url);}
    } finally {await ctx.close();}
  },{base64:file.toString('base64'),play,format});

const browser = await chromium.launch();
try {
  const page = await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
  await page.goto(origin);
  const panel = page.locator('[data-tool-id=extract]');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'),panel.getByLabel('Choose a video',{exact:true}).click()]);
  await chooser.setFiles(source);
  await panel.locator('select').selectOption('mp3');
  await panel.getByRole('button',{name:'Extract audio',exact:true}).click();
  const result = panel.locator('[data-tool-result]');
  await result.getByRole('button',{name:'Play preview',exact:true}).click();
  await page.waitForFunction(()=>{const a=document.querySelector('[data-tool-id=extract] audio');return a && !a.paused && a.currentTime>0.2});
  await result.getByRole('button',{name:'Pause preview',exact:true}).click();
  assert.ok(await result.locator('audio').evaluate(a=>a.paused));
  const [download] = await Promise.all([page.waitForEvent('download'),result.getByRole('button',{name:'Download audio',exact:true}).press('Enter')]);
  assert.equal(download.suggestedFilename(),'apollo-11-first-steps.mp3');
  assert.equal(await download.failure(),null);
  const saved = path.join(dir,download.suggestedFilename());
  await download.saveAs(saved);
  const bytes = await readFile(saved);
  assert.ok(bytes.length>0);
  const input=await decode(page,await readFile(source),false);
  const output=await decode(page,bytes,true);
  assert.ok(input.seconds>1 && Math.abs(input.seconds-output.seconds)<0.1,JSON.stringify({input,output}));
  assert.ok(output.played>=0.2,JSON.stringify(output));
  console.log({origin,downloadEvent:true,saved,bytes:bytes.length,sourceSeconds:input.seconds,...output});
} finally {await browser.close();}

const second = await fetch(new URL('/examples/apollo-11-restored-moonwalk.mp4',origin));
assert.ok(second.ok, `Second example fetch: ${second.status}`);
const inputs = [await readFile(source), Buffer.from(await second.arrayBuffer())];
const stems = ['apollo-11-first-steps','apollo-11-restored-moonwalk'];
for(const engine of [chromium,webkit]){
  const batchBrowser=await engine.launch();
  try {
    const page=await batchBrowser.newPage({acceptDownloads:true});
    await page.goto(origin);
    const durations=[];
    for(const input of inputs) durations.push((await decode(page,input,false)).seconds);
    const panel=page.locator('[data-tool-id=batch]');
    for(const format of ['wav','mp3']){
      const dest=path.join(dir,engine.name(),format);
      await mkdir(dest,{recursive:true});
      await panel.locator('select').selectOption(format);
      await panel.getByRole('button',{name:/Load batch example/}).click();
      await panel.locator('li').nth(1).waitFor();
      await panel.getByRole('button',{name:'Export a batch',exact:true}).click();
      const names=stems.map(stem=>`${stem}.${format}`);
      for(const name of names) await panel.getByRole('link',{name,exact:true}).waitFor();
      console.log(engine.name(),format,'both rows generated');
      const archive=panel.getByRole('link',{name:'Download ZIP',exact:true});
      await archive.waitFor();
      console.log(engine.name(),format,'ZIP ready');
      const [download]=await Promise.all([page.waitForEvent('download'),archive.click()]);
      assert.equal(download.suggestedFilename(),`extracted-audio-${format}.zip`);
      assert.equal(await download.failure(),null);
      const saved=path.join(dest,download.suggestedFilename());
      await download.saveAs(saved);
      const zip=await readFile(saved);
      const reader=new ZipReader(new Uint8ArrayReader(zip));
      try {
        const entries=await reader.getEntries();
        assert.deepEqual(entries.map(entry=>entry.filename).sort(),[...names].sort());
        for(const entry of entries){
          assert.equal(entry.directory,false);
          const unpacked=path.join(dest,entry.filename);
          await writeFile(unpacked,await entry.getData(new Uint8ArrayWriter(),{checkSignature:true}));
          const bytes=await readFile(unpacked);
          const output=await decode(page,bytes,true,format);
          const sourceSeconds=durations[names.indexOf(entry.filename)];
          assert.ok(sourceSeconds>1 && Math.abs(sourceSeconds-output.seconds)<0.1 && output.played>=0.2,JSON.stringify({sourceSeconds,output}));
          console.log({engine:engine.name(),format,downloadEvent:true,saved,zipBytes:zip.length,unpacked,bytes:bytes.length,sourceSeconds,...output});
        }
      } finally {await reader.close();}
    }
  } finally {await batchBrowser.close();}
}
