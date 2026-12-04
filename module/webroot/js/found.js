/* found.js
   "Found on phone" import page. */
'use strict';
const sevOf = (x) => ({ danger: 0, warn: 1, info: 2 })[x] ?? 3;
function parseFindings(out) {
  return lines(out)
    .filter((l) => l.startsWith('F|'))
    .map((l) => {
      const f = l.split('|');
      return { sev: f[1], line: Number(f[2]) || 0, code: f[3], msg: dec(f[4] || ''), fix: dec(f[5] || '') };
    })
    .sort((a, b) => sevOf(a.sev) - sevOf(b.sev) || a.line - b.line);
}
function findingsHTML(fl) {
  return `<div class="finds">${fl.map((x) => `<div class="find f-${esc(x.sev)}"><b>${x.sev === 'danger' ? 'Danger' : x.sev === 'warn' ? 'Warning' : 'Note'}${x.line ? ` · line ${x.line}` : ''}</b>${esc(x.msg)}${x.fix ? `<i>${esc(x.fix)}</i>` : ''}</div>`).join('')}</div>`;
}

async function viewFound(f) {
  const r = await bsr(['found', 'view', f.pathB64]);
  if (!r.out.startsWith('V|')) {
    toast(`Could not open it: ${(r.out.split('|')[1] || 'unreadable').trim()}`);
    return;
  }
  await dialog({
    title: f.name,
    html: `<pre class="code">${esc(dec(r.out.trim().slice(2)))}</pre>`,
    close: true,
    actions: [],
  });
}

async function importFound(f) {
  const c = await bsr(['found', 'check', f.pathB64], 60000);
  if (!c.out.startsWith('S|')) {
    toast(`Could not check it: ${(c.out.split('|')[1] || c.err || 'failed').trim().slice(0, 80)}`);
    return;
  }
  const fl = parseFindings(c.out);
  const blocked = fl.some((x) => x.code === 'binary' || x.code === 'toobig');
  const risky = fl.some((x) => x.sev === 'danger' || x.sev === 'warn');
  if (risky) {
    const danger = fl.some((x) => x.sev === 'danger');
    const acts = blocked
      ? [{ label: 'Close', value: false, kind: 'filled' }]
      : [
          { label: 'Cancel', value: false },
          { label: danger ? 'Import anyway' : 'Import', value: true, kind: danger ? 'danger-filled' : 'filled' },
        ];
    const go2 = await dialog({
      title: blocked ? "Can't import this" : danger ? 'This script looks risky' : 'Check before importing',
      body: blocked ? '' : 'PBSM checked the script and found:',
      html: findingsHTML(fl),
      actions: acts,
    });
    if (!go2 || blocked) return;
  }
  const sv = await dialog({
    title: 'Sign this script?',
    body: 'It comes from outside PBSM. A signature is a few comment lines at the end of the file (PBSM version, times and an ID) that let PBSM tell if it was changed elsewhere. The script runs the same either way.',
    actions: [
      { label: 'Cancel', value: null },
      { label: "Don't sign", value: 'no', kind: 'tonal' },
      { label: 'Sign', value: 'yes', kind: 'filled' },
    ],
  });
  if (sv == null) return;
  const r = await bsr(sv === 'no' ? ['found', 'import', f.pathB64, 'nosign'] : ['found', 'import', f.pathB64], 60000);
  if (!r.out.startsWith('OK|')) {
    await dialog({
      title: 'Not imported',
      body:
        (r.out.split('|')[1] || r.err || 'Something went wrong.').trim() + '\nThe original file was left as it was.',
      actions: [{ label: 'OK', value: true, kind: 'filled' }],
    });
    return;
  }
  await loadHome();
  renderHome(true);
  toast('Imported. PBSM manages it now.');
}

async function hideFound(f, flag) {
  const r = await bsr(['found', 'hide', f.pathB64, flag ? '1' : '0']);
  if (!r.out.startsWith('OK')) {
    toast(`Could not change it: ${(r.out.split('|')[1] || 'failed').trim().slice(0, 80)}`);
    return;
  }
  await loadFound(true);
  renderHome(true);
  toast(flag ? 'Hidden. It still runs as before.' : 'Visible again');
}

async function deleteFound(f) {
  const ok = await confirmDialog(
    'Delete this script?',
    `"${f.name}" will be removed from your phone, so it will not run at boot any more.\n\nA copy goes to the trash in Settings for ${S.settings.TRASH_DAYS || 7} days. You can restore it from there.`,
    'Delete',
    true
  );
  if (!ok) return;
  const r = await bsr(['found', 'delete', f.pathB64]);
  if (!r.out.startsWith('OK')) {
    toast(`Could not delete it: ${(r.out.split('|')[1] || 'failed').trim().slice(0, 80)}`);
    return;
  }
  await loadFound(true);
  renderHome(true);
  toast('Moved to the trash');
}

async function declineFound(f) {
  const canHide = f.kind !== 'binary';
  const v = await dialog({
    title: 'What would you like to do?',
    html: `<div class="d-body">${canHide ? `<p><b>${f.hidden ? 'Show' : 'Hide'}</b> ${f.hidden ? 'removes the # PBSM-HIDDEN marker from the file so it shows here again.' : 'adds a # PBSM-HIDDEN marker to the file. It keeps running exactly as it did, but it is not listed here unless Show hidden scripts is on in Settings.'}</p>` : ''}
      <p><b>Delete</b> removes it from the phone, so it stops running. A copy goes to the trash in Settings, and restoring it needs a safety check first.</p></div>`,
    actions: [
      { label: 'Cancel', value: 'cancel' },
      ...(canHide ? [{ label: f.hidden ? 'Show' : 'Hide', value: 'hide', kind: 'tonal' }] : []),
      { label: 'Delete', value: 'delete', kind: 'danger-filled' },
    ],
  });
  if (v === 'hide') await hideFound(f, !f.hidden);
  else if (v === 'delete') await deleteFound(f);
}

async function manageFound(f) {
  if (!f.readable) {
    toast('PBSM cannot read that file');
    return;
  }
  if (f.kind === 'binary') {
    const v = await dialog({
      title: 'Not a script',
      body: `"${f.name}" is a program, not a text script, so PBSM cannot manage it. It was left alone.`,
      actions: [
        { label: 'Close', value: 'x' },
        { label: 'Delete…', value: 'delete', kind: 'danger' },
      ],
    });
    if (v === 'delete') await deleteFound(f);
    return;
  }
  for (;;) {
    const v = await dialog({
      title: 'Manage this script?',
      close: true,
      body: `"${f.name}" is in the ${stageOf(f.stage).title} box but was not added through PBSM.\n\nManage this script with Primal Bootscript Manager?\n\n⚠️ Warning! Could cause compatibility issues with other apps!`,
      actions: [
        { label: 'View', value: 'view', kind: 'tonal wide', pos: 'above' },
        { label: 'No', value: 'no', kind: 'danger' },
        { label: 'Yes', value: 'yes', kind: 'filled' },
      ],
    });
    if (v === 'view') {
      await viewFound(f);
      continue;
    }
    if (v === 'yes') await importFound(f);
    else if (v === 'no') await declineFound(f);
    return;
  }
}

/* ---- trash ---- */
async function loadTrash() {
  const r = await bsr(['trash', 'list']);
  S.trash = lines(r.out)
    .filter((l) => l.startsWith('T|'))
    .map((l) => {
      const f = l.split('|');
      return { id: f[1], name: dec(f[2] || ''), stage: f[3], left: f[5], kind: f[6] };
    });
}
function trashHTML() {
  if (!S.trash.length) return '<div class="muted">The trash is empty.</div>';
  return (
    S.trash
      .map(
        (
          t
        ) => `<div class="list-item" style="background:var(--m-surface)"><div class="li-main"><div class="li-title">${esc(t.name)}</div>
    <div class="li-sub">${esc(stageOf(t.stage).title)}${t.kind === 'found' ? ' · from the boot folder' : ''}${t.left !== '' && t.left != null ? ` · ${esc(t.left)} day${t.left === '1' ? '' : 's'} left` : ''}</div></div>
    <button class="btn tonal" data-act="trash-restore" data-id="${esc(t.id)}">Restore</button>
    <button class="btn danger" data-act="trash-delete" data-id="${esc(t.id)}" aria-label="Delete forever">${icon('del')}</button></div>`
      )
      .join('') +
    '<div class="btn-row" style="margin-top:8px"><button class="btn outlined" data-act="trash-empty">Empty trash</button></div>'
  );
}
async function trashRestore(id) {
  const t = S.trash.find((x) => x.id === id);
  if (!t) return;
  let confirmed = '';
  if (t.kind === 'found') {
    const p = await bsr(['trash', 'peek', id], 60000);
    const f = p.out.trim().split('|');
    if (f[0] !== 'P') {
      toast('Could not check it');
      return;
    }
    const danger = Number(f[3]) || 0;
    const v = await dialog({
      title: 'Put it back on the phone?',
      close: true,
      body: `"${t.name}" goes back into its boot folder and will run as root at the next boot.${danger ? `\n\nThe safety check found ${danger} dangerous thing${danger > 1 ? 's' : ''} in it. Look at the code first.` : '\n\nThe safety check found nothing dangerous. You can still look at the code first.'}`,
      actions: [
        { label: 'View', value: 'view', kind: 'tonal wide', pos: 'above' },
        { label: 'Cancel', value: false },
        { label: 'Restore', value: true, kind: danger ? 'danger-filled' : 'filled' },
      ],
    });
    if (v === 'view') {
      await dialog({
        title: t.name,
        html: `<pre class="code">${esc(dec(f[4] || ''))}</pre>`,
        close: true,
        actions: [],
      });
      return trashRestore(id);
    }
    if (!v) return;
    confirmed = 'confirmed';
  }
  const r = await bsr(confirmed ? ['trash', 'restore', id, confirmed] : ['trash', 'restore', id]);
  if (!r.out.startsWith('OK')) {
    toast(`Could not restore: ${(r.out.split('|')[1] || 'failed').trim().slice(0, 80)}`);
    return;
  }
  await loadTrash();
  await loadHome();
  if (cur().view === 'settings') renderSettings();
  toast('Restored');
}
