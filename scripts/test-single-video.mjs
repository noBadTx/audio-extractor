// npm run test:single-video -- https://preview.example/
// Requires native ffmpeg on PATH (or FFMPEG=/path/to/ffmpeg) and Playwright Chromium.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, webkit} from 'playwright';

const origin = new URL(process.argv[2]).origin;
const ffmpeg = (...args) => execFileSync(process.env.FFMPEG || 'ffmpeg', ['-hide_banner','-loglevel','error','-nostdin',...args]);
const tmp = await mkdtemp(join(tmpdir(), 'single-video-'));
let browser;
try {
  // Four distinct one-second notes; PCM in MKV avoids source encoder delay.
  const notes = [320, 480, 640, 800];
  const source = join(tmp, 'Four notes.mkv');
  ffmpeg('-f','lavfi','-i','color=c=teal:s=96x64:r=10:d=4',
    ...notes.flatMap(hz => ['-f','lavfi','-i',`sine=frequency=${hz}:sample_rate=48000:duration=1`]),
    '-filter_complex','[1:a][2:a][3:a][4:a]concat=n=4:v=0:a=1[a]',
    '-map','0:v','-map','[a]','-c:v','mpeg4','-c:a','pcm_s16le',source);
  browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch();
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  async function checkActions(state) {
    const actions = await page.locator('a,button,input,select,option,summary,[role=button],[role=link]').evaluateAll(nodes => nodes.map(n => [n.innerText,n.value,n.title,n.getAttribute('aria-label'),n.getAttribute('href')].filter(Boolean).join(' ')));
    assert.deepEqual(actions.filter(s => /transcri|caption|subtitle|speech[- ]to[- ]text|audio[- ]to[- ]text/i.test(s)), [], state);
  }
  await page.goto(origin);
  await checkActions('home and navigation');
  const choice = page.waitForEvent('filechooser');
  await page.getByLabel('Choose a video',{exact:true}).click();
  await (await choice).setFiles(source);
  await page.locator('#tool[data-state=ready]').waitFor();
  await page.getByRole('button',{name:'Extract audio',exact:true}).click();
  const result = page.locator('[data-tool-id="extract"] [data-tool-result]');
  await result.waitFor();
  await checkActions('completed result and navigation');
  await result.getByRole('button',{name:'Play preview'}).click();
  await page.waitForFunction(()=>{const a=document.querySelector('audio');return a && !a.paused && a.currentTime>0.2});
  await result.getByRole('button',{name:'Pause preview'}).click();
  assert.ok(await result.locator('audio').evaluate(a=>a.paused));
  const waiting = page.waitForEvent('download');
  const save = result.getByRole('button',{name:'Download audio',exact:true});
  await save.focus();
  await save.press('Enter');
  const download = await waiting;
  assert.equal(download.suggestedFilename(),'Four notes.mp3');
  const out = join(tmp,download.suggestedFilename());
  await download.saveAs(out);
  // Force the independent native MP3 demuxer; compare every 20 ms window
  // (including both ends) with the known waveform, independent of gain.
  const pcm = ffmpeg('-f','mp3','-i',out,'-map','0:a:0','-ac','1','-ar','48000','-f','s16le','pipe:1');
  const samples = pcm.length/2;
  assert.equal(samples,4*48000,'complete four-second track');
  let minCorrelation=1;
  for(let i=0;i<samples;i+=960){
    const hz=notes[Math.floor(i/48000)];
    let xy=0,xx=0,yy=0;
    for(let j=i;j<i+960;j++){
      const x=Math.sin(2*Math.PI*hz*j/48000), y=pcm.readInt16LE(j*2);
      xy+=x*y; xx+=x*x; yy+=y*y;
    }
    const corr=xy/Math.sqrt(xx*yy);
    assert.ok(corr>0.98,`waveform mismatch at ${i/48000}s: ${corr}`);
    assert.ok(Math.sqrt(yy/960)>1800,'unexpected attenuation');
    minCorrelation=Math.min(corr,minCorrelation);
  }
  console.log({origin,filename:download.suggestedFilename(),samples,notes,minCorrelation,playPause:'passed',transcriptionActions:0});
  await page.goto(new URL('/pricing/',origin).href);
  const prices=page.locator('.tiers .price');
  for(const [cycle,amount,bill] of [['Monthly','$6/month','Billed $6 monthly.'],['Yearly','$5/month','Billed $60 yearly. Save 16.7%.']]){
    await page.getByRole('button',{name:cycle,exact:true}).click();
    assert.deepEqual(await prices.allTextContents(),['$0',amount]);
    await page.getByText(bill,{exact:true}).waitFor();
    await page.locator('.tiers').getByText(/coming soon/i).waitFor();
    console.log(cycle,amount,bill);
  }
} finally {
  await browser?.close();
  await rm(tmp,{recursive:true,force:true});
}
