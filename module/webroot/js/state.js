/* state.js
   Shared UI state. */
'use strict';
const S = {
  stack: [{ view: 'home', params: {} }],
  loaded: false,
  loadError: null,
  info: { version: '', bootStart: '', guard: false, attempts: 0, guardOn: true, notify: true, env: '' },
  scripts: [],
  defaults: {},
  found: [],
  showHidden: false,
  showEarly: false,
  trash: [],
  guard: null,
  settings: {},
  hideEarly: false,
  patterns: null, // { err: text, ign: text }
  errRe: [],
  ignRe: [],
  logs: null,
  backups: null,
  edit: null,
  update: null, // result of the last update check (updates.js)
  homeScroll: 0,
  dragging: false,
};

const BUILTIN_ERR = [/^\[pbsr\] script exited with code/i, /^\[pbsr\] stopped after/i];

function compilePatterns() {
  const compile = (t) =>
    String(t || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => {
        try {
          return new RegExp(l, 'i');
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  S.errRe = compile(S.patterns && S.patterns.err).concat(BUILTIN_ERR);
  S.ignRe = compile(S.patterns && S.patterns.ign);
}
async function ensurePatterns(force) {
  if (S.patterns && !force) return;
  const [a, b] = await Promise.all([bsr(['pat', 'get', 'err']), bsr(['pat', 'get', 'ign'])]);
  S.patterns = { err: dec(a.out.trim()), ign: dec(b.out.trim()) };
  compilePatterns();
}
const isErrLine = (t) => S.errRe.some((r) => r.test(t)) && !S.ignRe.some((r) => r.test(t));

function parseGuard(f) {
  return f[1] === '1'
    ? {
        time: f[2],
        attempts: f[3],
        names: dec(f[4] || ''),
        suspect: dec(f[5] || ''),
        scope: f[6] || '2',
        action: f[7] || '0',
      }
    : null;
}

function parseList(out) {
  const scripts = [];
  let info = null;
  for (const l of lines(out)) {
    const f = l.split('|');
    if (f[0] === 'H') {
      info = {
        version: f[1],
        bootStart: f[2],
        guard: f[3] === '1',
        attempts: Number(f[4]) || 0,
        guardOn: f[5] !== '0',
        notify: f[6] !== '0',
        env: dec(f[7] || ''),
        paused: f[8] === '1',
        module: f[9] || 'ok',
      };
    } else if (f[0] === 'S') {
      scripts.push({
        id: f[1],
        name: dec(f[2]) || f[1],
        stage: f[3],
        prio: Number(f[4]) || 999,
        enabled: f[5] === '1',
        state: f[6] || 'pending',
        exit: f[7],
        start: f[8],
        end: f[9],
        ok: Number(f[10]) || 0,
        fail: Number(f[11]) || 0,
        total: Number(f[12]) || 0,
        detail: dec(f[13] || '').trim(),
        reason: f[14] || '',
        timeout: Number(f[15]) || 0,
        retries: Number(f[16]) || 0,
        bg: f[17] === '1',
        check: f[18] || 'auto',
        verify: dec(f[19] || ''),
        expect: dec(f[20] || ''),
        attempts: Number(f[21]) || 0,
        runs: Number(f[22]) || 0,
        waitMask: Number(f[23]) || 0,
        waitCustom: dec(f[24] || ''),
        waitLimit: Number(f[25]) || 0,
        waitFail: f[26] === '1',
        delay: Number(f[27]) || 0,
        requirePrev: f[28] === '1',
        signed: f[29] === '1',
        imported: f[30] === '1',
        hidden: f[31] === '1',
        sigId: f[32] || '',
        legacy: f[33] === '1',
        stop: f[34] === '1',
        reviewIgn: (f[35] || '').split(',').filter(Boolean),
        nosign: f[36] === '1',
      });
    }
  }
  return { info, scripts };
}

function parseFound(lns) {
  return lns
    .filter((l) => l.startsWith('X|'))
    .map((l) => {
      const f = l.split('|');
      return {
        stage: f[1],
        pathB64: f[2],
        name: dec(f[3] || ''),
        size: Number(f[4]) || 0,
        exec: f[5] === '1',
        hidden: f[6] === '1',
        readable: f[7] !== '0',
        kind: f[8] || 'sh',
      };
    });
}
// X|stage|path_b64|name_b64|size|exec|hidden|readable|kind
async function loadFound(force) {
  const r = await bsr(force ? ['scan', 'force'] : ['scan'], 60000);
  if (!r.ok && !r.out) return;
  S.found = parseFound(lines(r.out));
}

// One root shell call per page open. Returns true when anything changed.
async function loadHome() {
  const rev = themeRev;
  const r = await bsr(['home'], 60000);
  if (!r.ok && !r.out) {
    S.loadError = r;
    S.loaded = true;
    return true;
  }
  S.loadError = null;
  const changed = r.out !== S.homeRaw;
  S.homeRaw = r.out;
  S.homeStamp = Date.now();
  S.homeDirty = false;
  const lns = lines(r.out);
  const { info, scripts } = parseList(r.out);
  if (info) S.info = info;
  S.scripts = scripts;
  S.loaded = true;
  const gl = lns.find((l) => l.startsWith('G|'));
  S.guard = S.info.guard && gl ? parseGuard(gl.split('|')) : null;
  for (const l of lns) {
    if (l.startsWith('K|')) {
      const f = l.split('|');
      S.settings[f[1]] = f.slice(2).join('|');
    }
  }
  S.hideEarly = S.settings.HIDE_EARLY_WARNING === '1';
  S.showHidden = S.settings.SHOW_HIDDEN === '1';
  S.showEarly = S.settings.SHOW_EARLY === '1';
  loadThemeFromSettings(lns, rev);
  S.found = parseFound(lns);
  return changed;
}
