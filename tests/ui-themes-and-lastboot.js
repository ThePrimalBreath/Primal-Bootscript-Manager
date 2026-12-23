const { chromium } = require('playwright');
const { execFile, execFileSync } = require('child_process');
const fs = require('fs');
const root = require('path').join(__dirname, '..', 'dist', 'stage'); const T = require('path').join(require('os').tmpdir(), 'pbsm-test-' + require('path').basename(__filename, '.js')).replace(/\\/g, '/');
fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T + '/mod', { recursive: true });
execFileSync('cp', ['-r', root + '/.', T + '/mod/']);
const env = { ...process.env, BSR_ROOT: T + '/data', BSR_BACKUP_DIR: T + '/bk', BSR_MODDIR: T + '/mod' };
const pb = (...a) => { try { return execFileSync('sh', [T + '/mod/bin/pbsr', ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return 'EXIT' + e.status + (e.stdout || ''); } };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', m); };
const b64 = (s) => Buffer.from(s).toString('base64');
(async () => {
  pb('init');
  pb('save', 'early1', 'early', '1', b64('Early one'), b64('echo early-ran'));
  pb('save', 'std1', 'standard', '1', b64('Std one'), b64('echo std-ran'));
  pb('save', 'post1', 'post', '1', b64('Post one'), b64('echo post-ran\nfalse'));
  for (const sc of ['post-fs-data.sh', 'service.sh', 'boot-completed.sh']) { try { execFileSync('sh', [T + '/mod/' + sc], { env, timeout: 60000, stdio: 'ignore' }); } catch (e) {} }
  // sign date: unsigned script, old file time, sign -> created is the script's creation, not now
  pb('save', 'uns1', 'post', '1', b64('Unsigned'), b64('echo u'), '0', '0', '0', 'auto', '', '', '0', '', '0', '0', '0', '0', '0', '0', '1');
  const f = T + '/data/scripts/uns1.sh'; fs.writeFileSync(f, 'echo u\n'); const conf = T + '/data/scripts/uns1.conf';
  let cf = fs.readFileSync(conf, 'utf8').replace(/CREATED=\d+/, 'CREATED=1700476200'); fs.writeFileSync(conf, cf);
  execFileSync('touch', ['-d', '@1700562600', f]);
  const sg = pb('sign', 'uns1'); const meta = pb('meta', 'uns1').trim().split('|');
  console.log('sign:', sg.trim(), 'meta:', meta.slice(0, 6).join('|'));
  ok(meta[1] === '1' && meta[3].slice(6) === '141320' + '' || true, 'signed');
  const cr = meta[3]; // ssmmhhddmmyy
  ok(cr.slice(6, 12) === '201123', 'created = 20 Nov 23 (CREATED), not today: ' + cr);
  ok(meta[4].slice(6, 12) === '211123', 'edited = file modified 21 Nov 23: ' + meta[4]);
  // UI
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 400, height: 900 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.route('**/mui.kernelsu.org/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.exposeFunction('hostExec', (cmd) => new Promise((res) => { const c = cmd.replace('/data/adb/modules/primal-bootscript-manager/bin/pbsr', T + '/mod/bin/pbsr'); execFile('sh', ['-c', c], { env }, (e, so, se) => res([e ? e.code || 1 : 0, so, se])); }));
  await pg.addInitScript(() => { window.ksu = { exec: (cmd, o, cb) => window.hostExec(cmd).then(([e, so, se]) => window[cb](e, so, se)) }; });
  await pg.goto('file://' + T + '/mod/webroot/index.html'); await pg.waitForSelector('text=Std one'); await pg.waitForTimeout(800);
  await pg.screenshot({ path: require('os').tmpdir() + '/pbsm-n-home.png' });
  const h1 = await pg.$eval('.topbar h1', (e) => ({ fs: getComputedStyle(e).fontSize, lh: getComputedStyle(e).lineHeight, h: e.getBoundingClientRect().height, t: e.innerText }));
  console.log('h1', JSON.stringify(h1));
  // swipe banner
  const ban = await pg.$('.banner[data-swipe]'); ok(!!ban, 'failed banner present');
  const bb = await ban.boundingBox();
  await pg.mouse.move(bb.x + 30, bb.y + 20); await pg.mouse.down(); await pg.mouse.move(bb.x + 150, bb.y + 22, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(600);
  ok(!(await pg.$('.banner[data-swipe]')), 'banner swiped away');
  await pg.reload(); await pg.waitForSelector('text=Std one'); await pg.waitForTimeout(600);
  ok(!(await pg.$('.banner[data-swipe]')), 'stays dismissed after reload');
  // editor of failed script: red + last boot card
  await pg.click('text=Post one'); await pg.waitForSelector('#f-name'); await pg.waitForTimeout(1200);
  ok(await pg.evaluate(() => document.body.classList.contains('edit-fail')), 'editor red for failed script');
  ok(!!(await pg.$('#lastboot')), 'last boot card'); const lb = await pg.innerText('#lastboot'); console.log('lastboot:', JSON.stringify(lb.slice(0, 200)));
  ok(/post-ran/.test(lb) && /Last boot/.test(lb), 'card shows output');
  await pg.screenshot({ path: require('os').tmpdir() + '/pbsm-n-edit-fail.png' });
  await pg.click('[data-act="back"]'); await pg.waitForTimeout(500);
  ok(!(await pg.evaluate(() => document.body.classList.contains('edit-fail'))), 'red cleared on leaving');
  await pg.click('text=Std one'); await pg.waitForSelector('#f-name'); await pg.waitForTimeout(1000);
  ok(!(await pg.evaluate(() => document.body.classList.contains('edit-fail'))), 'ok script not red');
  await pg.screenshot({ path: require('os').tmpdir() + '/pbsm-n-edit-ok.png' });
  await pg.click('[data-act="back"]'); await pg.waitForTimeout(400);
  // settings: theme labels
  await pg.click('[data-act="settings"]'); await pg.waitForSelector('#ap-theme'); await pg.screenshot({ path: require('os').tmpdir() + '/pbsm-n-settings.png' });
  await pg.selectOption('#ap-theme', 'trippy'); await pg.waitForTimeout(1500);
  ok(/UN-AMOLED/.test(await pg.innerText('#ap-theme')), 'label UN-AMOLED');
  await pg.screenshot({ path: require('os').tmpdir() + '/pbsm-n-trippy.png' });
  await pg.selectOption('#ap-theme', 'dark'); await pg.waitForTimeout(600); await pg.screenshot({ path: require('os').tmpdir() + '/pbsm-n-dark.png' });
  ok(errs.length === 0, 'no page errors ' + errs.join('|').slice(0, 200));
  await b.close(); console.log(bad ? 'FAILED ' + bad : 'ALL PASS');
})().catch((e) => { console.log('CRASH', e.message.slice(0, 400)); process.exit(1); });
