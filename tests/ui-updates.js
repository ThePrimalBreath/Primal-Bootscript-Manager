// Settings > Updates: every answer the check can give, with GitHub played by this test (no network needed).
const { chromium } = require('playwright');
const { execFile, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const root = path.join(__dirname, '..', 'dist', 'stage');
const T = path.join(os.tmpdir(), 'pbsm-test-' + path.basename(__filename, '.js')).replace(/\\/g, '/');
fs.rmSync(T, { recursive: true, force: true });
fs.mkdirSync(T + '/mod', { recursive: true });
fs.mkdirSync(T + '/bin');
execFileSync('cp', ['-r', root + '/.', T + '/mod/']);
const env = {
  ...process.env,
  BSR_ROOT: T + '/data',
  BSR_BACKUP_DIR: T + '/bk',
  BSR_MODDIR: T + '/mod',
  BSR_UPDATE_DIR: T + '/upd',
};
const pathKey = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
env[pathKey] = path.resolve(T + '/bin') + path.delimiter + env[pathKey];
const am = (text) => fs.writeFileSync(T + '/bin/am', `#!/bin/sh\necho "${text}"\n`, { mode: 0o755 });
let bad = 0;
const ok = (c, m) => {
  if (!c) bad++;
  console.log(c ? 'PASS' : 'FAIL', m);
};
const prop = fs.readFileSync(root + '/module.prop', 'utf8');
const mine = /^version=v(.*)$/m.exec(prop)[1];
const code = Number(/^versionCode=(\d+)$/m.exec(prop)[1]);

(async () => {
  execFileSync('sh', [T + '/mod/bin/pbsr', 'init'], { env, stdio: 'ignore' });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 400, height: 900 } });
  pg.setDefaultTimeout(60000);
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.route('**/mui.kernelsu.org/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  let feed = '';
  let notes = '';
  let hold = null; // a promise the answer waits for
  const asked = [];
  await pg.route('https://raw.githubusercontent.com/**', async (r) => {
    asked.push(r.request().url());
    if (hold) await hold;
    const body = /update\.json$/.test(r.request().url()) ? feed : notes;
    if (body === null) return r.abort();
    if (typeof body === 'number') return r.fulfill({ status: body, headers: { 'access-control-allow-origin': '*' } });
    return r.fulfill({ body, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' } });
  });
  let engineDown = false;
  await pg.exposeFunction('hostExec', (cmd) => {
    if (engineDown && /'update' 'info'/.test(cmd)) return [1, '', 'made to fail'];
    const c = cmd.replace('/data/adb/modules/primal-bootscript-manager/bin/pbsr', T + '/mod/bin/pbsr');
    return new Promise((res) => execFile('sh', ['-c', c], { env }, (e, so, se) => res([e ? e.code || 1 : 0, so, se])));
  });
  await pg.addInitScript(() => {
    window.ksu = { exec: (cmd, o, cb) => window.hostExec(cmd).then(([e, so, se]) => window[cb](e, so, se)) };
  });
  await pg.goto('file://' + (T[0] === '/' ? '' : '/') + T + '/mod/webroot/index.html');
  await pg.click('[data-act="settings"]');
  await pg.waitForFunction(() => S.about); // Settings has finished loading and drawing
  const card = () => pg.innerText('#update-card');
  const check = async () => {
    await pg.click('[data-act="update-check"]');
    await pg.waitForFunction(() => S.update && S.update.kind !== 'busy');
    return card();
  };
  const offer = (versionCode, version) => JSON.stringify({ version, versionCode, zipUrl: 'https://example.com/x.zip' });

  let t = await card();
  ok(t.includes(mine) && /Check for updates/.test(t), 'the button is there, with the installed version');
  ok(await pg.$eval('.wrap > section', (e) => e.id === 'update-card'), 'at the top of Settings');
  ok(asked.length === 0, 'GitHub is not contacted before the button is tapped');

  let release;
  hold = new Promise((r) => (release = r));
  feed = offer(code, 'v' + mine);
  await pg.click('[data-act="update-check"]');
  await pg.waitForSelector('[data-act="update-check"][disabled]');
  await pg.evaluate(() => void checkUpdate());
  release();
  await pg.waitForFunction(() => S.update.kind !== 'busy');
  hold = null;
  ok(asked.length === 1, 'a second tap while checking does nothing');
  t = await card();
  ok(/Up to date/.test(t), 'same version: up to date');
  ok(await pg.evaluate(() => document.activeElement.dataset.act === 'update-check'), 'the button keeps the focus');
  feed = offer(code - 1, 'v0.9');
  ok(/Up to date/.test(await check()), 'an older version on GitHub is not offered');

  feed = offer(code + 5, 'v99.1');
  notes = [
    '# Changelog\r',
    '## [Unreleased]\n\n- Secret plan',
    '## [100.0] - 2030-01-01\n\n- Too new',
    '## [99.1] - 2029-01-01\n\n### Added\n\n- A `thing` with <img src=x onerror=alert(1)> and a [link](https://example.com)',
    '## [99.0] - 2028-01-01\n\n### Fixed\n\n- Older fix that\n  goes on',
    `## [${mine}] - 2026-01-01\n\n- Already here`,
    '[99.1]: https://example.com',
  ].join('\n\n');
  await check();
  await pg.waitForFunction(() => S.update.news);
  t = await card();
  ok(/Update available/.test(t) && /99\.1/.test(t) && t.includes(mine), 'newer version: offered, with both versions');
  ok(/A thing with <img src=x onerror=alert\(1\)> and a link/.test(t), 'notes are shown as plain text');
  ok(!(await pg.$('#update-card img')), 'and never as page code');
  ok(/Older fix that goes on/.test(t), 'versions in between are listed too, wrapped lines in one piece');
  ok(!/Secret plan|Too new|Already here|example\.com/.test(t), 'but nothing unreleased, newer or already installed');
  await pg.screenshot({ path: os.tmpdir() + '/pbsm-updates.png' });
  notes = null;
  ok(/Update available/.test(await check()), 'the update is offered even when the notes cannot be loaded');

  notes = `## [99.1]\n\n${'['.repeat(80000)}\n${'- x\n'.repeat(500000)}`;
  const t0 = Date.now();
  await check();
  await pg.waitForFunction(() => S.update.news);
  const shown = await pg.$$eval('#update-card .up-li, #update-card .up-p', (e) => e.length);
  ok(shown > 0 && shown <= 60, `a huge changelog is cut short (${Date.now() - t0} ms)`);
  notes = null;

  am('Starting: Intent');
  await pg.click('[data-act="update-open"]');
  await pg.waitForTimeout(1500);
  ok(!(await pg.$('.dialog')), 'the download page opens');
  am('Error: Activity not started');
  await pg.click('[data-act="update-open"]');
  await pg.waitForSelector('.dialog');
  ok(/releases\/latest/.test(await pg.innerText('.dialog')), 'without a browser the address is shown');
  await pg.click('.dialog button:text-is("Close")');

  // leaving and coming back keeps the answer
  await pg.click('[data-act="back"]');
  await pg.click('[data-act="settings"]');
  ok(/Update available/.test(await card()), 'the answer is still there after leaving Settings');

  // like the root managers: the new module.prop goes to modules_update and also over the live one
  const install = (version, versionCode) => {
    fs.mkdirSync(T + '/upd', { recursive: true });
    for (const d of ['/upd', '/mod'])
      fs.writeFileSync(T + d + '/module.prop', `version=v${version}\nversionCode=${versionCode}\n`);
  };
  install('99.1', code + 5);
  t = await check();
  ok(/Reboot needed/.test(t) && t.includes(`using ${mine}`), 'an update that is already installed asks for a reboot');
  feed = offer(code + 6, 'v99.2');
  t = await check();
  ok(/Update available/.test(t) && /99\.1 is already waiting/.test(t), 'an even newer one says to reboot first');
  ok(t.includes(`You have ${mine}`), 'and names the version that is really running');
  feed = offer(code, 'v' + mine);
  install('0.9', code - 1);
  t = await check();
  ok(/Update available/.test(t) && /0\.9 is already waiting/.test(t), 'going back to an older version is noticed');
  install(mine, code);
  ok(/Up to date/.test(await check()), 'installing the same version again needs no message');
  fs.rmSync(T + '/upd', { recursive: true });
  fs.writeFileSync(T + '/mod/module.prop', prop);

  for (const [body, re, what] of [
    [null, /internet connection/, 'no connection'],
    [404, /usable answer/, 'a missing file'],
    ['<html>Sign in to Wi-Fi</html>', /usable answer/, 'a web page instead of the file'],
    ['null', /usable answer/, 'an empty answer'],
    ['{}', /usable answer/, 'an answer without a version'],
    [offer(code + 1, '<b>1</b>'), /usable answer/, 'a version that is not one'],
    ['{"versionCode":999,"version":{"toString":1}}', /usable answer/, 'an object as the version'],
    [offer('abc', 'v2'), /usable answer/, 'a version code that is not a number'],
  ]) {
    feed = body;
    t = await check();
    ok(/Could not check/.test(t) && re.test(t) && !/Up to date/.test(t), `${what} is reported`);
  }
  feed = offer(code, 'v' + mine);
  engineDown = true;
  ok(/installed version could not be read/.test(await check()), 'an engine that does not answer is reported');
  engineDown = false;
  ok(/Up to date/.test(await check()), 'and the next try works');

  hold = new Promise((r) => (release = r));
  await pg.click('[data-act="update-check"]');
  await pg.evaluate(() => void okDialog('Something else', ''));
  release();
  await pg.waitForFunction(() => S.update.kind !== 'busy');
  hold = null;
  ok(await pg.evaluate(() => !$('#update-card').contains(document.activeElement)), 'focus stays out from behind a dialog');

  ok(errs.length === 0, 'no page errors ' + errs.join('|').slice(0, 200));
  await b.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL PASS');
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.log('CRASH', e.message.slice(0, 500));
  process.exit(1);
});
