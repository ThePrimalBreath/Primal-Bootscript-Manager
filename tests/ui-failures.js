// When the engine fails, the app has to say so, and must not lose or overwrite anything.
const { chromium } = require('playwright');
const { execFile, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const root = path.join(__dirname, '..', 'dist', 'stage');
const T = path.join(os.tmpdir(), 'pbsm-test-' + path.basename(__filename, '.js')).replace(/\\/g, '/');
fs.rmSync(T, { recursive: true, force: true });
fs.mkdirSync(T + '/mod', { recursive: true });
execFileSync('cp', ['-r', root + '/.', T + '/mod/']);
const env = { ...process.env, BSR_ROOT: T + '/data', BSR_BACKUP_DIR: T + '/bk', BSR_MODDIR: T + '/mod' };
const pb = (...a) =>
  execFileSync('sh', [T + '/mod/bin/pbsr', ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
let bad = 0;
const ok = (c, m) => {
  if (!c) bad++;
  console.log(c ? 'PASS' : 'FAIL', m);
};
const b64 = (s) => Buffer.from(s).toString('base64');

(async () => {
  pb('init');
  pb('save', 's1', 'post', '1', b64('First one'), b64('echo first'));
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 400, height: 900 } });
  pg.setDefaultTimeout(60000);
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.route('**/mui.kernelsu.org/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  let fail = null; // engine commands matching this answer with an error
  let calls = [];
  await pg.exposeFunction('hostExec', (cmd) => {
    const args = cmd.replace(/^sh '[^']*' /, '').replace(/'/g, '');
    calls.push(args);
    if (fail && fail.test(args)) return [1, '', 'made to fail'];
    const c = cmd.replace('/data/adb/modules/primal-bootscript-manager/bin/pbsr', T + '/mod/bin/pbsr');
    return new Promise((res) => execFile('sh', ['-c', c], { env }, (e, so, se) => res([e ? e.code || 1 : 0, so, se])));
  });
  await pg.addInitScript(() => {
    window.ksu = { exec: (cmd, o, cb) => window.hostExec(cmd).then(([e, so, se]) => window[cb](e, so, se)) };
  });
  await pg.goto('file://' + (T[0] === '/' ? '' : '/') + T + '/mod/webroot/index.html');
  await pg.waitForSelector('text=First one');
  const said = (re) => pg.waitForFunction((s) => new RegExp(s).test(document.querySelector('#snack').textContent), re);
  const press = async (label) => {
    await pg.click(`.dialog button:text-is("${label}")`);
  };
  const start = (code) => pg.evaluate((c) => void (window.__p = (0, eval)(c)), code);
  const done = () => pg.evaluate(() => window.__p);
  const backup = (body, name = 'First one') =>
    JSON.stringify({
      format: 'primal-bootscript-manager-backup',
      version: 2,
      scripts: [{ id: 's1', name, stage: 'post', enabled: true, body }],
    });
  const restore = (text) => start(`restoreFlow(${JSON.stringify(text)})`);

  fail = /^all disable/;
  await start('disableAll()');
  await press('Yes, disable all');
  await said('Could not pause');
  await done();
  ok(!/are paused/.test(await pg.innerText('#snack')), 'Disable all does not claim success');

  fail = /^get /;
  await start('exportBackup()');
  await done();
  ok(/Export stopped/.test(await pg.innerText('#snack')), 'a backup stops when a script cannot be read');
  ok(!fs.existsSync(T + '/bk') || !fs.readdirSync(T + '/bk').some((f) => f.endsWith('.json')), 'and no file is left');

  fail = /^review /;
  await start(`reviewScript('Save', { body: 'rm -rf /data', stage: 'post', reviewIgn: [], mode: 'full' })`);
  await pg.waitForSelector('.dialog h3:has-text("could not run")');
  await press('Cancel');
  ok((await done()) === false, 'a safety check that cannot run stops the save');

  fail = /^snapshot create/;
  await restore(backup('echo second'));
  await press('Restore');
  await said('safety copy');
  await done();
  ok(Buffer.from(pb('get', 's1').trim(), 'base64').toString().trim() === 'echo first', 'no safety copy, no restore');

  fail = null;
  calls = [];
  await restore(backup('rm -rf /data'));
  await press('Restore');
  await pg.waitForSelector('.dialog h3:has-text("Look at these first")');
  await press('Restore switched off');
  await done();
  const snap = calls.findIndex((c) => /^snapshot create restore/.test(c));
  ok(snap >= 0 && snap < calls.findIndex((c) => /^save s1/.test(c)), 'a safety copy is made before anything is replaced');
  ok(/^ENABLED=0/m.test(fs.readFileSync(T + '/data/scripts/s1.conf', 'utf8')), 'a dangerous script comes back switched off');

  await start(`confirmDialog('Sure?', '')`);
  await pg.waitForSelector('.dialog');
  await pg.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')));
  ok((await done()) === false && !(await pg.$('.dialog')), 'Back closes a dialog like Cancel');

  ok(errs.length === 0, 'no page errors ' + errs.join('|').slice(0, 200));
  await b.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL PASS');
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.log('CRASH', e.message.slice(0, 500));
  process.exit(1);
});
