/* editor.js
   Add / edit script page. */
'use strict';
const COMPLEX_RE = /^\s*(if|for|while|until|case|select|function)\b|\w+\s*\(\)\s*\{?|<<-?\s*['"]?\w|\\$|^\s*\{\s*$/m;
const isComplex = (b) => COMPLEX_RE.test(String(b));
// list mode: one command per row. Comment lines stay with the command below them; blank lines are dropped.
function splitCommands(body) {
  const out = [];
  let pend = [];
  for (const raw of String(body).replace(/\r/g, '').split('\n')) {
    if (!raw.trim()) continue;
    pend.push(raw);
    if (!/^\s*#/.test(raw)) {
      out.push(pend.join('\n'));
      pend = [];
    }
  }
  if (pend.length) out.push(pend.join('\n'));
  return out.length ? out : [''];
}
const joinCommands = (list) => list.filter((t) => t.trim()).join('\n');

function sigFromMeta(mf) {
  return mf[0] === 'M'
    ? {
        signed: mf[1] === '1',
        ver: mf[2],
        created: mf[3],
        edited: mf[4],
        id: mf[5],
        imported: mf[6] === '1',
        ok: mf[7] !== '0',
        legacy: mf[10] === '1',
      }
    : null;
}

async function openEdit(id, stage) {
  if (id) {
    const s = S.scripts.find((x) => x.id === id);
    const o = await bsr(['open', id]);
    const ol = lines(o.out),
      ml = ol.find((l) => l.startsWith('M|')) || '',
      bl = ol.find((l) => l.startsWith('B|'));
    const r = { ok: o.ok && bl != null, out: bl != null ? bl.slice(2) : '' };
    const mr = { out: ml };
    if (!s || !r.ok) {
      toast('Could not open that script');
      return;
    }
    const mf = (mr.out || '').trim().split('|');
    const comment = mf[0] === 'M' ? dec(mf[9] || '') : '';
    let sig = sigFromMeta(mf);
    if (sig && sig.signed && !sig.ok) {
      const v = await dialog({
        title: 'Changed outside PBSM',
        body: 'This script was edited somewhere else since PBSM last saved it, so its signature no longer matches. It still runs as it is now.',
        actions: [
          { label: 'Cancel', value: 'cancel' },
          { label: 'Keep as is', value: 'keep', kind: 'tonal' },
          { label: 'Re-sign', value: 'resign', kind: 'filled' },
        ],
      });
      if (v === 'cancel' || v == null) return;
      if (v === 'resign') {
        await bsr(['sign', id]);
        const m2 = await bsr(['meta', id]);
        sig = sigFromMeta((m2.out || '').trim().split('|')) || sig;
      }
    }
    const body = dec(r.out.trim());
    S.edit = {
      id,
      isNew: false,
      name: s.name,
      stage: s.stage,
      enabled: s.enabled,
      body,
      comment,
      hidden: s.hidden,
      commentOrig: comment,
      hiddenOrig: s.hidden,
      dirty: false,
      ack: s.stage === 'early',
      result: null,
      reason: s.reason,
      failed: s.state === 'error',
      timeout: s.timeout,
      retries: s.retries,
      bg: s.bg,
      check: s.check,
      verify: s.verify,
      expect: s.expect,
      stop: s.stop,
      waitMask: s.waitMask,
      waitCustom: s.waitCustom,
      waitLimit: s.waitLimit,
      waitFail: s.waitFail,
      delay: s.delay,
      requirePrev: s.requirePrev,
      reviewIgn: s.reviewIgn.slice(),
      ignDirty: false,
      nosign: s.nosign,
      sig,
      mode: isComplex(body) ? 'full' : 'list',
      cmds: splitCommands(body),
    };
  } else {
    const st = stage && STAGES.some((x) => x.id === stage) ? stage : 'standard';
    if (st === 'early' && !S.hideEarly && !(await earlyWarning())) return;
    S.edit = {
      id: null,
      isNew: true,
      name: '',
      stage: st,
      ack: st === 'early',
      enabled: true,
      body: '',
      dirty: false,
      result: null,
      reason: '',
      timeout: 0,
      retries: 0,
      bg: false,
      check: 'auto',
      verify: '',
      expect: '',
      comment: '',
      hidden: false,
      commentOrig: '',
      hiddenOrig: false,
      stop: false,
      waitMask: 0,
      waitCustom: '',
      waitLimit: 0,
      waitFail: false,
      delay: 0,
      requirePrev: false,
      reviewIgn: [],
      ignDirty: false,
      nosign: false,
      sig: null,
      mode: 'list',
      cmds: [''],
    };
  }
  go('edit');
}

function usesServices(body) {
  return String(body)
    .split('\n')
    .some((l) => /^\s*(?:\/system\/bin\/)?(settings|pm|am|cmd|dumpsys|svc|wm|content|appops)\b/.test(l));
}

function hintHTML() {
  const e = S.edit;
  let h = '';
  if (e.stage === 'early') {
    h += `<div class="hint red"><b>Super early:</b> this runs before Android starts and a bad script here can cause a bootloop. Scripts are stopped after ${esc(S.settings.EARLY_TIMEOUT || '5')} seconds. Avoid <code>settings</code>, <code>pm</code>, <code>cmd</code> and anything needing the network or modem.</div>`;
    if (/^\s*setprop\b/m.test(e.body))
      h += `<div class="hint red"><code>setprop</code> can hang boot this early because the property service is not up yet. Use <code>resetprop -n name value</code> instead.</div>`;
  }
  if (e.stage !== 'post' && usesServices(e.body)) {
    h += `<div class="hint">This script uses Android services (<code>settings</code>, <code>pm</code>, <code>cmd</code>...). Those are not ready until boot finishes, so <b>Post-boot</b> is the safest stage.<br><button class="btn tonal" data-act="use-post">Use Post-boot</button></div>`;
  }
  return h;
}

const CHECKS = [
  {
    id: 'auto',
    t: 'Auto-check',
    d: 'Exit code, plus a scan of the output, plus a read-back of what it changed (settings, setprop, files you write to, sysctl, chmod).',
  },
  { id: 'exit', t: 'Exit code only', d: 'Success means the script exited with code 0. Nothing else is looked at.' },
  {
    id: 'verify',
    t: 'My own check',
    d: 'Run a command after the script and compare what it prints with what you expect.',
  },
];

function refreshOptions() {
  const c = $('#chk');
  if (c) c.innerHTML = checkHTML();
  paintAdv();
  const fv = $('#f-verify');
  if (fv) fv.value = S.edit.verify;
}

const WAIT_BITS = [
  [1, 'SIM / radio ready'],
  [2, 'Internet working'],
  [4, 'First unlock done'],
  [8, 'Shared storage mounted'],
  [16, 'Package manager ready'],
];
function waitHTML() {
  const e = S.edit,
    gm = Number(S.settings.WAIT_MASK) || 0;
  const names = WAIT_BITS.filter(([b]) => e.waitMask & b || gm & b).map(([, t]) => t);
  if ((e.waitCustom || '').trim()) names.push('your command');
  const head = `<button type="button" class="adv-head sub ${e.waitOpen ? 'open' : ''}" data-act="wait-toggle" aria-expanded="${e.waitOpen ? 'true' : 'false'}"><div><div class="t">Wait for</div><div class="d">${esc(names.join(' · ') || 'Nothing extra: runs as soon as its turn comes')}</div></div>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg></button>`;
  if (!e.waitOpen) return head;
  return `${head}<div id="f-wait"><div class="sub-h">Also wait for</div>
    <p class="muted" style="margin:0 4px 8px;font-size:12px;line-height:16px">Post-boot only. Ticked and locked items are switched on for every post-boot script in Settings.</p>
    ${WAIT_BITS.map(([b, t]) => {
      const locked = (gm & b) !== 0;
      return `<label class="check-row ${locked ? 'locked' : ''}"><input type="checkbox" data-bit="${b}" id="f-w${b}" ${locked || e.waitMask & b ? 'checked' : ''} ${locked ? 'disabled' : ''}><span>${esc(t)}${locked ? ' <i>(all scripts)</i>' : ''}</span></label>`;
    }).join('')}
    <label class="field" style="margin-top:8px"><span>My own command succeeds (optional)</span><textarea id="f-wc" class="wrapit" rows="2" style="min-height:56px" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="e.g. ping -c1 192.168.1.1">${esc(e.waitCustom)}</textarea></label>
    <div class="num-field"><label for="f-wl"><div class="s-title">Stop waiting after (s)</div><div class="s-sub">0 = use the Settings value (${esc(S.settings.RADIO_TIMEOUT || S.defaults.RADIO_TIMEOUT || '60')}s)</div></label>
      <input type="number" inputmode="numeric" min="0" max="900" id="f-wl" value="${esc(e.waitLimit)}"></div>
    <div class="num-field sel-field"><label for="f-wf"><div class="s-title">If it is still not ready</div><div class="s-sub">What to do when the wait runs out</div></label>
      <select id="f-wf"><option value="0" ${e.waitFail ? '' : 'selected'}>Run anyway (default)</option><option value="1" ${e.waitFail ? 'selected' : ''}>Do not run it</option></select></div>
  </div>`;
}

function optionsInner() {
  const e = S.edit;
  const stageTmo = {
    early: S.settings.EARLY_TIMEOUT || '5',
    standard: S.settings.STANDARD_TIMEOUT || '30',
    post: S.settings.POST_TIMEOUT || '30',
  }[e.stage];
  return `<div class="label">Options</div>
  <div class="card opts">
    <div class="num-field"><label for="f-timeout"><div class="s-title">Time limit (seconds)</div><div class="s-sub">0 = use the stage default (${esc(stageTmo)}s). The script is stopped when time runs out.</div></label>
      <input type="number" inputmode="numeric" min="0" max="86400" id="f-timeout" value="${esc(e.timeout)}"></div>
    <div class="num-field"><label for="f-retries"><div class="s-title">Retries if it fails</div><div class="s-sub">Waits ${esc(S.settings.RETRY_DELAY || '3')}s between tries</div></label>
      <select id="f-retries">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${e.retries === n ? 'selected' : ''}>${n === 0 ? 'None' : n}</option>`).join('')}</select></div>
    <div class="switch-row"><div><div class="s-title">Run in the background</div><div class="s-sub">Don't wait for it to finish before starting the next script</div></div>
      <label class="switch"><input type="checkbox" id="f-bg" ${e.bg ? 'checked' : ''}><i></i></label></div>
    <div class="switch-row"><div><div class="s-title">Stop if a command fails</div><div class="s-sub">Off (default): carry on with the next command. On: the script ends at the first command that fails.</div></div>
      <label class="switch"><input type="checkbox" id="f-stop" ${e.stop ? 'checked' : ''}><i></i></label></div>
    ${
      e.stage === 'post'
        ? `<div class="sub-h">When it starts</div>
    <div class="num-field"><label for="f-delay"><div class="s-title">Start after boot (minutes)</div><div class="s-sub">0 = no extra delay (default). Counted from power-on. It never holds up other scripts.</div></label>
      <input type="number" inputmode="numeric" min="0" max="1440" id="f-delay" value="${esc(e.delay)}"></div>
    <div class="switch-row"><div><div class="s-title">Only run if the script before it worked</div><div class="s-sub">Off (default). Skipped when the previous script in this box failed.</div></div>
      <label class="switch"><input type="checkbox" id="f-rp" ${e.requirePrev ? 'checked' : ''}><i></i></label></div>
    ${waitHTML()}`
        : ''
    }
  </div>
  <label class="field"><span>Comment (optional)</span><textarea id="f-comment" class="wrapit" rows="2" style="min-height:64px" maxlength="500" spellcheck="false" placeholder="A note saved in the file, between the code and the signature"></textarea></label>
  <div class="card form-card">
    <div class="switch-row"><div><div class="s-title">Hide from manager</div><div class="s-sub">Not listed here unless Show hidden scripts is on in Settings. It still runs as normal.</div></div>
      <label class="switch"><input type="checkbox" id="f-hidden" ${e.hidden ? 'checked' : ''}><i></i></label></div>
    ${e.isNew ? '' : `<div class="form-actions"><button class="btn outlined grow" data-act="export-script">Export script</button></div>`}
  </div>
  <div id="sig-info">${sigInfoHTML()}</div>`;
}

function checkHTML() {
  const e = S.edit;
  return `<div class="label">How do we know it worked?</div>
  <div class="card opts">
    <div class="stage-pick" role="radiogroup" aria-label="Success check">
      ${CHECKS.map(
        (
          c
        ) => `<button type="button" role="radio" aria-checked="${e.check === c.id}" class="stage-opt ${e.check === c.id ? 'sel' : ''}" data-act="check" data-check="${c.id}">
        <div><div class="t">${esc(c.t)}</div><div class="d">${esc(c.d)}</div></div><div class="radio"></div></button>`
      ).join('')}
    </div>
    ${
      e.check === 'verify'
        ? `<label class="field"><span>Check command</span>
      <textarea id="f-verify" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" rows="3" placeholder="e.g. settings get global airplane_mode_on"></textarea></label>
      <label class="field"><span>Expected output</span><input type="text" id="f-expect" autocomplete="off" autocapitalize="off" placeholder="e.g. 0" value="${esc(e.expect)}"></label>
      <p class="muted" style="margin:0 4px 8px;font-size:12px;line-height:16px">Leave the expected output empty to only require that the check command succeeds. Start it with <code>re:</code> to match a regular expression, for example <code>re:^(1|true)$</code>.</p>`
        : ''
    }
  </div>`;
}

/* the Advanced section: collapsed by default, with a one-line summary of anything changed from the defaults */
function advSummary() {
  const e = S.edit,
    p = [];
  if (e.timeout > 0) p.push(`${e.timeout}s limit`);
  if (e.retries > 0) p.push(`${e.retries} ${e.retries === 1 ? 'retry' : 'retries'}`);
  if (e.bg) p.push('background');
  if (e.stop) p.push('stops on failure');
  if (e.stage === 'post') {
    if (e.delay > 0) p.push(`starts after ${e.delay} min`);
    if (e.requirePrev) p.push('needs previous');
    if (e.waitMask || (e.waitCustom || '').trim()) p.push('waits');
  }
  if ((e.comment || '').trim()) p.push('comment');
  if (e.hidden) p.push('hidden');
  return p.join(' · ') || 'Time limit, retries, comment, hide and more';
}
function advHTML() {
  const e = S.edit;
  return `<button type="button" class="adv-head ${e.adv ? 'open' : ''}" data-act="adv-toggle" aria-expanded="${e.adv ? 'true' : 'false'}">
    <div><div class="t">Advanced</div><div class="d">${e.adv ? 'Time limit, retries, start delay, comment and more' : esc(advSummary())}</div></div>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg></button>
  ${e.adv ? `<div id="opts">${optionsInner()}</div>` : ''}`;
}
function paintAdv() {
  const a = $('#adv');
  if (!a) return;
  a.innerHTML = advHTML();
  const c = $('#f-comment');
  if (c) c.value = S.edit.comment || '';
}

function stageBlockHTML() {
  const e = S.edit;
  if (!e.pickOpen) {
    const st = stageOf(e.stage);
    return `<div class="stage-sum"><div class="ss-text"><div class="t">Runs in: ${esc(st.title)}</div><div class="d">${esc(st.sub)}</div></div>
      <button type="button" class="btn tonal" data-act="stage-change">Change</button></div>`;
  }
  return `<div class="stage-pick" role="radiogroup" aria-label="Boot stage">
    ${visibleStages(e.stage)
      .map(
        (
          s
        ) => `<button type="button" role="radio" aria-checked="${e.stage === s.id}" class="stage-opt ${e.stage === s.id ? 'sel' : ''}" data-act="stage" data-stage="${s.id}">
      <div><div class="t">${esc(s.title)}</div><div class="d">${esc(s.long)}</div></div>
      <div class="radio"></div></button>`
      )
      .join('')}</div>`;
}
function paintStage() {
  const b = $('#stage-block');
  if (b) b.innerHTML = stageBlockHTML();
}

function cmdRowHTML(t, i, n) {
  return `<div class="cmd-row" data-i="${i}"><button type="button" class="cmd-n" data-act="cmd-menu" data-i="${i}" aria-label="Command ${i + 1} options">${i + 1}</button>
    <textarea class="cmd-in wrapit" id="f-cmd-${i}" rows="1" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="One command">${esc(t)}</textarea>
    <div class="cmd-btns"><button type="button" class="btn-circle sm up" data-act="cmd-up" data-i="${i}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${icon('down')}</button>
      <button type="button" class="btn-circle sm" data-act="cmd-down" data-i="${i}" aria-label="Move down" ${i === n - 1 ? 'disabled' : ''}>${icon('down')}</button></div></div>`;
}
function cmdsHTML() {
  const e = S.edit;
  const tog = `<button type="button" class="btn text" data-act="edit-full">${e.mode === 'full' ? 'Edit as a list of commands' : 'Edit as full script'}</button>`;
  if (e.mode === 'full') {
    return `<div class="label cmd-head"><span>Commands (full script)</span>${tog}</div>
      <textarea id="f-body" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" rows="12" placeholder="Paste your script here.&#10;&#10;Tip: add  # nocheck  to the end of a line to skip the automatic check for it."></textarea>`;
  }
  return `<div class="label cmd-head"><span>Commands</span>${tog}</div>
    <p class="muted cmd-tip">One command per row keeps logs and checks clear. Loops and if-blocks need "Edit as full script". Tap a row's number to remove or copy it.</p>
    <div id="cmd-list">${e.cmds.map((t, i) => cmdRowHTML(t, i, e.cmds.length)).join('')}</div>
    <button type="button" class="btn tonal cmd-add" data-act="cmd-add">${icon('add')}Add command</button>`;
}
function paintCmds(focusIdx) {
  const c = $('#cmds');
  if (!c) return;
  c.innerHTML = cmdsHTML();
  if (S.edit.mode === 'full') $('#f-body').value = S.edit.body;
  else {
    $$('.cmd-in').forEach(growCmd);
    if (focusIdx != null) {
      const t = $(`#f-cmd-${focusIdx}`);
      if (t) t.focus();
    }
  }
  const h = $('#hint');
  if (h) h.innerHTML = hintHTML();
}
function growCmd(t) {
  t.style.height = 'auto';
  t.style.height = `${Math.max(44, t.scrollHeight + 2)}px`;
}

function fmtSig(t) {
  // ssmmhhddmmyy -> dd/mm/20yy hh:mm
  const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(t || '');
  return !m || t === '000000000000' ? '' : `${m[4]}/${m[5]}/20${m[6]} ${m[3]}:${m[2]}`;
}
function sigCard(g, e) {
  if (!g || !g.signed) {
    return `<div class="card sig-card"><div class="sig-t"><b>Not signed</b><span class="muted">No signature at the end of the file, so PBSM cannot tell if it was changed elsewhere. You'll be asked to sign it when you save.</span></div>
      <button type="button" class="btn tonal" data-act="sign-now" ${e.isNew ? 'disabled' : ''}>Sign this script</button></div>`;
  }
  const ce = fmtSig(g.created),
    ed = fmtSig(g.edited);
  return `<div class="card sig-card"><div class="sig-t"><b>${g.ok ? (g.imported ? 'Signed (imported)' : 'Signed') : 'Changed outside PBSM'}</b>
    <span class="muted">PBSM v${esc(String(g.ver).replace(/^v/, ''))}${ce ? ` · created ${esc(ce)}` : ''}${ed ? ` · edited ${esc(ed)}` : ''} · ID ${esc(g.id)}${g.imported ? ' · imported' : ''}</span></div>
    ${g.ok ? '' : `<button type="button" class="btn tonal" data-act="sign-now">Re-sign</button>`}</div>`;
}
// Basic view: only unsigned, imported or changed scripts show the signing card. A normal signed script shows it under Advanced.
function sigHTML() {
  const e = S.edit,
    g = e.sig;
  if (e.isNew && !g) return '';
  return !g || !g.signed || !g.ok || g.imported ? sigCard(g, e) : '';
}
function sigInfoHTML() {
  const e = S.edit,
    g = e.sig;
  return g && g.signed && g.ok && !g.imported ? sigCard(g, e) : '';
}
async function loadSig() {
  const e = S.edit;
  if (!e || !e.id) return;
  const m = await bsr(['meta', e.id]);
  e.sig = sigFromMeta((m.out || '').trim().split('|')) || e.sig;
  const r = $('#sig-row');
  if (r) r.innerHTML = sigHTML();
  const si = $('#sig-info');
  if (si) si.innerHTML = sigInfoHTML();
}

/* compact "Last boot" card at the top of the editor: what happened and the output of the last run */
function lastBootHTML() {
  const e = S.edit,
    sc = S.scripts.find((x) => x.id === e.id);
  if (!sc || ['pending', 'disabled'].includes(sc.state)) return '';
  const when = sc.end && fmtDateTime(sc.end) ? fmtDateTime(sc.end) : '';
  const bits = [];
  if (sc.exit !== '' && sc.exit != null) bits.push(`exit ${esc(sc.exit)}`);
  if (sc.attempts > 1) bits.push(`${sc.attempts} tries`);
  if (sc.runs > 1) bits.push(`ran ${sc.runs} times`);
  return `<section class="card lastboot" id="lastboot">
    <div class="rr-head"><span class="chip c-${esc(sc.state)}">${icon(STATE_ICON[sc.state] || 'schedule')}${esc(STATE_LABEL[sc.state] || sc.state)}</span>
      <div class="rr-text"><b>Last boot</b>${when ? ` · ${esc(when)}` : ''}${bits.length ? `<br><span class="muted">${bits.join(' · ')}</span>` : ''}${sc.detail ? `<br>${esc(sc.detail)}` : ''}</div></div>
    <div id="lb-log"></div>
    <div class="btn-row" style="margin-top:6px"><button class="btn text" data-act="view-failed" data-id="${esc(sc.id)}">Full log</button></div>
  </section>`;
}
async function loadLastBoot() {
  const e = S.edit;
  if (!e || !e.id || !$('#lb-log')) return;
  const id = e.id;
  const r = await bsr(['log', 'script', `${id}.log`, '80'], 20000);
  const box = $('#lb-log');
  if (!box || !S.edit || S.edit.id !== id) return;
  const b64 = lines(r.out).filter((l) => !l.startsWith('META|'))[0] || '';
  if (!r.ok || !b64) {
    box.innerHTML = '<div class="muted" style="margin:4px 2px">No log kept for this script.</div>';
    return;
  }
  const all = dec(b64).split('\n');
  let from = 0;
  all.forEach((l, i) => {
    if (/^=== PBSR run /.test(l)) from = i;
  });
  const blk = all
    .slice(from)
    .filter((l) => l.trim())
    .slice(-40);
  box.innerHTML = `<div class="lb-box">${blk.map((l) => `<div class="lb-l${/^=== PBSR run /.test(l) ? ' sep' : /^\[pbsr\] (script exited with code [1-9]|stopped after)/.test(l) ? ' err' : ''}">${esc(l)}</div>`).join('')}</div>`;
}

/* a script that failed on the last boot paints the editor red until it runs fine (not in UN-AMOLED) */
function applyEditTone() {
  document.body.classList.toggle(
    'edit-fail',
    !!(cur().view === 'edit' && S.edit && S.edit.failed && TH.theme !== 'trippy')
  );
}

function editHTML() {
  const e = S.edit;
  return `${topbarBack(e.isNew ? 'New script' : 'Edit script')}
  <div class="form">
    ${e.isNew ? `<div class="btn-row" style="margin:0 0 12px"><button class="btn tonal" data-act="import-script-edit">Import a script file</button></div>` : lastBootHTML()}
    <label class="field"><span>Name</span><input type="text" id="f-name" maxlength="80" placeholder="What does this script do?" value="${esc(e.name)}" autocomplete="off"></label>
    <div class="label">When should it run?</div>
    <div id="stage-block">${stageBlockHTML()}</div>
    <div id="hint">${hintHTML()}</div>
    <div id="cmds">${cmdsHTML()}</div>
    <div id="chk">${checkHTML()}</div>
    <div id="sig-row">${sigHTML()}</div>
    <div id="adv">${advHTML()}</div>
    <div class="card form-card">
      <div class="switch-row"><div><div class="s-title">Enabled</div><div class="s-sub">${e.reason === 'guard' ? 'Turned off by the bootloop guard' : 'Disabled scripts stay saved but never run'}</div></div>
        <label class="switch"><input type="checkbox" id="f-enabled" ${e.enabled ? 'checked' : ''}><i></i></label></div>
      <div class="form-actions">
        <button class="btn filled grow" data-act="save">Save</button>
        <button class="btn tonal" data-act="run-now">${icon('run')}Run now</button>
      </div>
      <div id="run-result"></div>
      <div class="form-actions"><button class="btn outlined grow" data-act="edit-log">${icon('logs')}Test run log</button></div>
    </div>
    ${
      e.isNew
        ? ''
        : `<div class="danger-zone"><div class="s-title">Delete this script</div>
      <div class="s-sub">Moves the script to the trash in Settings. Its log file is deleted.</div>
      <button class="btn danger-filled" data-act="delete">${icon('del')}Delete script</button></div>`
    }
  </div>`;
}

function updateSaveBtn() {
  const b = $('[data-act="save"]');
  if (!b || !S.edit) return;
  b.disabled = !S.edit.dirty;
  b.textContent = S.edit.dirty ? 'Save' : S.edit.isNew ? 'Save' : 'Saved';
}

function renderEdit() {
  app.innerHTML = editHTML();
  updateSaveBtn();
  if (S.edit.mode === 'full') $('#f-body').value = S.edit.body;
  else $$('.cmd-in').forEach(growCmd);
  const fc = $('#f-comment');
  if (fc) fc.value = S.edit.comment || '';
  const fv = $('#f-verify');
  if (fv) fv.value = S.edit.verify;
  if (S.edit.result) paintRunResult(S.edit.result);
  loadLastBoot();
}

function readEditFields() {
  const e = S.edit;
  const n = $('#f-name'),
    b = $('#f-body'),
    en = $('#f-enabled');
  if (n) e.name = n.value;
  if (e.mode === 'full') {
    if (b) e.body = b.value;
  } else {
    const rows = $$('.cmd-in');
    if (rows.length) {
      e.cmds = rows.map((t) => t.value.replace(/\r/g, ''));
      e.body = joinCommands(e.cmds);
    }
  }
  if (en) e.enabled = en.checked;
  const cm = $('#f-comment'),
    hd = $('#f-hidden');
  if (cm) e.comment = cm.value.replace(/\r/g, '');
  if (hd) e.hidden = hd.checked;
  const t = $('#f-timeout'),
    r = $('#f-retries'),
    bg = $('#f-bg'),
    v = $('#f-verify'),
    x = $('#f-expect');
  if (t) {
    const k = parseInt(t.value, 10);
    e.timeout = Number.isFinite(k) && k >= 0 ? Math.min(k, 86400) : 0;
  }
  if (r) e.retries = Math.min(5, Math.max(0, parseInt(r.value, 10) || 0));
  if (bg) e.bg = bg.checked;
  if (v) e.verify = v.value;
  if (x) e.expect = x.value;
  const sp = $('#f-stop'),
    dl = $('#f-delay'),
    rp = $('#f-rp'),
    wc = $('#f-wc'),
    wl = $('#f-wl'),
    wf = $('#f-wf');
  if (sp) e.stop = sp.checked;
  if (dl) e.delay = Math.min(1440, Math.max(0, parseInt(dl.value, 10) || 0));
  if (rp) e.requirePrev = rp.checked;
  if ($('#f-wait')) {
    let m = 0;
    $$('#f-wait input[data-bit]').forEach((c) => {
      if (c.checked && !c.disabled) m |= Number(c.dataset.bit);
    });
    e.waitMask = m;
  }
  if (wc) e.waitCustom = wc.value.replace(/\r/g, '').trim();
  if (wl) e.waitLimit = Math.min(900, Math.max(0, parseInt(wl.value, 10) || 0));
  if (wf) e.waitFail = wf.value === '1';
}

async function earlyWarning() {
  const v = await dialog({
    title: 'Super early scripts can cause a bootloop',
    body:
      'This stage runs before Android has finished starting. A script that crashes, hangs or changes the wrong thing here can stop your phone from booting.\n\n' +
      'Only put something here if you are absolutely sure you know what you are doing, and make sure you know how to recover (for example from recovery).\n\n' +
      'The bootloop guard steps in after a few failed boots in a row (two unless you changed it), but it cannot protect against everything.',
    actions: [
      { label: 'Cancel', value: 'cancel' },
      { label: "Don't show again", value: 'never', kind: 'tonal' },
      { label: 'I understand', value: 'ok', kind: 'filled' },
    ],
  });
  if (v === 'cancel' || v == null) return false;
  if (v === 'never') {
    S.hideEarly = true;
    await bsr(['settings', 'ui', 'HIDE_EARLY_WARNING', '1']);
  }
  return true;
}

const h36 = (t) => {
  let h = 5381;
  for (const c of String(t)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
};
const RV = new Set();
function rowOfLine(n) {
  // body line number -> row index (list mode)
  let k = 0;
  for (let i = 0; i < S.edit.cmds.length; i++) {
    if (!S.edit.cmds[i].trim()) continue;
    const c = S.edit.cmds[i].split('\n').length;
    if (n <= k + c) return i;
    k += c;
  }
  return S.edit.cmds.length - 1;
}
function goToLine(n) {
  const e = S.edit;
  if (!n) return;
  if (e.mode === 'full') {
    const t = $('#f-body');
    if (!t) return;
    const ls = t.value.split('\n');
    let a = 0;
    for (let i = 0; i < n - 1 && i < ls.length; i++) a += ls[i].length + 1;
    t.focus();
    t.setSelectionRange(a, a + (ls[n - 1] || '').length);
    t.scrollTop = Math.max(0, (n - 3) * 19);
    t.scrollIntoView({ block: 'center' });
  } else {
    const r = rowOfLine(n),
      t = $(`#f-cmd-${r}`);
    if (!t) return;
    $$('.cmd-row.hl').forEach((x) => x.classList.remove('hl'));
    t.closest('.cmd-row').classList.add('hl');
    t.focus();
    t.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}
function applyFix(f) {
  const e = S.edit;
  if (f.fixStage) {
    e.stage = f.fixStage;
    e.ack = false;
    e.pickOpen = false;
    paintStage();
    const h = $('#hint');
    if (h) h.innerHTML = hintHTML();
    refreshOptions();
  } else {
    const ls = e.body.split('\n');
    if (f.line < 1 || f.line > ls.length) return;
    ls[f.line - 1] = f.fix;
    e.body = ls.join('\n');
    e.cmds = splitCommands(e.body);
    paintCmds();
  }
  e.dirty = true;
  updateSaveBtn();
}
const modalRoot = $('#modal-root');
if (modalRoot)
  modalRoot.addEventListener('change', (ev) => {
    const k = ev.target.dataset && ev.target.dataset.rvk;
    if (k) {
      if (ev.target.checked) RV.add(k);
      else RV.delete(k);
    }
  });

// Runs the engine's safety check. null = it could not run, so nothing is known about the script.
async function reviewFindings(body, stage) {
  if (byteLen(body) > MAX_BODY) return null;
  const r = await bsr(['review', enc(body), stage], 30000);
  return /^(OK|ERR\|)/.test(r.out) && !r.out.startsWith('ERR|bad encoding') ? r : null;
}

// Quick check before Save / Run now. true = go on, false = stay in the editor.
async function reviewScript(verb, ctx) {
  const e = ctx || S.edit,
    session = new Set();
  for (;;) {
    const r = await reviewFindings(e.body, e.stage);
    if (!r)
      return confirmDialog(
        'The safety check could not run',
        'Nothing has looked this script over for dangerous commands. Only go on if you are sure what it does.',
        `${verb} anyway`,
        true
      );
    const bodyLines = e.body.split('\n');
    const fl = lines(r.out)
      .filter((l) => l.startsWith('F|'))
      .map((l) => {
        const f = l.split('|');
        const o = {
          sev: f[1],
          line: Number(f[2]) || 0,
          code: f[3],
          msg: dec(f[4] || '').trim(),
          fix: f[5] ? dec(f[5]) : null,
          fixStage: null,
        };
        if (o.code === 'stage' && e.stage === 'early') o.fixStage = 'post';
        o.key = `${o.code.replace(/[^a-z0-9_-]/g, '')}-${h36(o.msg)}`;
        return o;
      })
      .filter((f) => f.sev !== 'info' && !e.reviewIgn.includes(f.key) && !session.has(f.key));
    if (!fl.length) return true;
    RV.clear();
    const acts = [];
    const rows = fl.map((f) => {
      const lab = !f.line ? '' : e.mode === 'full' ? `Line ${f.line}` : `Command ${rowOfLine(f.line) + 1}`;
      const code =
        f.line && bodyLines[f.line - 1] != null
          ? `<code class="rv-code">${esc(bodyLines[f.line - 1].trim().slice(0, 140))}</code>`
          : '';
      const hasFix = f.fix || f.fixStage;
      const b = (label, val, cls) => {
        acts.push({ value: val, pos: 'none' });
        return `<button type="button" class="btn ${cls}" data-i="${acts.length - 1}">${esc(label)}</button>`;
      };
      return `<div class="rv-item ${f.sev}"><div class="rv-h"><span class="chip ${f.sev === 'danger' ? 'c-error' : 'c-warn'}">${icon(f.sev === 'danger' ? 'error' : 'warning')}${f.sev === 'danger' ? 'Danger' : 'Warning'}</span><span class="rv-line">${esc(lab)}</span></div>
        <div class="rv-msg">${esc(f.msg)}</div>${code}
        ${f.fix ? `<div class="rv-fix">Suggested: <code>${esc(f.fix.trim().slice(0, 140))}</code></div>` : f.fixStage ? '<div class="rv-fix">Suggested: use Post-boot</div>' : ''}
        <div class="rv-btns">${hasFix ? b('Fix', { a: 'fix', f }, 'tonal') : ''}${f.line ? b('Edit', { a: 'edit', f }, 'outlined') : ''}${b('Ignore', { a: 'ign', f }, 'text')}</div>
        ${ctx ? '' : `<label class="rv-never"><input type="checkbox" data-rvk="${f.key}"> Don't show this again for this script</label>`}</div>`;
    });
    acts.push({ label: 'Go back', value: false });
    acts.push({ label: `${verb} anyway`, value: true, kind: 'filled' });
    const v = await dialog({
      title: `${fl.length} thing${fl.length > 1 ? 's' : ''} to check`,
      html: `<div class="rv-list">${rows.join('')}</div>`,
      actions: acts,
    });
    const keep = (f) => {
      if (!ctx && RV.has(f.key) && !e.reviewIgn.includes(f.key)) {
        e.reviewIgn.push(f.key);
        e.ignDirty = true;
        e.dirty = true;
        updateSaveBtn();
      }
    };
    if (v === false || v == null) return false;
    if (v === true) {
      const bad = fl.filter((f) => f.sev === 'danger').length;
      if (
        bad &&
        !(await confirmDialog(
          'Dangerous commands',
          `${verb} with ${bad} dangerous item${bad > 1 ? 's' : ''} still in it? A mistake here can break the phone or stop it booting.`,
          `${verb} anyway`,
          true
        ))
      )
        continue;
      fl.forEach(keep);
      return true;
    }
    if (v.a === 'fix') {
      if (ctx) ctx.onFix(v.f);
      else applyFix(v.f);
      continue;
    }
    if (v.a === 'edit') {
      if (ctx) ctx.onEdit(v.f.line);
      else goToLine(v.f.line);
      return false;
    }
    if (v.a === 'ign') {
      if (
        v.f.sev === 'danger' &&
        !(await confirmDialog(
          'Ignore this danger?',
          'This could stop your phone from booting or damage your data. Ignore it anyway?',
          'Ignore anyway',
          true
        ))
      )
        continue;
      session.add(v.f.key);
      keep(v.f);
    }
  }
}

async function saveScript() {
  readEditFields();
  const e = S.edit;
  if (!e.name.trim()) {
    toast('Give the script a name first');
    $('#f-name').focus();
    return false;
  }
  if (!e.body.trim()) {
    toast('Add a command first');
    const f = $('.cmd-in') || $('#f-body');
    if (f) f.focus();
    return false;
  }
  if (byteLen(e.body) > MAX_BODY) {
    toast('That script is too long (90 KB max)');
    return false;
  }
  if (e.stage === 'early' && !e.ack && !S.hideEarly) {
    if (!(await earlyWarning())) return false;
  }
  e.ack = e.stage === 'early';
  if (e.check === 'verify' && !e.verify.trim()) {
    toast('Add a check command, or pick another check');
    const v = $('#f-verify');
    if (v) v.focus();
    return false;
  }
  if (!(await reviewScript('Save'))) return false;
  const id = e.id || e.tryId || makeId(e.name);
  const r = await bsr([
    'save',
    id,
    e.stage,
    e.enabled ? '1' : '0',
    enc(e.name.trim()),
    enc(e.body),
    String(e.timeout),
    String(e.retries),
    e.bg ? '1' : '0',
    e.check,
    enc(e.check === 'verify' ? e.verify.trim() : ''),
    enc(e.check === 'verify' ? e.expect : ''),
    String(e.waitMask),
    enc(e.waitCustom),
    String(e.waitLimit),
    e.waitFail ? '1' : '0',
    e.stage === 'post' ? String(e.delay) : '0',
    e.stage === 'post' && e.requirePrev ? '1' : '0',
    e.stop ? '1' : '0',
    e.nosign ? '1' : '0',
  ]);
  if (!r.ok || !r.out.startsWith('OK')) {
    toast(`Could not save: ${(r.out || r.err || 'unknown error').trim().slice(0, 120)}`);
    return false;
  }
  if (e.comment !== e.commentOrig) {
    const cr = await bsr(['meta', 'comment', id, enc(lines(e.comment).join('\n'))]);
    if (cr.out.startsWith('OK')) e.commentOrig = e.comment;
    else toast('Saved, but the comment could not be written');
  }
  if (e.hidden !== e.hiddenOrig) {
    const hr = await bsr(['meta', 'hide', id, e.hidden ? '1' : '0']);
    if (hr.out.startsWith('OK')) e.hiddenOrig = e.hidden;
    else toast('Saved, but the hide marker could not be written');
  }
  e.id = id;
  e.isNew = false;
  e.dirty = false;
  e.reason = e.enabled ? '' : e.reason;
  if (e.ignDirty) {
    if (await did('save your "don\'t show again" choices', ['ign', id, e.reviewIgn.join(',')])) e.ignDirty = false;
  }
  await loadSig();
  return true;
}

function moveCmd(i, d) {
  readEditFields();
  const e = S.edit,
    j = i + d;
  if (j < 0 || j >= e.cmds.length) return;
  [e.cmds[i], e.cmds[j]] = [e.cmds[j], e.cmds[i]];
  e.body = joinCommands(e.cmds);
  e.dirty = true;
  updateSaveBtn();
  paintCmds();
}

function paintRunResult(res) {
  const box = $('#run-result');
  if (!box) return;
  if (res.running) {
    box.innerHTML = `<div class="run-result"><div class="rr-head"><span class="spinner"></span><div class="rr-text">Running…</div></div></div>`;
    return;
  }
  if (S.edit && !res.running && res.state) {
    S.edit.failed = res.state === 'error';
    applyEditTone();
  }
  const logHTML = res.log
    ? `<div class="logbox wrap" style="margin:0;border:0;border-radius:0;max-height:260px">${logLinesHTML(res.log, true).html}</div>`
    : '';
  box.innerHTML = `<div class="run-result"><div class="rr-head"><span class="chip c-${res.state}">${icon(STATE_ICON[res.state] || 'schedule')}${STATE_LABEL[res.state] || res.state}</span>
    <div class="rr-text">${esc(res.detail)}</div></div>${logHTML}</div>`;
}

async function runNow() {
  readEditFields();
  const e = S.edit;
  if (!e.name.trim()) {
    toast('Give the script a name first');
    $('#f-name').focus();
    return;
  }
  if (!e.body.trim()) {
    toast('Add a command first');
    return;
  }
  if (e.check === 'verify' && !e.verify.trim()) {
    toast('Add a check command, or pick another check');
    return;
  }
  if (!(await reviewScript('Run'))) return;
  if (!e.id && !e.tryId) e.tryId = makeId(e.name);
  const id = e.id || e.tryId;
  e.result = { running: true };
  paintRunResult(e.result);
  e.tested = true;
  const r = await bsr(
    [
      'try',
      id,
      e.stage,
      enc(e.name.trim()),
      enc(e.body),
      String(e.timeout),
      String(e.retries),
      e.bg ? '1' : '0',
      e.check,
      enc(e.check === 'verify' ? e.verify.trim() : ''),
      enc(e.check === 'verify' ? e.expect : ''),
      e.stop ? '1' : '0',
    ],
    330000
  );
  const line = lines(r.out).find((l) => l.startsWith('R|'));
  if (!line) {
    e.result = {
      state: 'error',
      detail:
        r.fatal === 'TIMEOUT'
          ? 'Still running after 5 minutes; check the log later.'
          : (r.out || r.err || 'The run did not report a result.').slice(0, 200),
      log: '',
    };
  } else {
    const f = line.split('|');
    const lg = await bsr(['log', 'test', `${id}.log`, '60']);
    const body = lines(lg.out).filter((l) => !l.startsWith('META|') && !l.startsWith('ERR|'))[0] || '';
    e.result = { state: f[1], detail: dec(f[3] || '').trim(), log: dec(body) };
  }
  await ensurePatterns();
  paintRunResult(e.result);
  loadHome();
}
