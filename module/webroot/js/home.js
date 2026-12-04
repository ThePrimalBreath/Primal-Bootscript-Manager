/* home.js
   Home page: script list, drag reorder, status cards. */
'use strict';
function sortedStage(id) {
  return S.scripts
    .filter((s) => s.stage === id && (S.showHidden || !s.hidden))
    .sort((a, b) => a.prio - b.prio || a.id.localeCompare(b.id));
}

function rowSub(s) {
  if (s.state === 'disabled') return s.reason === 'guard' ? 'Disabled by the bootloop guard' : 'Disabled';
  if (s.state === 'pending') return "Hasn't run yet this boot";
  const t = s.end && fmtClock(s.end) ? ` · ${fmtClock(s.end)}` : '';
  const r = s.runs > 1 ? ` · ran ${s.runs} times this boot` : '';
  return `${s.detail || ''}${t}${r}`.trim();
}

const CHECK_TAG = { exit: 'Exit code only', verify: 'Own check' };
function rowTags(s) {
  const t = [];
  if (s.bg) t.push('Background');
  if (s.timeout) t.push(`${s.timeout}s limit`);
  if (s.retries) t.push(`${s.retries} ${s.retries === 1 ? 'retry' : 'retries'}`);
  if (CHECK_TAG[s.check]) t.push(CHECK_TAG[s.check]);
  return t.length ? `<div class="tags">${t.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : '';
}

// n = place in the run order (1, 2, 3 ...); 0 for a disabled script, which does not run.
function rowHTML(s, n) {
  return `<div class="row s-${s.state}" data-id="${esc(s.id)}">
    <button class="drag" aria-label="Drag to reorder ${esc(s.name)}">${icon('drag')}</button>
    <span class="order" title="Run order within this box">${n ? n : '–'}</span>
    <div class="row-main" data-act="open" data-id="${esc(s.id)}">
      <div class="row-title">${esc(s.name)}</div>
      <div class="row-sub">${esc(rowSub(s))}</div>
      ${rowTags(s)}${s.hidden ? '<div class="tags"><span class="tag">Hidden</span></div>' : ''}
    </div>
    <span class="chip c-${s.state}">${icon(STATE_ICON[s.state] || 'schedule')}${STATE_LABEL[s.state] || s.state}</span>
  </div>`;
}

function numberedRows(list) {
  let n = 0;
  return list.map((s) => rowHTML(s, s.enabled ? (n += 1) : 0)).join('');
}

function foundRowHTML(f, i) {
  const bits = [f.kind === 'binary' ? 'Program, not a script' : 'Not managed by PBSM'];
  if (!f.exec) bits.push('not executable');
  if (f.size) bits.push(fmtSize(f.size));
  return `<div class="row found" data-act="found-open" data-i="${i}">
    <div class="row-main"><div class="row-title">${esc(f.name)}</div><div class="row-sub">${esc(bits.join(' · '))}</div>
    ${f.hidden ? '<div class="tags"><span class="tag">Hidden</span></div>' : ''}</div>
    <span class="chip c-found">Not managed</span></div>`;
}

function foundList(stageId) {
  return S.found.map((f, i) => [f, i]).filter(([f]) => f.stage === stageId && (S.showHidden || !f.hidden));
}

/* the super-early box and stage choice stay out of sight unless it is switched on in Settings or something already lives there */
function earlyVisible() {
  return S.showEarly || S.scripts.some((x) => x.stage === 'early') || S.found.some((x) => x.stage === 'early');
}
const visibleStages = (keep) => STAGES.filter((x) => x.id !== 'early' || earlyVisible() || keep === 'early');

function boxHTML(stage) {
  const list = sortedStage(stage.id);
  const fl = foundList(stage.id);
  return `<section class="box" data-stage="${stage.id}">
    <div class="box-head">
      <button class="btn-add box-plus" data-act="box-add" data-stage="${stage.id}" aria-label="Add a script to ${esc(stage.title)}">${icon('add')}</button>
      <div class="box-titles"><div class="box-title">${esc(stage.title)}</div><div class="box-sub">${esc(stage.sub)}</div></div>
      <div class="count" aria-label="${list.length} scripts">${list.length}</div>
    </div>
    <div class="list" data-list="${stage.id}">${list.length ? numberedRows(list) : `<div class="empty">Nothing in here yet<small>Tap + to add one</small></div>`}</div>
    ${fl.length ? `<div class="found-head">Found on phone</div><div class="list found-list">${fl.map(([f, i]) => foundRowHTML(f, i)).join('')}</div>` : ''}
  </section>`;
}

const ABOUT_ROWS = [
  ['root', 'Root'],
  ['kernel', 'Kernel'],
  ['os', 'OS'],
  ['device', 'Device'],
  ['android', 'Android'],
  ['data', 'Data folder'],
];
const SCOPE_TEXT = { 0: 'super-early', 1: 'super-early and standard', 2: 'all' };
function guardBannerHTML() {
  const g = S.guard;
  if (!g) return '';
  const who = g.suspect
    ? ` The script that was running when it stopped: <b style="display:inline">${esc(g.suspect)}</b>.`
    : '';
  const names = g.names ? ` (${esc(g.names)})` : '';
  let what, btns;
  if (g.action === '0') {
    what = `Safe mode is on: ${SCOPE_TEXT[g.scope] || 'all'} scripts are skipped${names} until you resume them.`;
    btns = '<button class="btn outlined" data-act="guard-dismiss">Resume scripts</button>';
  } else {
    what = `${g.action === '1' ? 'That script was' : 'Scripts were'} switched off${names}.`;
    btns =
      '<button class="btn outlined" data-act="guard-reenable">Switch them back on</button><button class="btn text" data-act="guard-dismiss">Keep them off</button>';
  }
  return `<div class="banner err"><div class="b-body"><b>Bootloop guard tripped</b>
    Your phone did not finish booting ${esc(g.attempts)} time${g.attempts === '1' ? '' : 's'} in a row.${who} ${what}
    <div class="btn-row">${btns}</div></div></div>`;
}

function homeHTML() {
  const sc = S.scripts;
  const count = (st) => sc.filter((s) => s.state === st).length;
  const chip = (st, n) =>
    n ? `<span class="chip c-${st}">${icon(STATE_ICON[st])}${n} ${STATE_LABEL[st].toLowerCase()}</span>` : '';
  const failed = sc.filter((s) => s.state === 'error');
  const hasBoot = !!S.info.bootStart;
  let banners = '';

  if (S.loadError) {
    const fatal = S.loadError.fatal;
    const msg =
      fatal === 'NO_KSU'
        ? 'This page needs a root manager that provides the KernelSU WebUI API (KernelSU Next, or WebUI X on Magisk). Open it from the module there.'
        : fatal === 'TIMEOUT'
          ? 'Commands are not answering. In WebUI X, enable the advanced/KernelSU API for this module, then reopen it.'
          : `Could not run the module's backend. If you just installed or updated it, reboot first.\n${(S.loadError.err || S.loadError.out || '').slice(0, 200)}`;
    banners += `<div class="banner err"><div class="b-body"><b>Can't reach the module</b>${esc(msg).replace(/\n/g, '<br>')}
      <div class="btn-row"><button class="btn outlined" data-act="reload">Try again</button></div></div></div>`;
  }
  if (S.info.paused)
    banners += `<div class="banner warn"><div class="b-body"><b>All scripts are paused</b>Nothing runs at boot until you tap Enable all scripts in Settings.</div></div>`;
  if (S.info.module && S.info.module !== 'ok')
    banners += `<div class="banner warn"><div class="b-body"><b>This module is ${S.info.module === 'remove' ? 'set to be removed' : 'switched off'} in your root manager</b>No script runs at the next boot${S.info.module === 'remove' ? ' because the module is removed' : ' until you switch the module back on'}.</div></div>`;
  banners += guardBannerHTML();
  if (failed.length && failedKey(failed) !== fdis) {
    banners += `<div class="banner err" data-swipe="${esc(failedKey(failed))}"><div class="b-body"><b>${failed.length} script${failed.length > 1 ? 's' : ''} failed on the last boot</b>
      ${esc(failed.map((f) => f.name).join(', '))}
      <div class="btn-row"><button class="btn outlined" data-act="view-failed" data-id="${esc(failed[0].id)}">View log${failed.length > 1 ? ' of the first' : ''}</button></div></div></div>`;
  }

  return `
  <header class="topbar">
    <button class="btn-gear" data-act="power" aria-label="Power menu">${icon('power')}</button>
    <h1>Primal Bootscript Manager</h1>
    <button class="btn-gear" data-act="settings" aria-label="Settings">${icon('gear')}</button>
  </header>
  <div class="wrap">
    <section class="card summary">
      <div class="last">${hasBoot ? `Last boot: ${esc(fmtDateTime(S.info.bootStart))}` : 'No boot recorded yet. Reboot to start running your scripts.'}</div>
      <div class="chips">
        ${chip('ok', count('ok'))}${chip('warn', count('warn'))}${chip('error', count('error'))}${chip('running', count('running'))}${chip('ran', count('ran'))}${chip('skipped', count('skipped'))}${chip('pending', count('pending'))}${chip('disabled', count('disabled'))}
        ${sc.length ? '' : '<span class="chip">No scripts yet</span>'}
      </div>
      <div class="btn-row">
        <button class="btn tonal" data-act="logs">${icon('logs')}Logs</button>
        <button class="btn outlined" data-act="recheck">${icon('refresh')}Re-check</button>
        <button class="btn outlined" data-act="found-refresh">${icon('refresh')}Scan phone</button>
      </div>
    </section>
    ${banners}
    ${visibleStages().map(boxHTML).join('')}
  </div>`;
}

/* the "failed on the last boot" bar can be swiped away; it comes back when the failures change (next boot) */
let fdis = '';
try {
  fdis = localStorage.getItem('pbm-fdis') || '';
} catch {
  /* ignore */
}
function failedKey(failed) {
  return `${S.info.bootStart}|${failed.map((f) => f.id).join(',')}`;
}
(() => {
  let el = null,
    x0 = 0,
    dx = 0,
    pid = null;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('.banner[data-swipe]');
    if (!b || e.target.closest('button')) return;
    el = b;
    x0 = e.clientX;
    dx = 0;
    pid = e.pointerId;
    b.style.transition = 'none';
  });
  document.addEventListener('pointermove', (e) => {
    if (!el || e.pointerId !== pid) return;
    dx = e.clientX - x0;
    el.style.transform = `translateX(${dx}px)`;
    el.style.opacity = String(Math.max(0.15, 1 - Math.abs(dx) / 260));
  });
  const end = (e) => {
    if (!el || e.pointerId !== pid) return;
    const b = el;
    el = null;
    b.style.transition = '';
    if (Math.abs(dx) > 80) {
      b.style.transform = `translateX(${dx > 0 ? '110%' : '-110%'})`;
      b.style.opacity = '0';
      const k = b.getAttribute('data-swipe');
      setTimeout(() => {
        fdis = k;
        try {
          localStorage.setItem('pbm-fdis', k);
        } catch {
          /* ignore */
        }
        b.remove();
        toast('Dismissed. It comes back if scripts fail again.');
      }, 200);
    } else {
      b.style.transform = '';
      b.style.opacity = '';
    }
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
})();

function renderHome(keepScroll) {
  const y = window.scrollY;
  app.innerHTML = homeHTML();
  if (keepScroll) window.scrollTo(0, y);
  if (!keepScroll && (!S.loaded || S.homeDirty || Date.now() - (S.homeStamp || 0) > 15000)) {
    loadHome().then((changed) => {
      if (changed && cur().view === 'home' && !S.dragging) renderHome(true);
    });
  }
}

async function refreshHomeIfVisible() {
  const changed = await loadHome();
  if (changed && cur().view === 'home' && !S.dragging) renderHome(true);
}

/* ---- drag to reorder ---- */
let drag = null;
function renumber(list) {
  let n = 0;
  $$('.row', list).forEach((r) => {
    const o = $('.order', r);
    if (o) o.textContent = r.classList.contains('s-disabled') ? '–' : String((n += 1));
  });
}
document.addEventListener('pointerdown', (e) => {
  const h = e.target.closest && e.target.closest('.drag');
  if (!h) return;
  const row = h.closest('.row');
  const list = row && row.parentElement;
  if (!list || !list.dataset.list) return;
  e.preventDefault();
  try {
    h.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  drag = { row, list, pid: e.pointerId, moved: false, stage: list.dataset.list };
  S.dragging = true;
  row.classList.add('dragging');
});
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pid) return;
  const { row, list } = drag;
  const y = e.clientY;
  const others = $$('.row', list).filter((r) => r !== row);
  let target = null;
  for (const r of others) {
    const b = r.getBoundingClientRect();
    if (y < b.top + b.height / 2) {
      target = r;
      break;
    }
  }
  if (row.nextElementSibling !== target) {
    list.insertBefore(row, target);
    drag.moved = true;
    renumber(list);
  }
  if (y < 80) window.scrollBy(0, -14);
  else if (y > window.innerHeight - 80) window.scrollBy(0, 14);
});
async function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.pid)) return;
  const d = drag;
  drag = null;
  d.row.classList.remove('dragging');
  if (d.moved) {
    const ids = $$('.row', d.list).map((r) => r.dataset.id);
    const r = await bsr(['order', d.stage, ids.join(',')]);
    toast(r.ok ? 'Order saved' : 'Could not save the order');
    S.dragging = false;
    await refreshHomeIfVisible();
  } else S.dragging = false;
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
