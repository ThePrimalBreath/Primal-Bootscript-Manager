/* settings.js
   Settings page, backups, import/export. */
'use strict';
async function loadSettings() {
  const rev = themeRev;
  const r = await bsr(['page', 'settings'], 30000);
  const lns = lines(r.out);
  for (const l of lns) {
    const f = l.split('|');
    if (f[0] === 'K') S.settings[f[1]] = f.slice(2).join('|');
    if (f[0] === 'D') S.defaults[f[1]] = f[2];
  }
  loadThemeFromSettings(lns, rev);
  S.defaults.ACTION_MODE = 'health';
  S.hideEarly = S.settings.HIDE_EARLY_WARNING === '1';
  S.showHidden = S.settings.SHOW_HIDDEN === '1';
  S.showEarly = S.settings.SHOW_EARLY === '1';
  S.guard = parseGuard((lns.find((l) => l.startsWith('G|')) || '').split('|'));
  S.backups = { dir: '', files: [] };
  S.trash = [];
  S.snaps = [];
  for (const l of lns) {
    const f = l.split('|');
    if (f[0] === 'B') S.backups.files.push({ name: f[1], size: Number(f[2]) || 0, mtime: f[3] });
    if (f[0] === 'DIR') S.backups.dir = f[1];
    if (f[0] === 'N') S.snaps.push({ n: f[1], reason: f[2], time: f[3], count: Number(f[4]) || 0, ver: f[5] || '' });
    if (f[0] === 'T') S.trash.push({ id: f[1], name: dec(f[2] || ''), stage: f[3], left: f[5], kind: f[6] });
    if (f[0] === 'P' && !S.patterns) (S._pat = S._pat || {})[f[1]] = dec(f[2] || '');
  }
  if (!S.patterns && S._pat) {
    S.patterns = { err: S._pat.err || '', ign: S._pat.ign || '' };
    compilePatterns();
  }
  S.backups.files.sort((a, c) => Number(c.mtime) - Number(a.mtime));
}
async function loadAbout() {
  if (S.about) return;
  const ab = await bsr(['about'], 30000);
  const o = {};
  for (const l of lines(ab.out)) {
    const f = l.split('|');
    if (f[0] === 'I') o[f[1]] = dec(f[2] || '');
  }
  S.about = o;
  const card = $('#about-card');
  if (card && cur().view === 'settings') card.innerHTML = aboutInner();
}

function aboutInner() {
  return `<h2 class="mf">Primal Bootscript Manager</h2><div class="about-ver mf">${esc(S.info.version || '1.0')}</div>
    ${ABOUT_ROWS.map(([k, t]) => `<div class="kv"><span>${t}</span><span>${esc((S.about && S.about[k]) || '…')}</span></div>`).join('')}`;
}

function settingsHTML() {
  const st = S.settings;
  const on = (k) => st[k] === '1';
  const gmask = Number(st.WAIT_MASK != null ? st.WAIT_MASK : S.defaults.WAIT_MASK) || 0;
  const sw = (id, checked) =>
    `<label class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><i></i></label>`;
  const numField = (key, label, help) => {
    const r = RANGE[key] || [0, 86400];
    return `<div class="num-field"><label for="n-${key}"><div class="s-title">${label}</div><div class="s-sub">${help}${S.defaults[key] != null ? ` (default ${esc(S.defaults[key])})` : ''}</div></label>
    <input type="number" inputmode="numeric" min="${r[0]}" max="${r[1]}" id="n-${key}" data-key="${key}" value="${esc(st[key] != null ? st[key] : S.defaults[key] || '')}"></div>`;
  };
  const selField = (
    key,
    label,
    help,
    opts
  ) => `<div class="num-field sel-field"><label for="s-${key}"><div class="s-title">${label}</div><div class="s-sub">${help}</div></label>
    <select id="s-${key}" data-key="${key}">${opts.map(([v, t]) => `<option value="${v}" ${String(st[key] != null ? st[key] : S.defaults[key]) === String(v) ? 'selected' : ''}>${esc(t)}${String(S.defaults[key]) === String(v) ? ' (default)' : ''}</option>`).join('')}</select></div>`;
  const guardState = S.guard
    ? `<div class="hint red" style="margin:8px 0">The guard tripped after ${esc(S.guard.attempts)} failed boot${S.guard.attempts === '1' ? '' : 's'}.${S.guard.suspect ? ` Last script running: ${esc(S.guard.suspect)}.` : ''} Affected: ${esc(S.guard.names || 'nothing')}.<div class="btn-row" style="margin-top:8px">
      ${S.guard.action === '0' ? '<button class="btn tonal" data-act="guard-dismiss">Resume scripts</button>' : '<button class="btn tonal" data-act="guard-reenable">Switch them back on</button><button class="btn text" data-act="guard-dismiss">Dismiss</button>'}</div></div>`
    : '';
  return `${topbarBack('Settings')}
  <div class="wrap">
    <section class="card" id="update-card" aria-live="polite">${updateInner()}</section>
    ${appearanceHTML()}
    <section class="card"><h2>All scripts</h2>
      <p class="muted" style="margin:0 0 12px">Pause or resume every script at once. Each script keeps its own on/off setting.</p>
      <div class="all-row"><button class="btn all-off" data-act="disable-all">Disable all scripts</button><button class="btn all-on" data-act="enable-all">Enable all scripts</button></div>
    </section>
    <section class="card"><h2>Boot summary notification</h2>
      ${selField('NOTIFY', 'Notify me', 'Posted after the post-boot stage finishes', [
        [2, 'Summary after every boot'],
        [1, 'Only when something failed'],
        [0, 'Never'],
      ])}
      <p class="muted" style="margin:0 4px 12px;font-size:12px;line-height:16px">Android doesn't let a root shell attach a tap action to a notification, so tapping it won't open this app. If your phone blocks the notification, the test below tells you which method failed.</p>
      <div class="btn-row"><button class="btn tonal" data-act="test-notify">Send test notification</button></div>
    </section>

    <section class="card"><h2>Bootloop guard</h2>
      <div class="switch-row"><div><div class="s-title">Protect against bootloops</div><div class="s-sub">Counts boots that never finish and steps in when it happens</div></div>${sw('set-GUARD', on('GUARD'))}</div>
      ${selField(
        'GUARD_THRESHOLD',
        'Trip after',
        'Failed boots in a row',
        [1, 2, 3, 4, 5].map((n) => [n, n === 1 ? '1 boot' : `${n} boots`])
      )}
      ${selField('GUARD_SCOPE', 'Applies to', 'Which stages the guard covers', [
        [0, 'Super early only'],
        [1, 'Super early and Standard'],
        [2, 'All stages'],
      ])}
      ${selField('GUARD_ACTION', 'When it trips', 'What happens to the scripts', [
        [0, 'Safe mode: skip them until I resume'],
        [1, 'Switch off the script that was running'],
        [2, 'Switch off every script in scope'],
      ])}
      ${guardState}
      <div class="kv"><span>Failed boots in a row</span><span>${esc(S.info.attempts)}</span></div>
      <div class="btn-row" style="margin-top:8px">
        <button class="btn outlined" data-act="guard-reset">Reset counter</button>
        <button class="btn outlined" data-act="warning-reset">Show the early-stage warning again</button>
      </div>
      <p class="muted" style="margin:8px 4px 0;font-size:12px;line-height:16px">Emergency stop without the app: create an empty file <code>/data/adb/primal-bootscript-manager/skip_all</code> from recovery or adb and no scripts run.</p>
    </section>

    <section class="card"><h2>Time limits</h2>
      ${numField('EARLY_BUDGET', 'Super early: total budget (s)', 'All super-early scripts together. Max 8, because KernelSU and APatch stop this stage at 10 s')}
      ${numField('EARLY_TIMEOUT', 'Super early: per script (s)', 'Used when a script has no limit of its own. Max 9')}
      ${numField('STANDARD_TIMEOUT', 'Standard: per script (s)', 'Used when a script has no limit of its own')}
      ${numField('POST_TIMEOUT', 'Post-boot: per script (s)', 'Used when a script has no limit of its own')}
      ${numField('RETRY_DELAY', 'Wait between retries (s)', 'Pause before a failed script is tried again')}
      ${numField('BOOT_TIMEOUT', 'Wait for Android to finish booting (s)', 'Fallback limit before post-boot scripts start anyway')}
    </section>

    <section class="card"><h2>Post-boot stage</h2>
      ${numField('POST_DELAY', 'Extra delay after boot (s)', 'Settling time after Android reports boot completed')}
      <div class="label" style="margin-top:8px">Also wait for (every post-boot script)</div>
      ${WAIT_BITS.map(([b, t]) => `<label class="check-row"><input type="checkbox" data-gbit="${b}" ${gmask & b ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}
      <label class="field" style="margin-top:8px"><span>My own command succeeds (optional)</span><textarea id="g-wc" class="wrapit" rows="2" style="min-height:56px" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="e.g. ping -c1 192.168.1.1">${esc(dec(st.WAIT_CUSTOM_B64 || ''))}</textarea></label>
      <p class="muted" style="margin:0 4px 8px;font-size:12px;line-height:16px">Scripts can add their own waits on top. Nothing ticked (default) = no extra wait.</p>
      ${numField('RADIO_TIMEOUT', 'Stop waiting after (s)', 'Only used when you choose to wait above')}
    </section>

    <section class="card"><h2>Error patterns</h2>
      <p class="muted" style="margin:0 0 8px">A script log line matching any pattern here is marked as an error. One regular expression per line, case-insensitive. Lines starting with # are comments.</p>
      <label class="field"><span>Count as errors</span><textarea id="pat-err" class="wrapit" style="min-height:150px" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea></label>
      <label class="field"><span>Ignore lines matching</span><textarea id="pat-ign" class="wrapit" style="min-height:90px" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea></label>
      <div class="btn-row"><button class="btn filled" data-act="pat-save">Save patterns</button><button class="btn outlined" data-act="pat-reset">Reset to defaults</button></div>
    </section>

    <section class="card"><h2>Scripts</h2>
      <div class="switch-row"><div><div class="s-title">Show hidden scripts</div><div class="s-sub">Hidden scripts still run as normal. This only lists them here</div></div>${sw('ui-SHOW_HIDDEN', S.showHidden)}</div>
      <div class="switch-row"><div><div class="s-title">Show the super early stage</div><div class="s-sub">Off by default. It runs before Android starts, where a bad script can cause a bootloop. Scripts already in it stay visible.</div></div>${sw('ui-SHOW_EARLY', S.settings.SHOW_EARLY === '1')}</div>
    </section>

    <section class="card"><h2>Trash</h2>
      ${numField('TRASH_DAYS', 'Keep deleted scripts for (days)', 'Then they are removed for good')}
      ${S.trash ? trashHTML() : ''}
    </section>

    <section class="card"><h2>Logs</h2>
      ${selField(
        'LOG_MAX_KB',
        'Max size per log',
        'Older lines are trimmed',
        [128, 256, 512, 1024, 2048, 5120].map((n) => [n, n >= 1024 ? `${n / 1024} MB` : `${n} KB`])
      )}
      ${numField('LOG_KEEP_BOOTS', 'Keep logs of past boots', 'How many boots (0 = keep none)')}
      ${numField('LOG_KEEP_DAYS', 'Delete boot logs older than (days)', '0 = no age limit')}
      ${numField('LOG_SAVED_MAX', 'Keep saved and pasted logs', 'How many (0 = no limit)')}
      ${numField('LOG_SAVED_DAYS', 'Delete saved logs older than (days)', '0 = never')}
      <div class="btn-row"><button class="btn outlined" data-act="clear-saved">Clear saved logs</button><button class="btn danger" data-act="clear-all">Clear all logs</button></div>
    </section>

    <section class="card"><h2>Backup &amp; restore</h2>
      <p class="muted" style="margin:0 0 12px">Saves every script with its stage, order and options, plus your settings, error patterns and theme, into one JSON file.</p>
      <div class="btn-row"><button class="btn filled" data-act="export">Export backup</button><button class="btn tonal" data-act="restore-pick">Restore from backup</button></div>
      <p class="muted" style="margin:8px 4px 0;font-size:12px;line-height:16px">If the file picker does not open, your WebUI host cannot open files. Use the list below or the paste box instead.</p>
      <div class="sub-h">Backups on this phone</div>
      ${
        S.backups === null
          ? '<span class="spinner"></span>'
          : S.backups.files.length
            ? S.backups.files
                .map(
                  (f) =>
                    `<div class="list-item" data-bk="${esc(f.name)}" style="background:var(--m-surface)"><div class="li-main"><div class="li-title">${esc(f.name)}</div><div class="li-sub">${fmtSize(f.size)} · ${esc(fmtDateTime(f.mtime))}</div></div><button class="btn tonal" data-act="restore-file" data-name="${esc(f.name)}">Restore</button></div>`
                )
                .join('')
            : `<div class="muted">None yet in ${esc((S.backups && S.backups.dir) || '/sdcard/Backups/PrimalBootscriptManager')}</div>`
      }
      <div class="sub-h">Safety copies</div>
      <p class="muted" style="margin:0 4px 8px;font-size:12px;line-height:16px">Saved automatically before each update, restore and import. The newest ${esc(S.settings.SNAPSHOT_KEEP || S.defaults.SNAPSHOT_KEEP || '5')} are kept.</p>
      ${snapsHTML()}
      <p class="muted" style="margin:6px 4px 0;font-size:12px">Touch and hold a backup or safety copy for more choices.</p>
      <div class="switch-row"><div><div class="s-title">Wipe data on uninstall</div><div class="s-sub">Off (default): your scripts and settings stay on the phone, paused. On: removing the module deletes them. Backups are never touched.</div></div>${sw('set-WIPE_ON_UNINSTALL', on('WIPE_ON_UNINSTALL'))}</div>
      <div class="sub-h">One script</div>
      <div class="btn-row"><button class="btn tonal" data-act="import-script-pick">Import a script file</button></div>
      <div class="sub-h">Paste text instead</div>
      <textarea id="restore-text" class="wrapit" style="min-height:90px" spellcheck="false" placeholder="Paste backup or script JSON here"></textarea>
      <div class="btn-row" style="margin-top:8px"><button class="btn outlined" data-act="restore-text">Restore backup from text</button><button class="btn outlined" data-act="import-script-text">Import script from text</button></div>
    </section>

    <section class="card" id="action-card">${actionInner()}</section>

    <section class="card"><h2>Home screen</h2>${shortcutInner()}</section>

    <section class="card about" id="about-card">${aboutInner()}</section>
  </div>`;
}

/* ---- Action button (items 15, 16) ---- */
const ACTION_MODES = [
  ['health', 'Health report', 'Boot time, every script with its result and how long it took, guard state, log size.'],
  ['pause', 'Pause / resume all scripts', 'Flips the master switch each time. Says which state it is in now.'],
  ['runall', 'Run all scripts now', 'Runs every enabled script in boot order and shows each result.'],
  ['retry', 'Retry failed scripts', 'Runs again only the enabled scripts that failed.'],
  ['selftest', 'Self-test', 'Checks folders, boot hooks and the tools PBSM needs, with a hint for each problem.'],
  ['diag', 'Diagnostics file', 'Saves versions, device info, settings and recent logs to a text file for bug reports.'],
  ['backup', 'Quick backup', 'Saves a backup of your scripts, settings and error patterns in one tap.'],
  ['custom', 'Custom command', 'Runs the command you type below and shows what it prints.'],
];
const listB64 = (k) =>
  String(S.settings[k] || '')
    .split(',')
    .filter(Boolean);
function actionInner() {
  const mode = S.settings.ACTION_MODE || 'health';
  const cur = ACTION_MODES.find((m) => m[0] === mode) || ACTION_MODES[0];
  const cmd = dec(S.settings.ACTION_CMD_B64 || '');
  const chip = (b, star) => {
    const t = dec(b).split('\n')[0];
    return `<button type="button" class="chip-btn" data-act="act-pick" data-b64="${esc(b)}">${star ? '★ ' : ''}${esc(t.length > 34 ? `${t.slice(0, 34)}…` : t)}</button>`;
  };
  const favs = listB64('ACTION_FAV_B64'),
    rec = listB64('ACTION_RECENT_B64').filter((x) => !favs.includes(x));
  return `<h2>Action button</h2>
    <p class="muted" style="margin:0 0 8px">The Action button on this module in your root manager runs this. One tap, no questions.</p>
    <div class="num-field sel-field"><label for="s-ACTION_MODE"><div class="s-title">Action button does</div><div class="s-sub">${esc(cur[2])}</div></label>
      <select id="s-ACTION_MODE" data-key="ACTION_MODE">${ACTION_MODES.map(([v, t]) => `<option value="${v}" ${v === mode ? 'selected' : ''}>${esc(t)}${v === 'health' ? ' (default)' : ''}</option>`).join('')}</select></div>
    ${
      mode === 'custom'
        ? `<label class="field"><span>Command</span><textarea id="act-cmd" class="wrapit" rows="3" style="min-height:80px" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="e.g. settings get global airplane_mode_on">${esc(cmd)}</textarea></label>
      <div class="btn-row"><button class="btn filled" data-act="act-save">Save command</button><button class="btn outlined" data-act="act-fav">★ Favourite</button></div>
      <p class="muted" style="margin:8px 4px;font-size:12px;line-height:16px">It gets the same quick check as a script when you save it. It runs unattended and is stopped after 2 minutes.</p>
      ${favs.length ? `<div class="sub-h">Favourites</div><div class="chip-wrap">${favs.map((b) => chip(b, true)).join('')}</div>` : ''}
      ${rec.length ? `<div class="sub-h">Recent</div><div class="chip-wrap">${rec.map((b) => chip(b, false)).join('')}</div>` : ''}`
        : ''
    }
    <div class="btn-row" style="margin-top:12px"><button class="btn tonal" data-act="act-run">Run it now</button></div>`;
}
function paintAction() {
  const c = $('#action-card');
  if (c) c.innerHTML = actionInner();
}
async function saveActionCmd() {
  const ta = $('#act-cmd');
  if (!ta) return;
  const text = ta.value.replace(/\r/g, '').replace(/\s+$/, '');
  if (!text.trim()) {
    toast('Type a command first');
    return;
  }
  const ctx = {
    body: text,
    stage: 'post',
    mode: 'full',
    cmds: [],
    reviewIgn: [],
    ignDirty: false,
    onFix: (f) => {
      const ls = text.split('\n');
      if (f.line >= 1 && f.line <= ls.length && f.fix) {
        ls[f.line - 1] = f.fix;
        ta.value = ls.join('\n');
        ctx.body = ta.value;
      }
    },
    onEdit: (n) => {
      const ls = ta.value.split('\n');
      let a = 0;
      for (let i = 0; i < n - 1 && i < ls.length; i++) a += ls[i].length + 1;
      ta.focus();
      ta.setSelectionRange(a, a + (ls[n - 1] || '').length);
    },
  };
  if (!(await reviewScript('Save', ctx))) return;
  const b = enc(ctx.body);
  const rec = [b, ...listB64('ACTION_RECENT_B64').filter((x) => x !== b)].slice(0, 8).join(',');
  const r = await bsr(['settings', 'str', 'set', 'ACTION_CMD_B64', b]);
  await bsr(['settings', 'str', 'set', 'ACTION_RECENT_B64', rec]);
  if (r.out.startsWith('OK')) {
    S.settings.ACTION_CMD_B64 = b;
    S.settings.ACTION_RECENT_B64 = rec;
    paintAction();
    toast('Saved');
  } else toast('Could not save it');
}

/* ---- home-screen shortcut (item 17) ---- */
function shortcutApi() {
  const m = window.$primal_bootscript_manager;
  return m && typeof m.createShortcut === 'function' ? m : null;
}
function shortcutInner() {
  const m = shortcutApi();
  let has = false;
  try {
    has = !!(m && typeof m.hasShortcut === 'function' && m.hasShortcut());
  } catch {
    has = false;
  }
  return `<p class="muted" style="margin:0 0 8px">Puts an icon on your home screen that opens this manager.</p>
    <div class="btn-row"><button class="btn tonal" data-act="shortcut" ${m ? '' : 'disabled'}>Add to home screen</button></div>
    ${
      m
        ? `<p class="muted" style="margin:8px 4px 0;font-size:12px;line-height:16px">${has ? 'There is already a shortcut. Adding again makes another one.' : 'The icon is a green power symbol in a console window.'}</p>`
        : '<p class="muted" style="margin:8px 4px 0;font-size:12px;line-height:16px">Open this WebUI from WebUI X or MMRL to add a shortcut. Your current WebUI host does not offer it.</p>'
    }`;
}
/* ---- safety copies (automatic snapshots) ---- */
const SNAP_WHY = {
  update: 'Before an update',
  restore: 'Before a restore',
  import: 'Before an import',
  'before-rollback': 'Before going back',
};
function snapTitle(x) {
  return SNAP_WHY[x.reason] || x.reason;
}
function snapSub(x) {
  const t = fmtDateTime(x.time) || 'time unknown';
  return `${t} · ${x.count} script${x.count === 1 ? '' : 's'}${x.ver ? ` · v${x.ver}` : ''}`;
}
function snapsHTML() {
  if (!S.snaps) return '';
  if (!S.snaps.length) return '<div class="muted">None yet</div>';
  return S.snaps
    .map(
      (x) =>
        `<div class="list-item" data-snap="${esc(x.n)}" style="background:var(--m-surface)"><div class="li-main"><div class="li-title">${esc(snapTitle(x))}</div><div class="li-sub">${esc(snapSub(x))}</div></div><button class="btn tonal" data-act="snap-restore" data-n="${esc(x.n)}">Restore</button></div>`
    )
    .join('');
}
async function snapRestore(n) {
  const x = (S.snaps || []).find((y) => y.n === String(n));
  if (!x) return;
  const ok = await confirmDialog(
    'Go back to this safety copy?',
    `${snapTitle(x)}, ${snapSub(x)}.\n\nYour scripts, settings, error patterns and theme go back to how they were then. Your current setup is saved as a new safety copy first, so you can undo this.`,
    'Restore'
  );
  if (!ok) return;
  const r = await bsr(['snapshot', 'restore', String(n)]);
  if (!r.ok || !r.out.startsWith('OK')) {
    toast(`Could not restore that safety copy: ${(r.out.split('|')[1] || r.err || '').trim().slice(0, 100)}`, 7000);
    return;
  }
  S.patterns = null;
  S.homeDirty = true;
  toast('Safety copy restored');
  await loadHome();
  await loadSettings();
  if (cur().view === 'settings') renderSettings();
}
async function snapDelete(n) {
  if (!(await confirmDialog('Delete this safety copy?', 'It cannot be brought back.', 'Delete', true))) return;
  const ok = await did('delete it', ['snapshot', 'delete', String(n)]);
  await loadSettings();
  if (cur().view === 'settings') renderSettings();
  if (ok) toast('Deleted');
}
async function snapMenu(n) {
  const x = (S.snaps || []).find((y) => y.n === String(n));
  if (!x) return;
  const v = await dialog({
    title: snapTitle(x),
    body: snapSub(x),
    actions: [
      { label: 'Restore', value: 'restore', kind: 'tonal wide', pos: 'above' },
      { label: 'Delete', value: 'del', kind: 'danger wide', pos: 'above' },
      { label: 'Cancel', value: null },
    ],
  });
  if (v === 'restore') await snapRestore(n);
  if (v === 'del') await snapDelete(n);
}
function renderSettings() {
  const draw = () => {
    app.innerHTML = settingsHTML();
    if (S.patterns) {
      $('#pat-err').value = S.patterns.err;
      $('#pat-ign').value = S.patterns.ign;
    }
  };
  draw();
  loadSettings().then(() => {
    if (cur().view === 'settings' && !document.activeElement.matches('input,textarea,select')) draw();
    loadAbout();
  });
}

async function setSetting(key, value) {
  const r = await bsr(['settings', 'set', key, String(value)]);
  if (r.ok && r.out.startsWith('OK')) {
    S.settings[key] = String(value);
    toast('Saved');
  } else toast(`Could not save: ${r.out.trim().slice(0, 80)}`);
}

/* ---- backup / restore ---- */
// One script's text, or null when it could not be read. An empty answer must never end up in a backup.
async function readScript(id) {
  const [g, m] = await Promise.all([bsr(['get', id]), bsr(['meta', id])]);
  return g.ok && g.out.trim() && m.ok && m.out.startsWith('M|') ? { meta: m.out, body: dec(g.out.trim()) } : null;
}

async function exportBackup() {
  toast('Exporting…', 1500);
  const scripts = [];
  for (const s of S.scripts) {
    const rd = await readScript(s.id);
    if (!rd) {
      toast(`Export stopped: "${s.name}" could not be read. No backup was saved.`, 7000);
      return;
    }
    const mf = rd.meta.trim().split('|');
    const sig =
      mf[0] === 'M'
        ? {
            signed: mf[1] === '1',
            version: mf[2],
            created: mf[3],
            edited: mf[4],
            sigId: mf[5],
            imported: mf[6] === '1',
            hidden: mf[8] === 'hidden',
            comment: dec(mf[9] || ''),
          }
        : null;
    scripts.push({
      sig,
      id: s.id,
      name: s.name,
      stage: s.stage,
      enabled: s.enabled,
      priority: s.prio,
      timeout: s.timeout,
      retries: s.retries,
      bg: s.bg,
      check: s.check,
      verify: s.verify,
      expect: s.expect,
      waitMask: s.waitMask,
      waitCustom: s.waitCustom,
      waitLimit: s.waitLimit,
      waitFail: s.waitFail,
      delay: s.delay,
      requirePrev: s.requirePrev,
      stop: s.stop,
      reviewIgn: s.reviewIgn,
      body: rd.body,
    });
  }
  const settings = {};
  for (const k of SETTING_KEYS) if (S.settings[k] != null) settings[k] = Number(S.settings[k]);
  const wc = await bsr(['settings', 'str', 'get', 'WAIT_CUSTOM_B64']);
  const waitCustom = dec((wc.out || '').trim().split('|')[2] || '');
  const json = JSON.stringify(
    {
      format: 'primal-bootscript-manager-backup',
      version: 2,
      appVersion: S.info.version,
      created: new Date().toISOString(),
      scripts,
      settings,
      waitCustom,
      appearance: { theme: TH.theme, style: TH.style, seed: TH.seed, anim: TH.anim },
      patterns: { err: (S.patterns || {}).err || '', ign: (S.patterns || {}).ign || '' },
    },
    null,
    2
  );
  const name = `primal-bootscript-manager-backup-${stamp()}.json`;
  const parts = chunks(json, 45000);
  let last = null;
  for (let i = 0; i < parts.length; i += 1) {
    last = await bsr(['backup', 'write', name, enc(parts[i]), i === 0 ? 'new' : 'append']);
    if (!last.out.startsWith('OK')) {
      toast(`Export failed: ${(last.out || last.err).trim().slice(0, 100)}`);
      return;
    }
  }
  toast(`Saved ${scripts.length} script${scripts.length === 1 ? '' : 's'} to ${last.out.trim().split('|')[1]}`, 6000);
  await loadSettings();
  if (cur().view === 'settings') renderSettings();
}

function verParse(v) {
  const m = /(\d+(?:\.\d+)*)(?:-(.*))?/.exec(String(v || '').replace(/^v/i, '')) || [];
  return { n: (m[1] || '0').split('.').map(Number), t: m[2] || '' };
}
function verCmp(a, b) {
  // -1 a older, 0 same, 1 a newer
  const x = verParse(a),
    y = verParse(b);
  for (let i = 0; i < Math.max(x.n.length, y.n.length); i++) {
    const d = (x.n[i] || 0) - (y.n[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  if (x.t === y.t) return 0;
  if (!x.t) return 1;
  if (!y.t) return -1;
  return x.t.localeCompare(y.t, 'en', { numeric: true }) < 0 ? -1 : 1;
}
const showV = (v) => `v${String(v).replace(/^v/i, '')}`;
// { text, newer }  how a file's app version relates to the installed one
function verNote(bv) {
  const cur = S.info.version;
  if (!bv) return { text: `Made in an unknown (older) version. You have ${showV(cur)}.`, newer: false, differs: true };
  const c = verCmp(bv, cur);
  if (c === 0) return { text: `Made in ${showV(bv)}. Matches this version.`, newer: false, differs: false };
  if (c > 0)
    return {
      text: `Made in ${showV(bv)}, which is NEWER than the ${showV(cur)} you have. Some options may not be understood and will be skipped.`,
      newer: true,
      differs: true,
    };
  return { text: `Made in ${showV(bv)}. You have ${showV(cur)}.`, newer: false, differs: true };
}
const okDialog = (title, body) => dialog({ title, body, actions: [{ label: 'OK', value: null, kind: 'filled' }] });

// Opens the host's file picker. Resolves { name, text }, null (cancelled) or { error }.
function pickFile() {
  return new Promise((resolve) => {
    let done = false;
    const inp = document.createElement('input');
    const fin = (v) => {
      if (!done) {
        done = true;
        resolve(v);
        inp.remove();
      }
    };
    inp.type = 'file';
    inp.accept = '.json,application/json,text/plain';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return fin(null);
      if (f.size > 8e6) return fin({ error: 'That file is too big to be a backup.' });
      try {
        fin({ name: f.name, text: await f.text() });
      } catch {
        fin({ error: 'The file could not be read.' });
      }
    });
    inp.addEventListener('cancel', () => fin(null));
    try {
      inp.click();
    } catch {
      fin({ error: 'unsupported' });
    }
  });
}
async function pickAndRun(fn) {
  const f = await pickFile();
  if (!f) return;
  if (f.error === 'unsupported') {
    await okDialog(
      "Your WebUI host can't open files",
      'Use the backups listed in Settings, or paste the file text into the box under Backup & restore.'
    );
    return;
  }
  if (f.error) {
    await okDialog("Can't open that file", f.error);
    return;
  }
  await fn(f.text);
}

const SEL = new Set();
let MI = '';
if (modalRoot) {
  modalRoot.addEventListener('change', (ev) => {
    const k = ev.target.dataset && ev.target.dataset.sel;
    if (k) {
      if (ev.target.checked) SEL.add(k);
      else SEL.delete(k);
    }
  });
  modalRoot.addEventListener('input', (ev) => {
    if (ev.target.id === 'm-in') MI = ev.target.value;
  });
}

async function selectiveDialog(data) {
  SEL.clear();
  const sc = data.scripts
    .map((x, i) => [x, i])
    .filter(([x]) => x && typeof x.body === 'string' && STAGES.some((g) => g.id === x.stage));
  sc.forEach(([, i]) => SEL.add(`s:${i}`));
  ['settings', 'patterns', 'appearance'].forEach((k) => {
    if (data[k] || (k === 'settings' && data.settings)) SEL.add(k);
  });
  const row = (k, t, on) =>
    `<label class="check-row"><input type="checkbox" data-sel="${k}" ${on ? 'checked' : ''}><span>${esc(t)}</span></label>`;
  const html = `<div class="rv-list">
    ${data.settings ? row('settings', 'Settings', true) : ''}
    ${data.patterns ? row('patterns', 'Error patterns', true) : ''}
    ${data.appearance ? row('appearance', 'Appearance (theme)', true) : ''}
    <div class="sub-h">Scripts</div>
    ${sc.length ? sc.map(([x, i]) => row(`s:${i}`, `${x.name || x.id || 'Script'}  ·  ${stageOf(x.stage).title}`, true)).join('') : '<div class="muted">This backup has no scripts.</div>'}</div>`;
  const v = await dialog({
    title: 'Restore only these',
    html,
    actions: [
      { label: 'Cancel', value: false },
      { label: 'Restore selected', value: true, kind: 'filled' },
    ],
  });
  if (!v) return null;
  return {
    settings: SEL.has('settings'),
    patterns: SEL.has('patterns'),
    appearance: SEL.has('appearance'),
    scripts: sc.map(([, i]) => i).filter((i) => SEL.has(`s:${i}`)),
  };
}

// The Action button's quick backup writes text fields as base64 (nameB64, bodyB64 ...); turn them into the app's fields.
function normalizeBackup(d) {
  if (!d || !Array.isArray(d.scripts)) return;
  const b = (o, k) => {
    if (o && typeof o[`${k}B64`] === 'string') o[k] = dec(o[`${k}B64`]);
  };
  d.scripts.forEach((x) => {
    if (!x || typeof x !== 'object') return;
    ['name', 'body', 'verify', 'expect', 'waitCustom'].forEach((k) => b(x, k));
    if (x.sig) b(x.sig, 'comment');
  });
  b(d, 'waitCustom');
  if (d.patternsB64 && !d.patterns)
    d.patterns = { err: dec(d.patternsB64.err || ''), ign: dec(d.patternsB64.ign || '') };
}

async function restoreFlow(text, selectiveFirst) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    await okDialog("Can't restore this", 'That is not a readable backup file (it is not valid JSON).');
    return;
  }
  if (
    !data ||
    typeof data !== 'object' ||
    !['primal-bootscript-manager-backup', 'primal-bootscript-backup', 'boot-script-runner-backup'].includes(data.format)
  ) {
    await okDialog("Can't restore this", 'This file is not a Primal Bootscript Manager backup.');
    return;
  }
  normalizeBackup(data);
  if (!Array.isArray(data.scripts) || (Number(data.version) || 1) > 2) {
    await okDialog("Can't restore this", 'This backup is not compatible with this version (unknown layout).');
    return;
  }
  const n = data.scripts.length,
    vn = verNote(data.appVersion);
  let mode = selectiveFirst
    ? 'sel'
    : await dialog({
        title: 'Restore backup',
        body: `${n} script${n === 1 ? '' : 's'}${data.created ? ` · saved ${fmtDateTime(Date.parse(data.created) / 1000)}` : ''}\n${vn.text}\n\nRestoring adds or replaces scripts (matched by id) and puts back your settings, error patterns and theme. Scripts that are not in the backup are left alone.`,
        actions: [
          { label: 'Cancel', value: null },
          { label: 'Selective restore', value: 'sel', kind: 'tonal' },
          { label: 'Restore', value: 'all', kind: 'filled' },
        ],
      });
  if (!mode) return;
  let sel = { settings: true, patterns: true, appearance: true, scripts: data.scripts.map((x, i) => i) };
  if (mode === 'sel') {
    sel = await selectiveDialog(data);
    if (!sel) return;
  }
  const early = sel.scripts.some((i) => data.scripts[i] && data.scripts[i].stage === 'early');
  if (early && !S.hideEarly && !(await earlyWarning())) return;
  // Backup files sit in shared storage, where other apps can change them, and scripts run as root.
  toast('Checking the scripts…', 20000);
  const risky = [];
  for (const i of sel.scripts) {
    const s = data.scripts[i];
    if (!s || s.enabled === false || typeof s.body !== 'string') continue;
    if (await isRisky(s)) risky.push(i);
  }
  hideToast();
  if (risky.length) {
    const v = await dialog({
      title: 'Look at these first',
      body: `The safety check found something dangerous in, or could not check:\n\n${risky.map((i) => `• ${String(data.scripts[i].name || data.scripts[i].id).slice(0, 80)}`).join('\n')}\n\nThey run as root. Restore them switched off, so you can read them before they run?`,
      actions: [
        { label: 'Cancel', value: null },
        { label: 'Restore as saved', value: 'asis', kind: 'danger' },
        { label: 'Restore switched off', value: 'off', kind: 'filled' },
      ],
    });
    if (!v) return;
    if (v === 'off') risky.forEach((i) => (data.scripts[i].enabled = false));
  }
  if (!(await did('save a safety copy, so nothing was restored', ['snapshot', 'create', 'restore'], 60000))) return;
  await applyBackup(data, sel);
}

// The script itself, plus its own check and wait commands: all of them run as root.
async function isRisky(s) {
  for (const t of [s.body, s.verify, s.waitCustom]) {
    if (typeof t !== 'string' || !t.trim()) continue;
    const r = await reviewFindings(t, s.stage);
    if (!r || lines(r.out).some((l) => l.startsWith('F|danger'))) return true;
  }
  return false;
}

async function applyBackup(data, sel) {
  const byStage = { early: [], standard: [], post: [] };
  let saved = 0,
    failed = 0;
  const put = async (args) => {
    const r = await bsr(args);
    if (!r.ok || !r.out.startsWith('OK')) failed += 1;
  };
  for (const i of sel.scripts) {
    const s = data.scripts[i];
    if (!s || !STAGES.some((x) => x.id === s.stage) || typeof s.body !== 'string') continue;
    const id = /^[a-z0-9_-]{1,64}$/.test(s.id || '') ? s.id : makeId(s.name || 'script');
    const g = s.sig,
      hasSig =
        g &&
        g.signed &&
        /^[0-9]{12}$/.test(g.created || '') &&
        /^[0-9]{12}$/.test(g.edited || '') &&
        /^[a-z0-9]{8}$/.test(g.sigId || '');
    const r = await bsr([
      'save',
      id,
      s.stage,
      s.enabled === false ? '0' : '1',
      enc(String(s.name || id)),
      enc(s.body),
      String(Math.min(86400, Math.max(0, parseInt(s.timeout, 10) || 0))),
      String(Math.min(5, Math.max(0, parseInt(s.retries, 10) || 0))),
      s.bg ? '1' : '0',
      ['auto', 'exit', 'verify'].includes(s.check) ? s.check : 'auto',
      enc(typeof s.verify === 'string' ? s.verify : ''),
      enc(typeof s.expect === 'string' ? s.expect : ''),
      String(Math.min(31, Math.max(0, parseInt(s.waitMask, 10) || 0))),
      enc(typeof s.waitCustom === 'string' ? s.waitCustom : ''),
      String(Math.min(900, Math.max(0, parseInt(s.waitLimit, 10) || 0))),
      s.waitFail ? '1' : '0',
      String(Math.min(1440, Math.max(0, parseInt(s.delay, 10) || 0))),
      s.requirePrev ? '1' : '0',
      s.stop ? '1' : '0',
      hasSig ? '0' : '1',
    ]);
    if (r.out.startsWith('OK')) {
      saved += 1;
      byStage[s.stage].push({ id, p: Number(s.priority) || 0 });
      if (hasSig) {
        await put(['sign', id, g.imported ? '1' : '0', `${g.created}${g.edited}`, g.sigId]);
        if (g.comment) await put(['meta', 'comment', id, enc(g.comment)]);
        if (g.hidden) await put(['meta', 'hide', id, '1']);
      }
      if (Array.isArray(s.reviewIgn)) {
        const ig = s.reviewIgn.filter((x) => /^[a-z0-9_-]+$/.test(x));
        if (ig.length) await put(['ign', id, ig.join(',')]);
      }
    }
  }
  for (const st of Object.keys(byStage)) {
    if (byStage[st].length)
      await put([
        'order',
        st,
        byStage[st]
          .sort((a, b) => a.p - b.p)
          .map((x) => x.id)
          .join(','),
      ]);
  }
  if (sel.settings && data.settings && typeof data.settings === 'object') {
    for (const k of SETTING_KEYS)
      if (Number.isInteger(data.settings[k]) && data.settings[k] >= 0)
        await put(['settings', 'set', k, String(data.settings[k])]);
    if (typeof data.waitCustom === 'string')
      await put(['settings', 'str', 'set', 'WAIT_CUSTOM_B64', enc(data.waitCustom)]);
  }
  if (sel.patterns && data.patterns) {
    if (typeof data.patterns.err === 'string') await put(['pat', 'set', 'err', enc(data.patterns.err)]);
    if (typeof data.patterns.ign === 'string') await put(['pat', 'set', 'ign', enc(data.patterns.ign)]);
  }
  if (sel.appearance && data.appearance && THEMES.some((x) => x[0] === data.appearance.theme)) {
    const a = data.appearance;
    TH.theme = a.theme;
    TH.style = [1, 2, 3, 4].includes(Number(a.style)) ? Number(a.style) : 1;
    TH.anim = Number.isFinite(Number(a.anim)) ? (Number(a.anim) <= 1 && a.anim !== 0 ? 50 : Number(a.anim)) : 50;
    TH.seed = /^[0-9,-]{1,60}$/.test(a.seed || '') ? a.seed : '';
    await put(['settings', 'ui', 'THEME', TH.theme]);
    await put(['settings', 'ui', 'TRIPPY_STYLE', String(TH.style)]);
    await put(['settings', 'ui', 'TRIPPY_ANIM', String(Math.round(TH.anim))]);
    if (TH.seed) await put(['settings', 'ui', 'TRIPPY_SEED', TH.seed]);
    applyTheme();
    cacheTheme();
  }
  S.patterns = null;
  toast(
    `Restored ${saved} of ${sel.scripts.length} scripts${failed ? `. ${failed} other change${failed === 1 ? '' : 's'} could not be saved` : ''}`,
    failed ? 8000 : 3200
  );
  await loadHome();
  await loadSettings();
  if (cur().view === 'settings') renderSettings();
}

/* ---- single script: export / import (item 23) ---- */
const fileSafe = (n) =>
  String(n)
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 50) || 'script';

async function exportScript(id) {
  const s = S.scripts.find((x) => x.id === id);
  if (!s) return;
  const rd = await readScript(id);
  if (!rd) {
    toast(`Export stopped: "${s.name}" could not be read. Nothing was saved.`, 7000);
    return;
  }
  const mf = rd.meta.trim().split('|');
  const sig =
    mf[0] === 'M'
      ? {
          signed: mf[1] === '1',
          version: mf[2],
          created: mf[3],
          edited: mf[4],
          sigId: mf[5],
          imported: mf[6] === '1',
          comment: dec(mf[9] || ''),
        }
      : null;
  const json = JSON.stringify(
    {
      format: 'primal-bootscript-manager-script',
      version: 1,
      appVersion: S.info.version,
      created: new Date().toISOString(),
      script: {
        sig,
        name: s.name,
        stage: s.stage,
        enabled: s.enabled,
        timeout: s.timeout,
        retries: s.retries,
        bg: s.bg,
        check: s.check,
        verify: s.verify,
        expect: s.expect,
        waitMask: s.waitMask,
        waitCustom: s.waitCustom,
        waitLimit: s.waitLimit,
        waitFail: s.waitFail,
        delay: s.delay,
        requirePrev: s.requirePrev,
        stop: s.stop,
        reviewIgn: s.reviewIgn,
        body: rd.body,
      },
    },
    null,
    2
  );
  const name = `${fileSafe(s.name)}-primalscript.json`;
  const parts = chunks(json, 45000);
  let last = null;
  for (let i = 0; i < parts.length; i += 1) {
    last = await bsr(['backup', 'write', name, enc(parts[i]), i === 0 ? 'new' : 'append']);
    if (!last.out.startsWith('OK')) {
      toast(`Export failed: ${(last.out || last.err).trim().slice(0, 100)}`);
      return;
    }
  }
  toast(`Saved ${last.out.trim().split('|')[1]}`, 6000);
}

// replaceCurrent: called from the new-script page; that page is closed when the import succeeds.
async function importScriptFlow(text, stageOverride, replaceCurrent) {
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    await okDialog("Can't import this", 'That is not a readable script file (it is not valid JSON).');
    return;
  }
  const sc = d && d.script;
  if (
    !d ||
    !['primal-bootscript-manager-script', 'primal-bootscript-script'].includes(d.format) ||
    !sc ||
    typeof sc.body !== 'string' ||
    !STAGES.some((x) => x.id === sc.stage)
  ) {
    await okDialog("Can't import this", 'This file is not a Primal Bootscript Manager script.');
    return;
  }
  if ((Number(d.version) || 1) > 1) {
    await okDialog("Can't import this", 'This script file uses a newer layout than this version understands.');
    return;
  }
  const vn = verNote(d.appVersion);
  if (vn.differs && !(await confirmDialog('Import this script?', vn.text, 'Import'))) return;
  let stage = sc.stage;
  if (stageOverride && stageOverride !== stage) {
    const v = await dialog({
      title: 'Which box?',
      body: `The file says "${stageOf(stage).title}". You started from "${stageOf(stageOverride).title}".`,
      actions: [
        { label: 'Cancel', value: null },
        { label: `Use ${stageOf(stage).title}`, value: 'file', kind: 'tonal' },
        { label: `Use ${stageOf(stageOverride).title}`, value: 'here', kind: 'filled' },
      ],
    });
    if (!v) return;
    if (v === 'here') stage = stageOverride;
  }
  if (stage === 'early' && !S.hideEarly && !(await earlyWarning())) return;
  const g = sc.sig,
    hasSig =
      g &&
      g.signed &&
      /^[0-9]{12}$/.test(g.created || '') &&
      /^[0-9]{12}$/.test(g.edited || '') &&
      /^[a-z0-9]{8}$/.test(g.sigId || '');
  let name = String(sc.name || 'Imported script').slice(0, 80),
    id = null,
    keepSig = hasSig;
  await loadHome();
  let hit = null;
  if (hasSig) {
    const f = await bsr(['find', g.sigId]);
    const ff = (f.out || '').trim().split('|');
    if (ff[0] === 'F') hit = S.scripts.find((x) => x.id === ff[1]) || null;
  }
  if (!hit) hit = S.scripts.find((x) => x.name.toLowerCase() === name.toLowerCase()) || null;
  if (hit) {
    const v = await dialog({
      title: 'You already have this one',
      body: `"${hit.name}" is already in the manager.`,
      actions: [
        { label: 'Cancel', value: null },
        { label: 'Keep both', value: 'both', kind: 'tonal' },
        { label: 'Replace it', value: 'rep', kind: 'danger-filled' },
      ],
    });
    if (!v) return;
    if (v === 'rep') id = hit.id;
    else {
      let k = 2;
      while (S.scripts.some((x) => x.name.toLowerCase() === `${name} (${k})`.toLowerCase())) k += 1;
      name = `${name} (${k})`;
      keepSig = false;
    }
  }
  if (byteLen(sc.body) > MAX_BODY) {
    await okDialog("Can't import this", 'That script is too long (90 KB max).');
    return;
  }
  if (id && !(await did('save a safety copy, so nothing was replaced', ['snapshot', 'create', 'import'], 60000)))
    return;
  if (!id) id = makeId(name);
  const n = (x, lo, hi) => Math.min(hi, Math.max(lo, parseInt(x, 10) || 0));
  const r = await bsr([
    'save',
    id,
    stage,
    '0',
    enc(name),
    enc(sc.body),
    String(n(sc.timeout, 0, 86400)),
    String(n(sc.retries, 0, 5)),
    sc.bg ? '1' : '0',
    ['auto', 'exit', 'verify'].includes(sc.check) ? sc.check : 'auto',
    enc(typeof sc.verify === 'string' ? sc.verify : ''),
    enc(typeof sc.expect === 'string' ? sc.expect : ''),
    String(n(sc.waitMask, 0, 31)),
    enc(typeof sc.waitCustom === 'string' ? sc.waitCustom : ''),
    String(n(sc.waitLimit, 0, 900)),
    sc.waitFail ? '1' : '0',
    String(n(sc.delay, 0, 1440)),
    sc.requirePrev ? '1' : '0',
    sc.stop ? '1' : '0',
    hasSig ? '0' : '1',
  ]);
  if (!r.out.startsWith('OK')) {
    toast(`Could not import: ${(r.out || r.err || '').trim().slice(0, 100)}`);
    return;
  }
  if (hasSig) {
    await bsr(['sign', id, '1', keepSig ? `${g.created}${g.edited}` : '-', keepSig ? g.sigId : '-']);
    if (g.comment) await bsr(['meta', 'comment', id, enc(g.comment)]);
  }
  await loadHome();
  if (replaceCurrent && S.stack.length > 1) {
    S.edit.dirty = false;
    S.stack.pop();
  }
  await openEdit(id);
  const extra = await isRisky({ body: '', verify: sc.verify, waitCustom: sc.waitCustom, stage });
  await okDialog(
    'Imported, and switched off',
    (extra ? 'Careful: its own check or wait command looks dangerous. Read those under the options too.\n\n' : '') +
      'This script came from a file and runs as root. Read it before you turn it on. The check below looks it over first. Its "don\'t show again" choices were not copied.'
  );
  await reviewScript('Continue');
}
