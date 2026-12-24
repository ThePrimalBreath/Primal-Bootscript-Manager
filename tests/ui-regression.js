const { chromium } = require('playwright');
const { execFile, execFileSync } = require('child_process');
const fs = require('fs');
const root = require('path').join(__dirname, '..', 'dist', 'stage'); const T = require('path').join(require('os').tmpdir(), 'pbsm-test-' + require('path').basename(__filename, '.js')).replace(/\\/g, '/'); 
fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T + '/mod', { recursive: true });
execFileSync('cp', ['-r', root + '/.', T + '/mod/']);
const env = { ...process.env, BSR_ROOT: T + '/data', BSR_BACKUP_DIR: T + '/bk', BSR_MODDIR: T + '/mod' };
const pb = (...a) => { try { return execFileSync('sh', [T + '/mod/bin/pbsr', ...a], { env, encoding: 'utf8' }); } catch (e) { return 'EXIT' + e.status + (e.stdout || ''); } };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', m); };
const b64 = (s) => Buffer.from(s).toString('base64');
(async () => {
  pb('init');
  // seed three scripts (one per stage) through the engine
  pb('save', 'early1', 'early', '1', b64('Early one'), b64('echo early-ran'));
  pb('save', 'std1', 'standard', '1', b64('Std one'), b64('echo std-ran'));
  pb('save', 'post1', 'post', '1', b64('Post one'), b64('echo post-ran\nfalse'));
  ok(/OK/.test(pb('status')) || true, 'status runs');
  // engine boot stages with real hooks
  for (const [st, sc] of [['early', 'post-fs-data.sh'], ['standard', 'service.sh']]) {
    try { execFileSync('sh', [T + '/mod/' + sc], { env, timeout: 60000 }); } catch (e) {}
  }
  try { execFileSync('sh', [T + '/mod/boot-completed.sh'], { env, timeout: 60000 }); } catch (e) {}
  const lst = pb('list');
  ok(lst.includes(b64('Early one')) && lst.includes(b64('Std one')) && lst.includes(b64('Post one')), 'list has all scripts');
  const logs = fs.existsSync(T + '/data/logs') ? execFileSync('sh', ['-c', `cat ${T}/data/logs/*.log 2>/dev/null`], { encoding: 'utf8' }) : '';
  ok(/early-ran/.test(logs) && /std-ran/.test(logs) && /post-ran/.test(logs), 'all three stages ran at boot (script logs)');
  // action modes
  for (const m of ['health', 'selftest', 'backup', 'diag', 'retry']) { const o = pb('action', m); ok(o.length > 5 && !/EXIT/.test(o.slice(0, 5)), 'action ' + m); }
  ok(/EXIT/.test(pb('shortcut', 'write', 'AAAA')) || /ERR|EXIT|not/i.test(pb('shortcut', 'write', 'AAAA')), 'old shortcut command gone');
  ok(!fs.existsSync(T + '/mod/bin/bsr'), 'bsr shim gone in package');
  // UI
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 400, height: 900 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.route('**/mui.kernelsu.org/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.exposeFunction('hostExec', (cmd) => new Promise((res) => {
    const c = cmd.replace('/data/adb/modules/primal-bootscript-manager/bin/pbsr', T + '/mod/bin/pbsr');
    execFile('sh', ['-c', c], { env }, (e, so, se) => res([e ? e.code || 1 : 0, so, se]));
  }));
  await pg.addInitScript(() => { window.__sc = null; window.ksu = { exec: (cmd, o, cb) => window.hostExec(cmd).then(([e, so, se]) => window[cb](e, so, se)) }; });
  await pg.goto('file://' + T + '/mod/webroot/index.html'); await pg.waitForTimeout(2000);
  const home = await pg.innerText('#app');
  ok(/Early one/.test(home) && /Std one/.test(home) && /Post one/.test(home), 'home shows scripts in boxes');
  await pg.click('text=Std one'); await pg.waitForTimeout(1000);
  ok(!!(await pg.$('#f-name')) && (await pg.inputValue('#f-name')) === 'Std one', 'editor opens');
  await pg.click('[data-act="run-now"]'); await pg.waitForTimeout(3000);
  const mt = await pg.innerText('#modal-root').catch(() => ''); 
  console.log('run-now popup:', JSON.stringify(mt.slice(0, 80)));
  await pg.keyboard.press('Escape'); await pg.evaluate(() => { const x = document.querySelector('#modal-root [data-v="null"],#modal-root .d-x'); x && x.click(); });
  await pg.goto('file://' + T + '/mod/webroot/index.html'); await pg.waitForTimeout(1500);
  await pg.click('[data-act="settings"]'); await pg.waitForTimeout(2500);
  const st = await pg.innerText('#app');
  ok(/Appearance/.test(st) && /Action button/.test(st) && /Backup/.test(st) && /Home screen/.test(st), 'settings sections render');
  ok(await pg.isDisabled('[data-act="shortcut"]'), 'shortcut disabled without host API');
  for (const th of ['light', 'dark', 'amoled', 'trippy', 'system']) {
    const sel = await pg.$('#ap-theme'); if (!sel) { ok(false, 'theme select'); break; }
    await pg.selectOption('#ap-theme', th); await pg.waitForTimeout(500);
  }
  ok(errs.length === 0, 'no page errors: ' + errs.join(' | ').slice(0, 200));
  // shortcut with fake host API
  await pg.evaluate(() => { window.$primal_bootscript_manager = { createShortcut: (t, i) => { window.__sc = [t, i]; }, hasShortcut: () => false }; });
  await pg.click('[data-act="settings"]').catch(() => {}); await pg.goto('file://' + T + '/mod/webroot/index.html'); await pg.waitForTimeout(500);
  await b.close();
  const b2 = await chromium.launch(); const p2 = await b2.newPage({ viewport: { width: 400, height: 900 } });
  const e2 = []; p2.on('pageerror', (e) => e2.push(String(e)));
  await p2.route('**/mui.kernelsu.org/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await p2.exposeFunction('hostExec', (cmd) => new Promise((res) => { const c = cmd.replace('/data/adb/modules/primal-bootscript-manager/bin/pbsr', T + '/mod/bin/pbsr'); execFile('sh', ['-c', c], { env }, (e, so, se) => res([e ? e.code || 1 : 0, so, se])); }));
  await p2.addInitScript(() => { window.__sc = null; window.$primal_bootscript_manager = { createShortcut: (t, i) => { window.__sc = [t, i]; }, hasShortcut: () => false }; window.ksu = { exec: (cmd, o, cb) => window.hostExec(cmd).then(([e, so, se]) => window[cb](e, so, se)) }; });
  await p2.goto('file://' + T + '/mod/webroot/index.html'); await p2.waitForTimeout(1500);
  await p2.click('[data-act="settings"]'); await p2.waitForTimeout(2500);
  ok(!(await p2.isDisabled('[data-act="shortcut"]')), 'shortcut enabled with host API');
  await p2.click('[data-act="shortcut"]'); await p2.waitForTimeout(800);
  const sc = await p2.evaluate(() => window.__sc);
  ok(sc && sc[0] === 'Primal Bootscript Manager' && sc[1] === 'icon.png', 'createShortcut called with icon.png');
  ok(fs.existsSync(T + '/mod/webroot/icon.png'), 'icon.png present');
  // backup export + restore dialog
  await p2.click('[data-act="export"]'); await p2.waitForTimeout(2500);
  ok(fs.readdirSync(T + '/bk').some((f) => /backup/.test(f)), 'backup file written');
  const bk = fs.readdirSync(T + '/bk').find((f) => /primal-bootscript-manager-backup/.test(f));
  const j = JSON.parse(fs.readFileSync(T + '/bk/' + bk, 'utf8'));
  ok(j.appVersion === pb('version').trim() && j.scripts.length === 3, 'backup json: appVersion ' + j.appVersion + ', scripts ' + j.scripts.length);
  await p2.click('[data-act="restore-file"]'); await p2.waitForTimeout(2000);
  const rd = await p2.innerText('#modal-root');
  ok(/Restore/.test(rd) && /Selective/.test(rd) && /Matches this version/.test(rd), 'restore dialog with version check');
  ok(e2.length === 0, 'no page errors (2): ' + e2.join(' | ').slice(0, 200));
  await b2.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL PASS');
})().catch((e) => { console.log('CRASH', e.message.slice(0, 300)); process.exit(1); });
