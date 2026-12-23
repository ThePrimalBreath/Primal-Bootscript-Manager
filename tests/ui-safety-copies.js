// Safety copies list in Settings: shows automatic snapshots, restores one (saving the current setup first), deletes one.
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
const pb = (...a) => {
  try {
    return execFileSync('sh', [T + '/mod/bin/pbsr', ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    return 'EXIT' + e.status + (e.stdout || '');
  }
};
let bad = 0;
const ok = (c, m) => {
  if (!c) bad++;
  console.log(c ? 'PASS' : 'FAIL', m);
};
const b64 = (s) => Buffer.from(s).toString('base64');
const dlg = (pg, label) => pg.click(`.dialog button:has-text("${label}")`);

(async () => {
  pb('init');
  pb('save', 'keep1', 'post', '1', b64('Keep one'), b64('echo keep'));
  pb('save', 'keep2', 'post', '1', b64('Keep two'), b64('echo keep'));
  ok(/^OK\|/.test(pb('snapshot', 'create', 'update')), 'engine made a safety copy');
  pb('save', 'later1', 'post', '1', b64('Added later'), b64('echo later'));

  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 400, height: 900 } });
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.route('**/mui.kernelsu.org/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.exposeFunction(
    'hostExec',
    (cmd) =>
      new Promise((res) => {
        const c = cmd.replace('/data/adb/modules/primal-bootscript-manager/bin/pbsr', T + '/mod/bin/pbsr');
        execFile('sh', ['-c', c], { env }, (e, so, se) => res([e ? e.code || 1 : 0, so, se]));
      })
  );
  await pg.addInitScript(() => {
    window.ksu = { exec: (cmd, o, cb) => window.hostExec(cmd).then(([e, so, se]) => window[cb](e, so, se)) };
  });
  await pg.goto('file://' + T + '/mod/webroot/index.html');
  await pg.waitForSelector('text=Added later');

  await pg.click('[data-act="settings"]');
  await pg.waitForSelector('[data-snap]');
  const row = await pg.innerText('[data-snap]');
  ok(/Before an update/.test(row) && /2 scripts/.test(row), 'list shows the update copy with 2 scripts: ' + JSON.stringify(row));

  // restore: confirm, then the script added after the copy is gone and the old setup is saved first
  await pg.click('[data-act="snap-restore"]');
  await pg.waitForSelector('.dialog');
  ok(/current setup is saved/.test(await pg.innerText('.dialog')), 'restore asks first and explains the undo');
  await dlg(pg, 'Restore');
  await pg.waitForSelector('text=Before going back');
  const list = pb('list');
  ok(/keep1/.test(list) && /keep2/.test(list) && !/later1/.test(list), 'scripts went back to the copy');
  const rows = await pg.$$eval('[data-snap]', (els) => els.map((e) => e.innerText));
  ok(rows.length === 2 && /3 scripts/.test(rows[0]), 'the setup before the restore was saved (3 scripts)');

  // delete through the long-press menu (contextmenu = the same menu)
  await pg.click('[data-snap] >> nth=1', { button: 'right' });
  await pg.waitForSelector('.dialog');
  await dlg(pg, 'Delete');
  await pg.waitForSelector('.dialog h3:has-text("Delete this safety copy?")');
  await dlg(pg, 'Delete');
  await pg.waitForTimeout(800);
  ok((await pg.$$('[data-snap]')).length === 1, 'deleted one copy');
  ok(/^N\|/.test(pb('snapshot', 'list')) && pb('snapshot', 'list').trim().split('\n').length === 1, 'engine agrees: 1 copy left');

  await pg.$eval('[data-snap]', (e) => e.scrollIntoView({ block: 'center' }));
  await pg.screenshot({ path: os.tmpdir() + '/pbsm-safety-copies.png', fullPage: false });
  ok(errs.length === 0, 'no page errors ' + errs.join('|').slice(0, 200));
  await b.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL PASS');
})().catch((e) => {
  console.log('CRASH', e.message.slice(0, 400));
  process.exit(1);
});
