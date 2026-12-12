import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../skills/seo-tools-for-agents/scripts/workspace.mjs', import.meta.url));
function run(...args) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [script, ...args]);
    let message = '';
    p.stderr.on('data', s => { message += s; });
    p.on('error', reject);
    p.on('close', code => code ? reject(Error(message)) : resolve());
  });
}

test('fresh setup imports scoped evidence, preserves decisions and rejects cross-site writes', async t => {
  const tmp = await mkdtemp(join(tmpdir(), 'stfa-workspace-'));
  t.after(() => rm(tmp, {recursive:true, force:true}));
  const server = createServer((req,res) => { res.writeHead(200, {'X-Robots-Tag':'noindex'}); res.end('Fixture'); });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const folder = join(tmp,'client');
  const page = 'http://127.0.0.1:' + server.address().port + '/service';
  await run('init', folder, page, 'Increase <bookings>');
  await run('refresh', folder);
  const site = JSON.parse(await readFile(join(folder,'site.json')));
  site.searchConsoleProperty = page;
  const report = { page, from:'2025-01-01', through:'2025-01-28', gsc:{ property:page, clicks:0, impressions:17 } };
  await writeFile(join(folder,'site.json'), JSON.stringify(site));
  const payload = join(tmp,'report.json');
  await writeFile(payload, JSON.stringify(report));
  await run('import', folder, payload);
  await writeFile(join(folder,'work.json'), JSON.stringify([{status:'done',action:'Inspect indexing directive',evidence:'Header observed',recheck:'Confirm owner intent'}]));
  await run('init', folder, page, 'Replacement');
  await run('refresh', folder);
  const html = await readFile(join(folder,'dashboard.html'),'utf8');
  for (const part of ['Focus page','data:image/webp;base64,','No check scheduled','Header observed','2025-01-28','>17<','Open traffic acquisition','Open search performance']) {
    assert.ok(html.includes(part), part);
  }
  assert.doesNotMatch(html,/Report details|Page responded|Check the exact page|class="intro"|class="priority"/);
  assert.equal(JSON.parse(await readFile(join(folder,'site.json'))).goal,'Increase <bookings>');
  const checkFiles = await readdir(join(folder,'checks'));
  assert.match(await readFile(join(folder,'checks',checkFiles[0]),'utf8'), /noindex/);
  assert.equal((await readdir(join(folder,'checks'))).length,2);
  await assert.rejects(run('init',folder,page+'other','Other'));
  await writeFile(payload, JSON.stringify({...report,page:page+'other'}));
  await assert.rejects(run('import',folder,payload));
  await writeFile(payload, JSON.stringify({...report,gsc:{...report.gsc,property:'sc-domain:another.test'}}));
  await assert.rejects(run('import',folder,payload));
  assert.deepEqual(JSON.parse(await readFile(join(folder,'evidence.json'))),report);
});

test('saved windows compare only adjacent periods, keep project reports and validate chart inputs', async t => {
  const tmp = await mkdtemp(join(tmpdir(), 'stfa-reports-'));
  t.after(() => rm(tmp, {recursive:true, force:true}));
  const folder = join(tmp,'client');
  const page = 'https://example.com/service';
  await run('init',folder,page,'Get more leads');
  const html = () => readFile(join(folder,'dashboard.html'),'utf8');
  assert.match(await html(), /Copy report request/);
  const property = 'sc-domain:example.com';
  await writeFile(join(folder,'site.json'), JSON.stringify({page, goal:'Get more leads', searchConsoleProperty:property}));
  const upload = async report => {
    const file = join(tmp,'input.json');
    await writeFile(file, JSON.stringify(report));
    await run('import', folder, file);
  };
  const old = {page, from:'2025-01-01',through:'2025-01-03',gsc:{property,clicks:0,impressions:100}};
  const daily = [{date:'2025-01-04',clicks:2,impressions:42},{date:'2025-01-06',clicks:1,impressions:38}];
  const report = {page, from:'2025-01-04',through:'2025-01-06',gsc:{property,clicks:3,impressions:80,daily}};
  await upload(old);
  await writeFile(join(folder,'custom-reports.json'),JSON.stringify([{title:'Booked <calls>',source:'Verified CRM',period:'Jan 1',columns:['A','B'],rows:[['</td><script>bad()',null]]}]));
  await upload(report);
  await run('render',folder);
  const view = await html();
  for (const part of ['+3 <span>from 0','−20%','No daily data','Booked &lt;calls&gt;','&lt;script&gt;bad()','custom-reports.json']) assert.ok(view.includes(part),part);
  assert.doesNotMatch(view,/Infinity|NaN|<script>bad|for Codex/);
  for (const invalid of [[...daily].reverse(),[daily[0],daily[0]],[daily[1]], [{...daily[0],date:'2025-01-03'},daily[1]]]) {
    await assert.rejects(upload({...report,gsc:{...report.gsc,daily:invalid}}));
  }
  assert.deepEqual(JSON.parse(await readFile(join(folder,'evidence.json'))),report);
  await upload({...old,from:'2025-01-06',through:'2025-01-08'});
  assert.doesNotMatch(await html(),/class="versus"/);
  await writeFile(join(folder,'custom-reports.json'),'[');
  await run('render',folder);
  assert.match(await html(),/check the format/);
});
