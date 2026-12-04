/* themes.js
   Theme definitions and painting. */
'use strict';
const THEMES = [
  ['system', 'System (default)'],
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['amoled', 'AMOLED'],
  ['trippy', 'UN-AMOLED'],
];
const TRIPPY_STYLES = [
  [1, 'Swirl'],
  [2, 'Liquid blobs'],
  [3, 'Ripples'],
  [4, 'Marbled bands'],
];
const TH = { theme: 'system', style: 1, seed: '', anim: 50, vari: 0 };
let themeKeys = [];

const STATUS_LIGHT = {
  '--ok-bg': '#d8f3dc',
  '--ok-fg': '#0c3b1a',
  '--ok-bar': '#1f7a3a',
  '--ok-chip': '#1f7a3a',
  '--ok-chip-fg': '#ffffff',
  '--warn-bg': '#fff0c2',
  '--warn-fg': '#4a3600',
  '--warn-bar': '#b07a00',
  '--warn-chip': '#8a5d00',
  '--warn-chip-fg': '#ffffff',
  '--err-bg': '#ffdad6',
  '--err-fg': '#5c0008',
  '--err-bar': '#ba1a1a',
  '--err-chip': '#ba1a1a',
  '--err-chip-fg': '#ffffff',
  '--shadow': '0 1px 3px rgba(0,0,0,.30), 0 4px 8px 3px rgba(0,0,0,.15)',
};
const STATUS_DARK = {
  '--ok-bg': '#1d3a27',
  '--ok-fg': '#bff0c9',
  '--ok-bar': '#7bd88f',
  '--ok-chip': '#7bd88f',
  '--ok-chip-fg': '#07210f',
  '--warn-bg': '#4a3b0f',
  '--warn-fg': '#ffe39a',
  '--warn-bar': '#f2c14e',
  '--warn-chip': '#f2c14e',
  '--warn-chip-fg': '#2b1f00',
  '--err-bg': '#5a1d1a',
  '--err-fg': '#ffdad6',
  '--err-bar': '#ff8a80',
  '--err-chip': '#ff8a80',
  '--err-chip-fg': '#410002',
  '--shadow': '0 1px 3px rgba(0,0,0,.6), 0 4px 8px 3px rgba(0,0,0,.4)',
};

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    d = mx - mn;
  let h = 0;
  const l = (mx + mn) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 };
}
// The system accent (Material You colour from the root manager); baseline purple when there is none.
function hostAccent() {
  let c = '';
  try {
    c = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
  } catch {
    /* ignore */
  }
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) {
    const n = parseInt(m[1], 16);
    return rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }
  m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) {
    const x = m[1];
    return rgbToHsl(parseInt(x[0] + x[0], 16), parseInt(x[1] + x[1], 16), parseInt(x[2] + x[2], 16));
  }
  m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(c);
  if (m) return rgbToHsl(+m[1], +m[2], +m[3]);
  return { h: 258, s: 34, l: 46 };
}

function neutralPal(mode, h, s) {
  const hs = (hh, ss, ll) => `hsl(${Math.round(hh)} ${Math.round(ss)}% ${Math.round(ll)}%)`;
  s = Math.max(55, Math.min(90, s));
  if (mode === 'light') {
    return {
      '--m-bg': hs(h, 35, 90),
      '--m-on-bg': hs(h, 20, 8),
      '--m-surface': '#ffffff',
      '--m-on-surface': hs(h, 20, 8),
      '--m-on-surface-v': hs(h, 12, 28),
      '--m-sc-low': hs(h, 30, 96),
      '--m-sc': hs(h, 32, 96),
      '--m-sc-high': hs(h, 30, 93),
      '--m-sc-highest': hs(h, 28, 84),
      '--m-outline': hs(h, 10, 38),
      '--m-outline-v': hs(h, 16, 66),
      '--m-primary': hs(h, s, 36),
      '--m-on-primary': '#ffffff',
      '--m-primary-c': hs(h, 75, 82),
      '--m-on-primary-c': hs(h, 85, 12),
      '--m-secondary-c': hs(h, 40, 83),
      '--m-on-secondary-c': hs(h, 40, 12),
      '--m-inverse': hs(h, 12, 16),
      '--m-on-inverse': hs(h, 20, 96),
      ...STATUS_LIGHT,
    };
  }
  const base =
    mode === 'amoled'
      ? {
          bg: '#000000',
          low: '#0d0d0d',
          sc: '#141414',
          row: '#232323',
          high: '#2b2b2b',
          highest: '#383838',
          ov: '#4a4a4a',
        }
      : {
          bg: hs(h, 18, 6),
          low: hs(h, 16, 12),
          sc: hs(h, 16, 15),
          row: hs(h, 16, 23),
          high: hs(h, 15, 25),
          highest: hs(h, 14, 32),
          ov: hs(h, 12, 40),
        };
  return {
    '--m-bg': base.bg,
    '--m-on-bg': hs(h, 15, 94),
    '--m-surface': base.row,
    '--m-on-surface': hs(h, 15, 94),
    '--m-on-surface-v': hs(h, 10, 80),
    '--m-sc-low': base.low,
    '--m-sc': base.sc,
    '--m-sc-high': base.high,
    '--m-sc-highest': base.highest,
    '--m-outline': hs(h, 8, 66),
    '--m-outline-v': base.ov,
    '--m-primary': hs(h, s, 72),
    '--m-on-primary': hs(h, 70, 10),
    '--m-primary-c': hs(h, 55, 34),
    '--m-on-primary-c': hs(h, 85, 94),
    '--m-secondary-c': hs(h, 30, 30),
    '--m-on-secondary-c': hs(h, 30, 94),
    '--m-inverse': hs(h, 15, 92),
    '--m-on-inverse': hs(h, 15, 12),
    ...STATUS_DARK,
  };
}

function newSeed() {
  const r = (n) => Math.floor(Math.random() * n);
  return [r(2) ? 1 : -1, 40 + r(141), r(2), r(360), r(360), r(360), r(360)].join(',');
}
// Shuffle: each press moves the colours further from the current ones (variety +10 %), fully random at 100 %.
function shuffleSeed(old, vari) {
  const dev = Math.min(100, vari) / 100;
  if (dev >= 1) return newSeed();
  const o = parseSeed(old),
    r = () => Math.random() * 2 - 1;
  const dir = Math.random() < 0.5 * dev ? -o.dir : o.dir;
  const off = Math.round(Math.min(180, Math.max(40, o.off + r() * 140 * dev)));
  const mode = Math.random() < 0.5 * dev ? (o.dark ? 0 : 1) : o.dark ? 1 : 0;
  const j = o.j.map((x) => ((Math.round(x + r() * 180 * dev) % 360) + 360) % 360);
  return [dir, off, mode, ...j].join(',');
}
function parseSeed(str) {
  const a = String(str || '')
    .split(',')
    .map(Number);
  if (a.length !== 7 || a.some((x) => !Number.isFinite(x))) return parseSeed(newSeed());
  return { dir: a[0] < 0 ? -1 : 1, off: Math.min(180, Math.max(40, a[1])), dark: a[2] === 1, j: a.slice(3) };
}

// Tie-dye background + frosted-glass colours. Text is always black or white by the chosen mode, so it is
// readable on any part of the picture; inputs, logs and pop-ups sit on solid panels.
function trippyPal(seed) {
  const sd = parseSeed(seed),
    ac = hostAccent();
  const hb = (ac.h + sd.dir * sd.off + 720) % 360;
  const d = sd.dark;
  const hs = (hh, ss, ll, a) =>
    `hsl(${Math.round((hh + 720) % 360)} ${Math.round(ss)}% ${Math.round(ll)}%${a != null ? ` / ${a}` : ''})`;
  const vars = d
    ? {
        '--m-bg': hs(hb, 45, 12),
        '--m-on-bg': hs(hb, 25, 97),
        '--m-on-surface': hs(hb, 25, 97),
        '--m-on-surface-v': hs(hb, 20, 86),
        '--m-surface': hs(hb, 40, 8, 0.66),
        '--m-sc': hs(hb, 40, 8, 0.58),
        '--m-sc-low': hs(hb, 40, 8, 0.5),
        '--m-sc-high': hs(hb, 30, 15),
        '--m-sc-highest': hs(hb, 28, 22),
        '--m-outline': hs(hb, 20, 70, 0.8),
        '--m-outline-v': hs(hb, 20, 70, 0.35),
        '--m-primary': hs(hb, 90, 74),
        '--m-on-primary': hs(hb, 70, 13),
        '--m-primary-c': hs(hb, 50, 30),
        '--m-on-primary-c': hs(hb, 80, 94),
        '--m-secondary-c': hs(hb, 30, 28),
        '--m-on-secondary-c': hs(hb, 30, 92),
        '--m-inverse': hs(hb, 20, 94),
        '--m-on-inverse': hs(hb, 30, 14),
        '--t-solid': hs(hb, 30, 13),
        '--t-glass': hs(hb, 40, 8, 0.6),
        ...STATUS_DARK,
      }
    : {
        '--m-bg': hs(hb, 70, 80),
        '--m-on-bg': hs(hb, 40, 8),
        '--m-on-surface': hs(hb, 40, 8),
        '--m-on-surface-v': hs(hb, 30, 22),
        '--m-surface': 'rgb(255 255 255 / .7)',
        '--m-sc': 'rgb(255 255 255 / .6)',
        '--m-sc-low': 'rgb(255 255 255 / .5)',
        '--m-sc-high': hs(hb, 40, 97),
        '--m-sc-highest': hs(hb, 35, 91),
        '--m-outline': hs(hb, 25, 30, 0.75),
        '--m-outline-v': hs(hb, 25, 30, 0.3),
        '--m-primary': hs(hb, 85, 36),
        '--m-on-primary': '#ffffff',
        '--m-primary-c': hs(hb, 80, 88),
        '--m-on-primary-c': hs(hb, 80, 14),
        '--m-secondary-c': hs(hb, 50, 88),
        '--m-on-secondary-c': hs(hb, 50, 14),
        '--m-inverse': hs(hb, 30, 16),
        '--m-on-inverse': hs(hb, 40, 95),
        '--t-solid': hs(hb, 45, 98),
        '--t-glass': 'rgb(255 255 255 / .62)',
        ...STATUS_LIGHT,
      };
  return { vars, hb, dark: d, j: sd.j };
}

function trippyBg(style, hb, dark, j) {
  const L = dark ? 34 : 66,
    S = 88;
  const c = (k) => `hsl(${Math.round((hb + k) % 360)} ${S}% ${L + (((j[0] + k) % 12) - 6)}%)`;
  const hues = [0, 38 + (j[1] % 30), 92 + (j[2] % 40), 160 + (j[3] % 50)];
  const col = hues.map(c);
  const p1 = 15 + (j[0] % 70),
    p2 = 15 + (j[1] % 70),
    p3 = 15 + (j[2] % 70),
    p4 = 15 + (j[3] % 70);
  if (style === 2) {
    const pos = [
      [-15, -10],
      [55, -20],
      [-20, 50],
      [50, 45],
      [20, 20],
    ];
    return (
      `<div class="tl base" style="background:linear-gradient(${j[0]}deg,${col[0]},${col[2]})"></div>` +
      pos
        .map(
          (q, i) =>
            `<div class="blob b${i + 1}" style="left:${q[0]}vmax;top:${q[1]}vmax;background:radial-gradient(circle at 50% 50%,${col[(i + 1) % 4]} 0,${col[(i + 1) % 4]} 22%,transparent 68%)"></div>`
        )
        .join('')
    );
  }
  if (style === 3) {
    return (
      `<div class="tl rip r1" style="background:repeating-radial-gradient(circle at ${p1}% ${p2}%,${col[0]} 0,${col[1]} 5vmax,${col[2]} 10vmax,${col[3]} 15vmax,${col[0]} 20vmax)"></div>` +
      `<div class="tl rip r2" style="background:repeating-radial-gradient(circle at ${p3}% ${p4}%,rgb(255 255 255 / 0) 0,rgb(255 255 255 / .38) 7vmax,rgb(255 255 255 / 0) 14vmax)"></div>`
    );
  }
  if (style === 4) {
    return (
      `<div class="tl bnd m1" style="background:repeating-linear-gradient(${j[0] % 180}deg,${col[0]} 0,${col[1]} 4vmax,${col[2]} 9vmax,${col[3]} 13vmax,${col[0]} 18vmax)"></div>` +
      `<div class="tl bnd m2" style="background:repeating-linear-gradient(${(j[1] % 90) + 100}deg,transparent 0,rgb(255 255 255 / .4) 6vmax,transparent 12vmax,rgb(0 0 0 / .16) 17vmax,transparent 22vmax)"></div>`
    );
  }
  return (
    `<div class="tl swirl s1" style="background:conic-gradient(from ${j[0]}deg at 50% 50%,${col[0]},${col[1]},${col[2]},${col[3]},${col[0]})"></div>` +
    `<div class="tl swirl s2" style="background:radial-gradient(circle at 50% 50%,rgb(255 255 255 / .5),transparent 42%),repeating-conic-gradient(from ${j[1]}deg at 50% 50%,rgb(255 255 255 / .16) 0 12deg,rgb(255 255 255 / 0) 12deg 26deg)"></div>`
  );
}

function applyTheme() {
  const root = document.documentElement;
  themeKeys.forEach((k) => root.style.removeProperty(k));
  themeKeys = [];
  let bg = document.getElementById('bg');
  const set = (vars) => {
    for (const k of Object.keys(vars)) {
      root.style.setProperty(k, vars[k]);
      themeKeys.push(k);
    }
  };
  const t = THEMES.some((x) => x[0] === TH.theme) ? TH.theme : 'system';
  root.dataset.theme = t;
  if (bg) {
    bg.innerHTML = '';
    bg.className = '';
  }
  if (t === 'system') {
    root.style.colorScheme = '';
    return;
  }
  const ac = hostAccent();
  if (t === 'light' || t === 'dark' || t === 'amoled') {
    set(neutralPal(t, ac.h, ac.s));
    root.style.setProperty('color-scheme', t === 'light' ? 'light' : 'dark');
    themeKeys.push('color-scheme');
    return;
  }
  const tp = trippyPal(TH.seed);
  set(tp.vars);
  root.style.setProperty('color-scheme', tp.dark ? 'dark' : 'light');
  themeKeys.push('color-scheme');
  if (!bg) {
    bg = document.createElement('div');
    bg.id = 'bg';
    bg.setAttribute('aria-hidden', 'true');
    document.body.prepend(bg);
  }
  applyAnim();
  bg.innerHTML = trippyBg(Number(TH.style), tp.hb, tp.dark, tp.j);
  applyAnim();
}
function applyAnim() {
  const bg = document.getElementById('bg');
  if (!bg) return;
  const am = Math.max(0, Math.min(100, Number(TH.anim) || 0));
  bg.className = `st${TH.style} ${am ? 'anim' : ''}${document.hidden ? ' paused' : ''}`;
  bg.style.setProperty('--spd', String(0.35 + (am / 100) * 2.4));
  bg.style.setProperty('--amt', String(0.5 + (am / 100) * 1.3));
}

function cacheTheme() {
  try {
    localStorage.setItem('pbm-theme', JSON.stringify(TH));
  } catch {
    /* ignore */
  }
}
let themePending = 0;
var themeRev = 0;
let themeQ = Promise.resolve();
function saveTheme(key, val) {
  themePending += 1;
  themeRev += 1;
  themeQ = themeQ
    .then(() => bsr(['settings', 'ui', key, String(val)]))
    .catch(() => {})
    .then(() => {
      themePending -= 1;
      cacheTheme();
    });
  return themeQ;
}
function loadThemeFromSettings(lns, rev) {
  if (rev !== themeRev) return; // a theme change was made while this answer was on its way: it is stale
  const g = (k) => {
    const l = lns.find((x) => x.startsWith(`K|${k}|`));
    return l ? l.split('|').slice(2).join('|') : null;
  };
  const th = g('THEME'),
    st = g('TRIPPY_STYLE'),
    sd = g('TRIPPY_SEED'),
    an = g('TRIPPY_ANIM');
  if (th == null || themePending > 0) return;
  TH.theme = th || 'system';
  TH.style = Number(st) || 1;
  TH.seed = sd || '';
  TH.anim = an == null ? 50 : Number(an) <= 1 && an !== '0' ? 50 : Number(an) || 0;
  TH.vari = Number(g('TRIPPY_VAR')) || 0;
  if (TH.theme === 'trippy' && !TH.seed) {
    TH.seed = newSeed();
    saveTheme('TRIPPY_SEED', TH.seed);
  }
  cacheTheme();
  applyTheme();
}
(() => {
  try {
    const c = JSON.parse(localStorage.getItem('pbm-theme') || 'null');
    if (c && c.theme) Object.assign(TH, c);
  } catch {
    /* ignore */
  }
  applyTheme();
  document.addEventListener('visibilitychange', () => {
    const b = document.getElementById('bg');
    if (b) b.classList.toggle('paused', document.hidden);
  });
})();

function appearanceHTML() {
  const sel = (id, opts, cur) =>
    `<select id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const tr = TH.theme === 'trippy';
  return `<section class="card"><h2>Appearance</h2>
    <div class="num-field sel-field"><label for="ap-theme"><div class="s-title">Theme</div><div class="s-sub">System follows your phone's light/dark setting and colours</div></label>${sel('ap-theme', THEMES, TH.theme)}</div>
    ${
      tr
        ? `<div class="num-field sel-field"><label for="ap-style"><div class="s-title">Style</div></label>${sel('ap-style', TRIPPY_STYLES, TH.style)}</div>
    <div class="range-row"><label for="ap-anim"><div class="s-title">Animation <span id="ap-anim-v">${TH.anim ? `${Math.round(TH.anim)}%` : 'Off'}</span></div></label><input type="range" id="ap-anim" min="0" max="100" step="5" value="${TH.anim}"></div>
    <div class="btn-row"><button class="btn tonal" data-act="shuffle">Shuffle colours</button><span class="muted" id="ap-var">Variety ${TH.vari}%</span></div>`
        : ''
    }
  </section>`;
}
