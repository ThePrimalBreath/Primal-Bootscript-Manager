/* updates.js
   Update check: compares the installed version with the newest one on GitHub.
   Nothing here runs until the button in Settings is tapped. */
'use strict';
const UPDATE_FEED =
  'https://raw.githubusercontent.com/ThePrimalBreath/Primal-Bootscript-Manager/main/module/update.json';
const CHANGELOG_URL = 'https://raw.githubusercontent.com/ThePrimalBreath/Primal-Bootscript-Manager/main/CHANGELOG.md';
const RELEASES_URL = 'https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases/latest'; // same as in bin/pbsr
const plainV = (v) => String(v || '').replace(/^v/i, '');

async function getText(url, timeoutMs = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(timer);
  }
}

// The changelog entries after the installed version, up to the offered one: [{ v, lines }]
function newsBetween(md, installed, latest) {
  return String(md)
    .slice(0, 100000) // a phone could freeze on a huge file
    .replace(/\r/g, '')
    .replace(/\n[ \t]+(?![-*\s])/g, ' ') // a wrapped line belongs to the one above
    .split(/^## /m)
    .slice(1)
    .map((part) => ({ v: (/^\[?v?(\d[\w.-]*)/i.exec(part) || [])[1], lines: part.split('\n').slice(1) }))
    .filter((e) => e.v && verCmp(e.v, installed) > 0 && verCmp(e.v, latest) <= 0);
}
function newsHTML(news) {
  const plain = (s) => esc(s.replace(/\[([^[\]]*)\]\([^)]*\)/g, '$1').replace(/`|\*\*/g, ''));
  return news
    .map((e) => {
      const items = e.lines
        .map((l) => l.trim())
        .filter((l) => l && !/^\[[^\]]+\]:/.test(l))
        .slice(0, 60)
        .map((l) => {
          if (l.startsWith('### ')) return `<div class="up-h">${plain(l.slice(4))}</div>`;
          return `<div class="${/^[-*] /.test(l) ? 'up-li' : 'up-p'}">${plain(l.replace(/^[-*] /, ''))}</div>`;
        });
      return `<div class="sub-h">New in ${esc(e.v)}</div>${items.join('')}`;
    })
    .join('');
}

function updateInner() {
  const u = S.update || { kind: 'idle' };
  const mine = esc(plainV(u.mine || S.info.version) || '…');
  const chip = (state, ic, text) => `<div class="chips"><span class="chip c-${state}">${icon(ic)}${text}</span></div>`;
  // root managers hide their Update button while another version waits for a reboot
  const how = u.waits
    ? `Version ${esc(u.waits)} is already waiting for a reboot, so reboot first and then update.`
    : 'To install it, tap Update on this module in your root manager, or download the zip and flash it.';
  const status = {
    idle: `<p class="muted">You have version ${mine}. This contacts GitHub only when you tap the button.</p>`,
    busy: `<p class="muted">You have version ${mine}. Asking GitHub for the newest one.</p>`,
    latest: `${chip('ok', 'check', 'Up to date')}<p class="muted">You have version ${mine}, the newest one.</p>`,
    reboot: `${chip('warn', 'schedule', 'Reboot needed')}<p class="muted">Version ${esc(u.next)} is installed and starts after a reboot. Until then you are using ${mine}.</p>`,
    new: `${chip('warn', 'down', 'Update available')}<p class="muted">Version ${esc(u.next)} is out. You have ${mine}. ${how} Your scripts and settings are kept.</p>${newsHTML(u.news || [])}`,
    error: `${chip('error', 'error', 'Could not check')}<p class="muted">${esc(u.why)}</p>`,
  }[u.kind];
  const isNew = u.kind === 'new';
  const busy = u.kind === 'busy';
  const label = busy
    ? '<span class="spinner"></span>Checking'
    : u.kind === 'idle'
      ? 'Check for updates'
      : 'Check again';
  const check = `<button class="btn ${isNew ? 'outlined' : 'filled'}" data-act="update-check" ${busy ? 'disabled' : ''}>${label}</button>`;
  const page = `<button class="btn ${isNew ? 'filled' : 'outlined'}" data-act="update-open">Open download page</button>`;
  return `<h2>Updates</h2>${status}
    <div class="btn-row up-btns">${isNew ? page + check : u.kind === 'error' ? check + page : check}</div>`;
}
function paintUpdate() {
  const card = $('#update-card');
  if (!card || cur().view !== 'settings') return;
  const focused = card.contains(document.activeElement) || S.updateFocus;
  card.innerHTML = updateInner();
  // the tapped button was replaced: keep keyboard and screen reader users in place
  const b = $('[data-act="update-check"]', card);
  S.updateFocus = focused && b.disabled;
  if (focused && !b.disabled && !dialogBack && document.activeElement === document.body)
    b.focus({ preventScroll: true });
}

async function checkUpdate() {
  if (S.update && S.update.kind === 'busy') return;
  const show = (u) => {
    S.update = u;
    paintUpdate();
  };
  show({ kind: 'busy' });
  const found = await findUpdate().catch(() => ({ kind: 'error', why: BAD_ANSWER }));
  show(found);
  if (found.kind !== 'new') return;
  // the notes are a bonus: the update is offered before they arrive, and without them if they never do
  const md = await getText(CHANGELOG_URL).catch(() => '');
  if (S.update === found) show({ ...found, news: newsBetween(md, found.mine, found.next) });
}

const BAD_ANSWER = 'GitHub did not send a usable answer. Try again later.';
async function findUpdate() {
  // U|installed code|running version|code waiting for a reboot|its version
  const f = (await bsr(['update', 'info'])).out.trim().split('|');
  const code = Number(f[1]);
  const mine = plainV(f[2]);
  if (f[0] !== 'U' || !(code > 0))
    return { kind: 'error', why: 'The installed version could not be read. Reboot, then try again.' };
  let text;
  try {
    text = await getText(UPDATE_FEED);
  } catch (e) {
    if (/^HTTP /.test(e.message)) throw e;
    return {
      kind: 'error',
      mine,
      why: 'GitHub could not be reached. Check your internet connection, then try again.',
    };
  }
  const { version, versionCode } = JSON.parse(text);
  const next = typeof version === 'string' ? plainV(version) : '';
  if (!Number.isInteger(versionCode) || versionCode <= 0 || !/^\d[\w.-]{0,20}$/.test(next))
    return { kind: 'error', mine, why: BAD_ANSWER };
  const waiting = Number(f[3]) || 0;
  const waits = waiting > 0 && plainV(f[4]) !== mine ? plainV(f[4]) : ''; // installed, but starts after a reboot
  if (versionCode > (waiting || code)) return { kind: 'new', mine, next, waits };
  return waits ? { kind: 'reboot', mine, next: waits } : { kind: 'latest', mine };
}

async function openDownloadPage() {
  const r = await bsr(['update', 'open']);
  if (r.ok && r.out.startsWith('OK')) return;
  const v = await dialog({
    title: 'Could not open the browser',
    body: `Open this address yourself:\n${RELEASES_URL}`,
    actions: [
      { label: 'Close', value: null },
      { label: 'Copy address', value: 'copy', kind: 'filled' },
    ],
  });
  if (v === 'copy') copyText(RELEASES_URL);
}
