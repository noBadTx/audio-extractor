// Test-runner fixture only. Never imported by the Worker or browser bundle.
import {execFileSync} from 'node:child_process';
import {randomUUID, createHash} from 'node:crypto';

export function previewCreatorFixture(origin) {
  // Never send the cookie to an arbitrary supplied URL or seed production.
  if (origin !== 'https://shipsite-site-prj-6f99a18d-6db-audio-extractor-preview.herry-xiang-com.workers.dev') {
    throw new Error('Creator fixture requires this site’s isolated preview Worker');
  }
  const id = randomUUID(), sub = `fixture-${id}`, token = randomUUID()+randomUUID();
  const hash = createHash('sha256').update(token).digest('hex');
  const expires = Date.now()+5*60_000;
  const execute = sql => execFileSync('node_modules/.bin/wrangler', ['d1','execute','DB','--env','preview','--remote','--command',sql],{stdio:'pipe'});
  return {
    async install(context) {
      execute(`INSERT INTO shipsite_sessions VALUES ('${id}','${hash}','${sub}','creator@example.invalid','${new Date(expires).toISOString()}'); INSERT INTO subscriptions VALUES ('${sub}','creator',${expires});`);
      await context.addCookies([{name:'shipsite_session',value:token,url:origin,httpOnly:true,secure:true,sameSite:'Lax'}]);
    },
    dispose() {
      execute(`DELETE FROM batch_slots WHERE permit IN (SELECT id FROM permits WHERE user_sub='${sub}'); DELETE FROM permits WHERE user_sub='${sub}'; DELETE FROM subscriptions WHERE user_sub='${sub}'; DELETE FROM shipsite_sessions WHERE id='${id}';`);
    }
  };
}
