/* menus.js
   Power menu, enable/disable all, popup menus. */
'use strict';
async function powerMenu() {
  const r = await bsr(['power', 'list']);
  const modes = lines(r.out)
    .filter((l) => l.startsWith('M|'))
    .map((l) => {
      const f = l.split('|');
      return { id: f[1], label: f[2], detail: f.slice(3).join('|') };
    });
  if (!modes.length) {
    toast('Could not read the reboot modes');
    return;
  }
  const v = await dialog({
    title: 'Power',
    actions: [
      ...modes.map((m) => ({ label: m.label, value: m.id, kind: 'tonal wide', pos: 'above' })),
      { label: 'Cancel', value: null },
    ],
  });
  if (!v) return;
  const m = modes.find((x) => x.id === v);
  const ok = await confirmDialog(`${m.label}?`, '', 'Yes', v === 'edl' || v === 'bootloader');
  if (!ok) return;
  const g = await bsr(['power', 'do', v]);
  toast(
    g.out.startsWith('OK')
      ? 'Restarting…'
      : `Could not restart: ${(g.out.split('|')[1] || g.err || 'failed').trim().slice(0, 80)}`,
    5000
  );
}

async function disableAll() {
  const ok = await confirmDialog(
    'Disable all scripts?',
    'Nothing runs at boot until you tap Enable all scripts. Each script keeps its own on/off setting.',
    'Yes, disable all',
    true
  );
  if (!ok) return;
  const done = await did('pause your scripts', ['all', 'disable']);
  await loadHome();
  if (done) toast('All scripts are paused');
}
async function enableAll() {
  const r = await bsr(['all', 'state']);
  const f = (lines(r.out).find((l) => l.startsWith('A|')) || 'A|0|0|0').split('|');
  const paused = f[1] === '1',
    manual = Number(f[2]) || 0;
  let mode = 'keep';
  if (manual > 0) {
    const v = await dialog({
      title: 'Enable all scripts',
      body: `${manual} script${manual > 1 ? 's were' : ' was'} switched off by hand.\n\nEnable all of them too, or leave those off? Enabling them clears their "switched off by hand" mark, until you switch them off again.`,
      actions: [
        { label: 'All', value: 'all', kind: 'filled', pos: 'above' },
        { label: 'All except the ones I switched off', value: 'keep', kind: 'tonal wide', pos: 'above' },
        { label: 'Cancel', value: null },
      ],
    });
    if (!v) return;
    mode = v;
  } else if (!paused) {
    toast('Everything is already on');
    return;
  }
  const done = await did('switch your scripts on', ['all', 'enable', mode]);
  await loadHome();
  if (done) toast('Scripts are on again');
}

async function rowMenu(id) {
  const sc = S.scripts.find((x) => x.id === id);
  if (!sc) return;
  const v = await dialog({
    title: sc.name,
    actions: [
      { label: 'Edit', value: 'edit', kind: 'tonal wide', pos: 'above' },
      { label: 'Run now', value: 'run', kind: 'tonal wide', pos: 'above' },
      { label: 'Duplicate', value: 'dup', kind: 'tonal wide', pos: 'above' },
      { label: 'Export script', value: 'exp', kind: 'tonal wide', pos: 'above' },
      { label: sc.enabled ? 'Disable' : 'Enable', value: 'toggle', kind: 'tonal wide', pos: 'above' },
      { label: 'Delete', value: 'del', kind: 'danger wide', pos: 'above' },
      { label: 'Cancel', value: null },
    ],
  });
  if (v === 'edit') openEdit(id);
  else if (v === 'run') {
    toast(`Running ${sc.name}…`, 20000);
    const r = await bsr(['run', id], 330000);
    const l = lines(r.out).find((x) => x.startsWith('R|'));
    const ff = l ? l.split('|') : [];
    await loadHome();
    renderHome(true);
    toast(
      l
        ? `${sc.name}: ${STATE_LABEL[ff[1]] || ff[1]}. ${dec(ff[3] || '')
            .trim()
            .slice(0, 80)}`
        : 'The run did not report a result',
      6000
    );
  } else if (v === 'exp') {
    await exportScript(id);
  } else if (v === 'dup') {
    const r = await bsr(['duplicate', id]);
    await loadHome();
    renderHome(true);
    toast(r.out.startsWith('OK') ? 'Duplicated. The copy is switched off.' : 'Could not duplicate it');
  } else if (v === 'toggle') {
    await did(sc.enabled ? 'disable it' : 'enable it', ['toggle', id, sc.enabled ? '0' : '1']);
    await loadHome();
    renderHome(true);
  } else if (v === 'del') {
    if (!(await did('delete it', ['delete', id]))) return;
    await loadTrash();
    const t = S.trash
      .filter((x) => x.kind === 'managed')
      .sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)))[0];
    await loadHome();
    renderHome(true);
    if (t)
      toastUndo(`Deleted ${sc.name}`, async () => {
        const ok = await did('restore it', ['trash', 'restore', t.id]);
        await loadHome();
        renderHome(true);
        if (ok) toast('Restored');
      });
    else toast('Deleted');
  }
}

async function bkMenu(name) {
  const v = await dialog({
    title: name,
    actions: [
      { label: 'Restore', value: 'restore', kind: 'tonal wide', pos: 'above' },
      { label: 'Selective restore', value: 'sel', kind: 'tonal wide', pos: 'above' },
      { label: 'Rename', value: 'ren', kind: 'tonal wide', pos: 'above' },
      { label: 'Delete', value: 'del', kind: 'danger wide', pos: 'above' },
      { label: 'Cancel', value: null },
    ],
  });
  if (!v) return;
  if (v === 'restore' || v === 'sel') {
    const r = await bsr(['backup', 'read', name]);
    if (!r.out || r.out.startsWith('ERR')) {
      toast('Could not read that backup');
      return;
    }
    await restoreFlow(dec(lines(r.out)[0] || ''), v === 'sel');
  } else if (v === 'ren') {
    const PRE = 'primal-bootscript-manager-backup-';
    const base = name.replace(/\.json$/, '');
    MI = base.startsWith(PRE) ? base.slice(PRE.length) : base;
    const ok = await dialog({
      title: 'Rename backup',
      html: `<div class="rename-box"><div class="muted" style="font-size:12px">${esc(PRE)}</div><input type="text" id="m-in" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(MI)}" maxlength="60"><div class="muted" style="font-size:12px">.json</div></div>`,
      actions: [
        { label: 'Cancel', value: false },
        { label: 'Rename', value: true, kind: 'filled' },
      ],
    });
    if (!ok) return;
    const part = MI.replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/\.{2,}/g, '.')
      .replace(/^[.-]+|[.-]+$/g, '');
    if (!part) {
      toast('Use letters, numbers, dots, dashes or underscores');
      return;
    }
    const nn = `${PRE}${part}.json`;
    if (nn === name) return;
    const r = await bsr(['backup', 'rename', name, nn]);
    toast(r.out.startsWith('OK') ? 'Renamed' : `Could not rename: ${(r.out.split('|')[1] || 'error').slice(0, 80)}`);
    await loadSettings();
    if (cur().view === 'settings') renderSettings();
  } else if (v === 'del') {
    if (
      !(await confirmDialog(
        'Delete this backup?',
        `${name} will be deleted for good. It does not go to the trash.`,
        'Delete',
        true
      ))
    )
      return;
    const r = await bsr(['backup', 'delete', name]);
    toast(r.out.startsWith('OK') ? 'Deleted' : 'Could not delete it');
    await loadSettings();
    if (cur().view === 'settings') renderSettings();
  }
}

(() => {
  let timer = 0,
    sx = 0,
    sy = 0,
    fired = 0;
  const clear = () => {
    clearTimeout(timer);
    timer = 0;
  };
  document.addEventListener('pointerdown', (e) => {
    const row = e.target.closest && e.target.closest('.row[data-id]');
    const bk = e.target.closest && e.target.closest('[data-bk],[data-snap]');
    if (bk && cur().view === 'settings') {
      sx = e.clientX;
      sy = e.clientY;
      timer = setTimeout(() => {
        fired = Date.now();
        if (navigator.vibrate) {
          try {
            navigator.vibrate(15);
          } catch {
            /* ignore */
          }
        }
        if (bk.dataset.snap) snapMenu(bk.dataset.snap);
        else bkMenu(bk.dataset.bk);
      }, 500);
      return;
    }
    if (!row || e.target.closest('.drag') || cur().view !== 'home') return;
    sx = e.clientX;
    sy = e.clientY;
    timer = setTimeout(() => {
      fired = Date.now();
      if (navigator.vibrate) {
        try {
          navigator.vibrate(15);
        } catch {
          /* ignore */
        }
      }
      rowMenu(row.dataset.id);
    }, 500);
  });
  document.addEventListener('pointermove', (e) => {
    if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clear();
  });
  ['pointerup', 'pointercancel', 'scroll'].forEach((ev) => document.addEventListener(ev, clear, true));
  document.addEventListener(
    'click',
    (e) => {
      if (Date.now() - fired < 700) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true
  );
  document.addEventListener('contextmenu', (e) => {
    const row = e.target.closest && e.target.closest('.row[data-id]');
    const bk = e.target.closest && e.target.closest('[data-bk],[data-snap]');
    if (bk && cur().view === 'settings') {
      e.preventDefault();
      clear();
      if (Date.now() - fired > 700) {
        if (bk.dataset.snap) snapMenu(bk.dataset.snap);
        else bkMenu(bk.dataset.bk);
      }
      return;
    }
    if (row && cur().view === 'home') {
      e.preventDefault();
      clear();
      if (Date.now() - fired > 700) rowMenu(row.dataset.id);
    }
  });
})();
