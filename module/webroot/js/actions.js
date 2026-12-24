/* actions.js
   Click / input handlers (data-act dispatch). */
'use strict';
const actions = {
  settings: () => go('settings'),
  logs: () => go('logs'),
  back: () => back(),
  reload: async () => {
    await loadHome();
    renderHome(true);
  },
  open: (el) => openEdit(el.dataset.id),
  'found-open': (el) => {
    const f = S.found[Number(el.dataset.i)];
    if (f) manageFound(f);
  },
  'found-refresh': async (el) => {
    el.disabled = true;
    await loadFound(true);
    renderHome(true);
    toast(
      S.found.length
        ? `Found ${S.found.length} script${S.found.length > 1 ? 's' : ''} outside PBSM`
        : 'No scripts outside PBSM found'
    );
  },
  'trash-restore': (el) => trashRestore(el.dataset.id),
  'snap-restore': (el) => snapRestore(el.dataset.n),
  'trash-delete': async (el) => {
    if (!(await confirmDialog('Delete forever?', 'This copy cannot be brought back.', 'Delete', true))) return;
    const ok = await did('delete it', ['trash', 'delete', el.dataset.id]);
    await loadTrash();
    renderSettings();
    if (ok) toast('Deleted');
  },
  'trash-empty': async () => {
    if (!(await confirmDialog('Empty the trash?', 'Every copy in it is deleted for good.', 'Empty', true))) return;
    const ok = await did('empty the trash', ['trash', 'empty']);
    await loadTrash();
    renderSettings();
    if (ok) toast('Trash emptied');
  },
  recheck: async (el) => {
    el.disabled = true;
    await bsr(['verify'], 60000);
    await loadHome();
    renderHome(true);
    toast('Checked every script that ran this boot');
  },
  'view-failed': (el) => openLog('script', `${el.dataset.id}.log`),
  check: (el) => {
    readEditFields();
    S.edit.check = el.dataset.check;
    S.edit.dirty = true;
    updateSaveBtn();
    refreshOptions();
  },
  'guard-reenable': async () => {
    const ok =
      (await did('switch them back on', ['guard', 'reenable'])) && (await did('reset the guard', ['guard', 'clear']));
    await loadHome();
    if (cur().view === 'settings') {
      await loadSettings();
      renderSettings();
    } else renderHome(true);
    if (ok) toast('Scripts switched back on');
  },
  'guard-dismiss': async () => {
    const ok = await did('reset the guard', ['guard', 'clear']);
    await loadHome();
    if (cur().view === 'settings') {
      await loadSettings();
      renderSettings();
    } else renderHome(true);
    if (ok) toast('Guard dismissed');
  },
  stage: async (el) => {
    readEditFields();
    const e = S.edit,
      id = el.dataset.stage;
    if (id === e.stage) return;
    if (id === 'early' && !e.ack && !S.hideEarly) {
      if (!(await earlyWarning())) return;
    }
    e.ack = id === 'early';
    e.stage = id;
    e.dirty = true;
    e.pickOpen = false;
    updateSaveBtn();
    paintStage();
    $('#hint').innerHTML = hintHTML();
    refreshOptions();
  },
  'stage-change': () => {
    readEditFields();
    S.edit.pickOpen = !S.edit.pickOpen;
    paintStage();
  },
  power: () => powerMenu(),
  shuffle: () => {
    TH.vari = Math.min(100, TH.vari + 10);
    TH.seed = shuffleSeed(TH.seed, TH.vari);
    applyTheme();
    saveTheme('TRIPPY_SEED', TH.seed);
    saveTheme('TRIPPY_VAR', TH.vari);
    const v = $('#ap-var');
    if (v) v.textContent = `Variety ${TH.vari}%`;
  },
  'disable-all': () => disableAll(),
  'enable-all': () => enableAll(),
  'box-add': (el) => openEdit(null, el.dataset.stage),
  'use-post': () => {
    readEditFields();
    S.edit.stage = 'post';
    S.edit.ack = false;
    S.edit.dirty = true;
    updateSaveBtn();
    paintStage();
    $('#hint').innerHTML = hintHTML();
    refreshOptions();
  },
  save: async (el) => {
    el.disabled = true;
    const ok = await saveScript();
    if (!ok) {
      el.disabled = false;
      return;
    }
    toast('Saved');
    const y = window.scrollY;
    renderEdit();
    window.scrollTo(0, y);
    loadHome();
  },
  'cmd-add': () => {
    readEditFields();
    const e = S.edit;
    e.cmds.push('');
    e.dirty = true;
    updateSaveBtn();
    paintCmds(e.cmds.length - 1);
  },
  'cmd-menu': async (el) => {
    readEditFields();
    const e = S.edit,
      i = Number(el.dataset.i);
    const v = await dialog({
      title: `Command ${i + 1}`,
      html: `<pre class="act-out" style="max-height:140px">${esc((e.cmds[i] || '(empty)').slice(0, 400))}</pre>`,
      actions: [
        { label: 'Cancel', value: null },
        { label: 'Copy row', value: 'dup', kind: 'tonal' },
        { label: 'Remove', value: 'del', kind: 'danger-filled' },
      ],
    });
    if (v === 'dup') {
      e.cmds.splice(i + 1, 0, e.cmds[i]);
      e.body = joinCommands(e.cmds);
      e.dirty = true;
      updateSaveBtn();
      paintCmds(i + 1);
    } else if (v === 'del') {
      const old = e.cmds.slice();
      if (e.cmds.length > 1) e.cmds.splice(i, 1);
      else e.cmds[0] = '';
      e.body = joinCommands(e.cmds);
      e.dirty = true;
      updateSaveBtn();
      paintCmds();
      toastUndo('Command removed', () => {
        if (S.edit !== e) return;
        e.cmds = old;
        e.body = joinCommands(e.cmds);
        e.dirty = true;
        updateSaveBtn();
        paintCmds();
      });
    }
  },
  'wait-toggle': () => {
    readEditFields();
    S.edit.waitOpen = !S.edit.waitOpen;
    paintAdv();
  },
  'adv-toggle': () => {
    readEditFields();
    S.edit.adv = !S.edit.adv;
    paintAdv();
  },
  'cmd-del': (el) => {
    readEditFields();
    const e = S.edit,
      i = Number(el.dataset.i);
    if (e.cmds.length > 1) e.cmds.splice(i, 1);
    else e.cmds[0] = '';
    e.body = joinCommands(e.cmds);
    e.dirty = true;
    updateSaveBtn();
    paintCmds();
  },
  'cmd-up': (el) => moveCmd(Number(el.dataset.i), -1),
  'cmd-down': (el) => moveCmd(Number(el.dataset.i), 1),
  'edit-full': async () => {
    readEditFields();
    const e = S.edit;
    if (e.mode === 'list') {
      e.mode = 'full';
      e.body = joinCommands(e.cmds);
    } else {
      if (
        isComplex(e.body) &&
        !(await confirmDialog(
          'Switch to a list?',
          'This script has loops, functions or multi-line blocks. In a list every line becomes its own command, which can break them.',
          'Switch anyway',
          true
        ))
      )
        return;
      e.mode = 'list';
      e.cmds = splitCommands(e.body);
    }
    paintCmds();
  },
  'sign-now': async (el) => {
    const e = S.edit;
    if (!e.id) return;
    el.disabled = true;
    const r = await bsr(['sign', e.id]);
    if (r.out.startsWith('OK')) {
      e.nosign = false;
      await loadSig();
      toast('Signed');
      loadHome();
    } else {
      toast('Could not sign');
      el.disabled = false;
    }
  },
  'run-now': (el) => {
    el.disabled = true;
    runNow().finally(() => {
      el.disabled = false;
    });
  },
  delete: async () => {
    const e = S.edit;
    if (
      !(await confirmDialog(
        'Delete this script?',
        `"${e.name}" will be moved to the trash in Settings (kept for ${S.settings.TRASH_DAYS || 7} days). It stops running at boot, and its log is deleted.`,
        'Delete',
        true
      ))
    )
      return;
    if (!(await did('delete it', ['delete', e.id]))) return;
    toast('Deleted');
    e.dirty = false;
    S.stack.pop();
    S.edit = null;
    render();
  },
  'edit-log': async () => {
    const e = S.edit;
    const id = e.id || e.tryId;
    if (!e.tested || !id) {
      toast('Run the script first. This shows only that test run.');
      return;
    }
    openLog('test', `${id}.log`);
  },
  'open-log': (el) => openLog(el.dataset.kind, el.dataset.name),
  'logs-refresh': async () => {
    await loadLogs();
    renderLogs();
  },
  paste: () => go('paste'),
  'paste-clip': async () => {
    try {
      $('#p-text').value = await navigator.clipboard.readText();
    } catch {
      toast('Clipboard is blocked here. Long-press the box and choose Paste.');
    }
  },
  'scan-save': () => scanAndSave(),
  'next-err': () => nextError(),
  'copy-log': () => copyText(cur().params.text || ''),
  'wrap-log': () => {
    const p = cur().params;
    p.scroll = ($('#logbox') || {}).scrollTop;
    p.wrap = !p.wrap;
    renderLogView();
  },
  'export-log': async () => {
    const p = cur().params;
    const r = await bsr(['logexport', p.kind, p.name]);
    toast(
      r.out.startsWith('OK')
        ? `Saved a copy to ${r.out.trim().split('|')[1]}`
        : `Could not export: ${r.out.trim().slice(0, 100)}`,
      6000
    );
  },
  'del-log': async () => {
    const p = cur().params;
    if (!(await confirmDialog('Delete this log?', `${p.name} will be removed.`, 'Delete', true))) return;
    if (!(await did('delete the log', ['dellog', p.kind, p.name]))) return;
    S.logs = null;
    toast('Deleted');
    S.stack.pop();
    render();
  },
  'update-check': () => checkUpdate(),
  'update-open': () => openDownloadPage(),
  'test-notify': async () => {
    const r = await bsr([
      'notify',
      'Primal Bootscript Manager',
      'Test notification. If you can read this, the boot summary works.',
    ]);
    const f = (lines(r.out).find((l) => l.startsWith('N|')) || 'N|1|').split('|');
    const how = { hook: 'your notify.sh', shell: 'the shell user', root: 'root' }[f[3]] || '';
    toast(
      f[1] === '0'
        ? `Sent via ${how || 'the system'}. Check your notifications.`
        : `Couldn't post it: ${dec(f[2]).trim().slice(0, 100) || 'cmd notification is unavailable'}`,
      6000
    );
  },
  'guard-reset': async () => {
    const ok = await did('reset the counter', ['guard', 'clear']);
    await loadHome();
    await loadSettings();
    renderSettings();
    if (ok) toast('Counter reset');
  },
  'warning-reset': async () => {
    if (!(await did('save that', ['settings', 'ui', 'HIDE_EARLY_WARNING', '0']))) return;
    S.hideEarly = false;
    toast("You'll see the early-stage warning again");
  },
  'pat-save': async () => {
    // on a mistake the text stays in the box, so it can be corrected
    if (!(await did('save "Count as errors"', ['pat', 'set', 'err', enc($('#pat-err').value)]))) return;
    if (!(await did('save "Ignore lines matching"', ['pat', 'set', 'ign', enc($('#pat-ign').value)]))) return;
    S.patterns = null;
    await ensurePatterns(true);
    S.logs = null;
    toast('Patterns saved');
  },
  'pat-reset': async () => {
    if (
      !(await confirmDialog(
        'Reset error patterns?',
        'Your custom patterns will be replaced with the defaults.',
        'Reset'
      ))
    )
      return;
    if (!(await did('reset the patterns', ['pat', 'reset']))) return;
    S.patterns = null;
    await ensurePatterns(true);
    $('#pat-err').value = S.patterns.err;
    $('#pat-ign').value = S.patterns.ign;
    toast('Defaults restored');
  },
  'clear-saved': async () => {
    if (await confirmDialog('Clear saved logs?', 'All pasted and saved logs will be deleted.', 'Clear', true)) {
      if (!(await did('clear the saved logs', ['clearlogs', 'saved']))) return;
      S.logs = null;
      toast('Saved logs cleared');
    }
  },
  'clear-all': async () => {
    if (await confirmDialog('Clear all logs?', 'Boot, script and saved logs will be deleted.', 'Clear all', true)) {
      if (!(await did('clear the logs', ['clearlogs', 'all']))) return;
      S.logs = null;
      toast('All logs cleared');
    }
  },
  export: (el) => {
    el.disabled = true;
    exportBackup().finally(() => {
      el.disabled = false;
    });
  },
  'restore-file': async (el) => {
    const r = await bsr(['backup', 'read', el.dataset.name]);
    if (!r.ok || r.out.startsWith('ERR')) {
      toast('Could not read that file');
      return;
    }
    restoreFlow(dec(lines(r.out)[0] || ''));
  },
  'act-save': () => saveActionCmd(),
  'act-fav': async () => {
    const ta = $('#act-cmd');
    const text = ta ? ta.value.replace(/\r/g, '').replace(/\s+$/, '') : '';
    if (!text.trim()) {
      toast('Type a command first');
      return;
    }
    const b = enc(text),
      favs = listB64('ACTION_FAV_B64'),
      on = favs.includes(b);
    const nf = (on ? favs.filter((x) => x !== b) : [b, ...favs]).slice(0, 8).join(',');
    if (!(await did('save that', ['settings', 'str', 'set', 'ACTION_FAV_B64', nf]))) return;
    S.settings.ACTION_FAV_B64 = nf;
    S.settings.ACTION_CMD_B64 = S.settings.ACTION_CMD_B64 || '';
    paintAction();
    const t2 = $('#act-cmd');
    if (t2) t2.value = text;
    toast(on ? 'Removed from favourites' : 'Added to favourites');
  },
  'act-pick': (el) => {
    const ta = $('#act-cmd');
    if (ta) {
      ta.value = dec(el.dataset.b64);
      ta.focus();
    }
  },
  'act-run': async (el) => {
    if (
      !(await confirmDialog('Run the action now?', 'This does the same as tapping the Action button, for real.', 'Run'))
    )
      return;
    el.disabled = true;
    toast('Running…', 60000);
    const r = await bsr(['action'], 400000);
    el.disabled = false;
    hideToast();
    const v = await dialog({
      title: 'Action result',
      html: `<pre class="act-out">${esc((r.out || r.err || '(no output)').trim())}</pre>`,
      actions: [
        { label: 'Copy', value: 'copy' },
        { label: 'Close', value: null, kind: 'filled' },
      ],
    });
    if (v === 'copy') copyText((r.out || '').trim());
  },
  shortcut: async (el) => {
    const m = shortcutApi();
    if (!m) {
      toast('This WebUI host cannot add shortcuts');
      return;
    }
    el.disabled = true;
    try {
      m.createShortcut('Primal Bootscript Manager', 'icon.png');
      toast('Asked your launcher to add it.', 6000);
    } catch {
      toast('Could not add the shortcut');
    }
    el.disabled = false;
  },
  'restore-pick': () => pickAndRun((t) => restoreFlow(t)),
  'restore-text': () => restoreFlow($('#restore-text').value),
  'import-script-pick': () => pickAndRun((t) => importScriptFlow(t)),
  'import-script-text': () => importScriptFlow($('#restore-text').value),
  'import-script-edit': async () => {
    const e = S.edit;
    if (
      e.dirty &&
      !(await confirmDialog(
        'Discard this new script?',
        'What you typed so far will be lost if the import goes ahead.',
        'Continue',
        true
      ))
    )
      return;
    await pickAndRun((t) => importScriptFlow(t, e.stage, true));
  },
  'export-script': () => {
    const e = S.edit;
    if (e.dirty || !e.id) {
      toast('Save your changes first. The export uses the saved script.');
      return;
    }
    exportScript(e.id);
  },
};

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !app.contains(el)) return;
  const fn = actions[el.dataset.act];
  if (fn) fn(el);
});

app.addEventListener('input', (e) => {
  if (e.target.id === 'ap-anim') {
    TH.anim = Number(e.target.value);
    applyAnim();
    const v = $('#ap-anim-v');
    if (v) v.textContent = TH.anim ? `${TH.anim}%` : 'Off';
    return;
  }
  if (e.target.id === 'lv-q' && cur().view === 'logview') {
    cur().params.q = e.target.value;
    paintLogBox();
    return;
  }
  if (cur().view !== 'edit' || !S.edit) return;
  if (e.target.id && e.target.id.startsWith('f-')) {
    readEditFields();
    S.edit.dirty = true;
    updateSaveBtn();
    if (e.target.classList.contains('cmd-in')) {
      growCmd(e.target);
      const r = e.target.closest('.cmd-row');
      if (r) r.classList.remove('hl');
    }
    if (e.target.id === 'f-body' || e.target.classList.contains('cmd-in')) {
      const h = $('#hint');
      if (h) h.innerHTML = hintHTML();
    }
  }
});

app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'lv-err' && cur().view === 'logview') {
    cur().params.onlyErr = t.checked;
    renderLogView();
    return;
  }
  if (cur().view === 'edit' && t.id && t.id.startsWith('f-')) {
    readEditFields();
    S.edit.dirty = true;
    updateSaveBtn();
    return;
  }
  if (cur().view !== 'settings') return;
  if (t.id === 'ap-theme') {
    TH.theme = t.value;
    if (t.value === 'trippy' && !TH.seed) {
      TH.seed = newSeed();
      saveTheme('TRIPPY_SEED', TH.seed);
    }
    TH.vari = 0;
    saveTheme('TRIPPY_VAR', 0);
    applyTheme();
    saveTheme('THEME', t.value);
    renderSettings();
    return;
  }
  if (t.id === 'ap-style') {
    TH.style = Number(t.value);
    TH.vari = 0;
    applyTheme();
    saveTheme('TRIPPY_STYLE', t.value);
    saveTheme('TRIPPY_VAR', 0);
    renderSettings();
    return;
  }
  if (t.id === 'ap-anim') {
    saveTheme('TRIPPY_ANIM', TH.anim);
    return;
  }
  if (t.dataset && t.dataset.gbit) {
    let m = 0;
    $$('[data-gbit]').forEach((c) => {
      if (c.checked) m |= Number(c.dataset.gbit);
    });
    setSetting('WAIT_MASK', m);
    return;
  }
  if (t.id === 'g-wc') {
    const v = t.value.replace(/\r/g, '').trim();
    S.settings.WAIT_CUSTOM_B64 = enc(v);
    did('save that', ['settings', 'str', 'set', 'WAIT_CUSTOM_B64', enc(v)]).then((ok) => ok && toast('Saved'));
    return;
  }
  if (t.id && t.id.startsWith('set-')) setSetting(t.id.slice(4), t.checked ? 1 : 0);
  if (t.id === 'ui-SHOW_EARLY') {
    S.showEarly = t.checked;
    did('save that', ['settings', 'ui', 'SHOW_EARLY', t.checked ? '1' : '0']).then((ok) => ok && toast('Saved'));
  }
  if (t.id === 'ui-SHOW_HIDDEN') {
    S.showHidden = t.checked;
    did('save that', ['settings', 'ui', 'SHOW_HIDDEN', t.checked ? '1' : '0']).then((ok) => ok && toast('Saved'));
  } else if (t.dataset && t.dataset.key === 'ACTION_MODE') {
    S.settings.ACTION_MODE = t.value;
    paintAction();
    bsr(['settings', 'str', 'set', 'ACTION_MODE', t.value]).then((r) =>
      toast(r.out.startsWith('OK') ? 'Saved' : 'Could not save it')
    );
  } else if (t.tagName === 'SELECT' && t.dataset.key) setSetting(t.dataset.key, t.value);
  else if (t.dataset && t.dataset.key) {
    const v = String(t.value).trim(),
      r = RANGE[t.dataset.key] || [0, 86400];
    if (!/^\d{1,5}$/.test(v)) {
      toast('Whole numbers only');
      t.value = S.settings[t.dataset.key] || '';
    } else if (Number(v) < r[0] || Number(v) > r[1]) {
      toast(`Use a number from ${r[0]} to ${r[1]}`);
      t.value = S.settings[t.dataset.key] || '';
    } else setSetting(t.dataset.key, v);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && cur().view === 'home') refreshHomeIfVisible();
});

app.addEventListener('paste', async (ev) => {
  const t = ev.target;
  if (!t.classList || !t.classList.contains('cmd-in') || !S.edit) return;
  const text = (ev.clipboardData ? ev.clipboardData.getData('text') : '').replace(/\r/g, '').replace(/\n+$/, '');
  if (!text.includes('\n')) return;
  ev.preventDefault();
  const parts = splitCommands(text).filter((x) => x.trim());
  const i = Number(t.closest('.cmd-row').dataset.i),
    a = t.selectionStart,
    b = t.selectionEnd;
  const cx = isComplex(text);
  const acts = [{ label: 'Keep as one', value: 'one', kind: 'tonal' }];
  if (cx) acts.push({ label: 'Full script', value: 'full', kind: 'tonal' });
  acts.push({ label: `Split into ${parts.length}`, value: 'split', kind: 'filled' });
  const v = await dialog({
    title: `Split into ${parts.length} commands?`,
    body: cx
      ? 'This looks like it has a loop, function or multi-line block. Splitting it could break it.'
      : 'You pasted several lines. As separate commands, the log and the checks show which one failed.',
    actions: acts,
  });
  if (v == null) return;
  readEditFields();
  const e = S.edit,
    merged = t.value.slice(0, a) + text + t.value.slice(b);
  if (v === 'split') e.cmds.splice(i, 1, ...splitCommands(merged));
  else if (v === 'one') e.cmds[i] = merged;
  else {
    e.cmds[i] = merged;
    e.body = joinCommands(e.cmds);
    e.mode = 'full';
  }
  e.body = joinCommands(e.cmds);
  e.dirty = true;
  updateSaveBtn();
  paintCmds();
});
