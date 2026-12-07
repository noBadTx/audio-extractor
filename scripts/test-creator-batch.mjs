// Usage: node scripts/test-creator-batch.mjs http://127.0.0.1:8787
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const tool = JSON.parse(await readFile('lib/site-config.json')).toolSpecs.find(t=>t.id==='batch');
const sample = tool.acceptance.find(c=>c.id==='verified-creator-pair');
const {name,mimeType,base64} = sample.files.videos;
const file = {name,mimeType,buffer:Buffer.from(base64,'base64')};
// Replay the same case on a running free-first build, without a session.
const origin = new URL(process.argv[2]).origin;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({acceptDownloads:true});
  await page.goto(origin);
  const panel = page.locator('[data-tool-id=batch]');
  await panel.locator('[type=file]').setInputFiles([file,file]);
  await panel.locator('select').selectOption(sample.given.format);
  await panel.locator('[data-tool-primary]').click();
  await panel.and(page.locator('[data-state=success]')).waitFor({timeout:8000});
  for(const action of sample.actions.filter(a=>a.do==='download')){
    const pending = page.waitForEvent('download'); await panel.locator(action.target).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(),await panel.locator(action.target).getAttribute('download'));
    const bytes = await readFile(await download.path());
    assert.equal(bytes.toString('ascii',0,4),'RIFF'); assert.equal(bytes.toString('ascii',8,12),'WAVE');
    let rate=0, length=0;
    for(let i=12;i+8<=bytes.length;){const key=bytes.toString('ascii',i,i+4),len=bytes.readUInt32LE(i+4);assert.ok(i+8+len<=bytes.length);if(key==='fmt ')rate=bytes.readUInt32LE(i+16);if(key==='data')length=len;i+=8+len+(len%2)}
    assert.ok(rate>0 && length/rate>=action.minSeconds,`WAV too short: ${length/rate}s`);
    console.log(download.suggestedFilename(),bytes.length,'bytes,',length/rate,'seconds');
  }
} finally {
  await browser.close();
}
