/* logs.js
   Logs page. */
'use strict';
// o: { boot: boot.log rules, query, errorsOnly, start: number of the first line }
function logLinesHTML(text, tail, o = {}) {
  const arr = String(text).replace(/\n$/, '').split('\n');
  const start = o.start || 1;
  const q = (o.query || '').toLowerCase();
  let errs = 0,
    shown = 0;
  const html = arr
    .map((t, i) => {
      let cls = '';
      if (/^=== PBSR run /.test(t)) cls = 'sep';
      else if (o.boot) {
        if (/ ERROR /.test(t)) cls = 'err';
        else if (/ WARN /.test(t)) cls = 'warn';
      } else if (isErrLine(t)) cls = 'err';
      else if (/^\[pbsr\]/.test(t)) cls = 'bsr';
      if (cls === 'err') errs += 1;
      if (o.errorsOnly && cls !== 'err') return '';
      if (q && !t.toLowerCase().includes(q)) return '';
      shown += 1;
      let tx = esc(t) || ' ';
      if (q) {
        const re = new RegExp(
          q
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;'),
          'gi'
        );
        tx = tx.replace(re, (m) => `<mark>${m}</mark>`);
      }
      return `<div class="ln ${cls}"><span class="n">${start + i}</span><span class="t">${tx}</span></div>`;
    })
    .join('');
  return { html, errs, count: arr.length, shown };
}

async function loadLogs() {
  const r = await bsr(['logs']);
  S.logs = lines(r.out)
    .filter((l) => l.startsWith('L|'))
    .map((l) => {
      const f = l.split('|');
      return {
        kind: f[1],
        name: f[2],
        size: Number(f[3]) || 0,
        mtime: f[4],
        errs: Number(f[5]) || 0,
        label: dec(f[6] || ''),
      };
    });
}

function logTitle(l) {
  if (l.kind === 'boot') return l.name === 'trace.log' ? 'Trace log' : 'Boot log';
  if (l.kind === 'script') return l.label || l.name;
  if (l.kind === 'archive') {
    const f = l.name.split('/')[1] || l.name;
    return f === 'boot.log' ? 'Boot log' : f === 'trace.log' ? 'Trace log' : l.label || f;
  }
  return l.name;
}

function logItemHTML(l) {
  const err = l.errs > 0;
  return `<button class="list-item ${err ? 'has-err' : ''}" data-act="open-log" data-kind="${esc(l.kind)}" data-name="${esc(l.name)}">
    <div class="li-main"><div class="li-title">${esc(logTitle(l))}</div><div class="li-sub">${fmtSize(l.size)} · ${esc(fmtDateTime(l.mtime))}</div></div>
    ${err ? `<span class="chip c-error">${icon('error')}${l.errs} error${l.errs > 1 ? 's' : ''}</span>` : `<span class="chip c-ok">${icon('check')}Clean</span>`}
  </button>`;
}

function archiveGroupsHTML(arr) {
  const groups = new Map();
  for (const l of arr) {
    const k = l.name.split('/')[0];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  return [...groups.entries()]
    .map(([k, items]) => {
      const e = items.reduce((a, l) => a + l.errs, 0);
      items.sort((a, b) => (a.name.endsWith('/boot.log') ? -1 : b.name.endsWith('/boot.log') ? 1 : 0));
      return `<details class="boot-group ${e ? 'has-err' : ''}"><summary><span class="bg-title">${esc(fmtDateTime(k))}</span>
      ${e ? `<span class="chip c-error">${icon('error')}${e}</span>` : `<span class="chip c-ok">${icon('check')}Clean</span>`}</summary>
      ${items.map(logItemHTML).join('')}</details>`;
    })
    .join('');
}

function renderLogs() {
  const draw = () => {
    const L = S.logs || [];
    const sec = (title, arr) =>
      arr.length
        ? `<div class="section-label">${title}</div><div class="card" style="padding:10px">${arr.map(logItemHTML).join('')}</div>`
        : '';
    const arch = L.filter((l) => l.kind === 'archive');
    app.innerHTML = `${topbarBack('Logs', `<button class="btn-circle" data-act="logs-refresh" aria-label="Refresh">${icon('refresh')}</button>`)}
    <div class="wrap">
      <div class="logbar"><button class="btn filled" data-act="paste">${icon('paste')}Paste a log</button></div>
      ${S.logs === null ? '<div class="center-msg"><span class="spinner"></span></div>' : ''}
      ${S.logs && !L.length ? '<div class="center-msg">No logs yet. They appear after the first boot with scripts, or when you run one.</div>' : ''}
      ${sec(
        'Boot',
        L.filter((l) => l.kind === 'boot')
      )}
      ${sec(
        'Scripts, this boot',
        L.filter((l) => l.kind === 'script')
      )}
      ${sec(
        'Saved and pasted',
        L.filter((l) => l.kind === 'saved')
      )}
      ${arch.length ? `<div class="section-label">Earlier boots</div><div class="card" style="padding:10px">${archiveGroupsHTML(arch)}</div>` : ''}
    </div>`;
  };
  draw();
  ensurePatterns()
    .then(loadLogs)
    .then(() => {
      if (cur().view === 'logs') draw();
    });
}

async function openLog(kind, name) {
  go('logview', { kind, name, data: null, wrap: false });
}

async function loadLogData(p) {
  const r = await bsr(['log', p.kind, p.name, '3000']);
  const ls = lines(r.out);
  const meta = (ls.find((l) => l.startsWith('META|')) || 'META|0|3000').split('|');
  const body = ls.find((l) => !l.startsWith('META|') && !l.startsWith('ERR|')) || '';
  p.total = Number(meta[1]) || 0;
  p.max = Number(meta[2]) || 3000;
  p.text = dec(body);
  p.missing = ls.some((l) => l.startsWith('ERR|'));
  p.data = true;
}

const isBootLog = (p) => p.kind === 'boot' || (p.kind === 'archive' && p.name.endsWith('/boot.log'));

function paintLogBox() {
  const p = cur().params;
  const box = $('#logbox');
  if (!box || (!p.text && p.text !== '')) return;
  const res = logLinesHTML(p.text, true, {
    boot: isBootLog(p),
    query: p.q,
    errorsOnly: p.onlyErr,
    start: Math.max(1, p.total - String(p.text).replace(/\n$/, '').split('\n').length + 1),
  });
  box.innerHTML = res.html || '<div class="center-msg">Nothing matches.</div>';
  const c = $('#lv-count');
  if (c)
    c.textContent = p.q || p.onlyErr ? `${res.shown} matching line${res.shown === 1 ? '' : 's'}` : `${p.total} lines`;
  p.errIdx = null;
}

function renderLogView() {
  const p = cur().params;
  const draw = () => {
    const canDel = p.kind === 'saved' || p.kind === 'archive';
    const right = canDel
      ? `<button class="btn-circle" data-act="del-log" aria-label="Delete log">${icon('del')}</button>`
      : '<span class="spacer-48"></span>';
    const title =
      p.kind === 'script' ? (S.scripts.find((s) => `${s.id}.log` === p.name) || {}).name || p.name : logTitle(p);
    let body = '<div class="center-msg"><span class="spinner"></span></div>';
    let bar = '';
    if (p.data) {
      if (p.missing) body = '<div class="center-msg">This log no longer exists.</div>';
      else {
        const res = logLinesHTML(p.text, true, { boot: isBootLog(p) });
        p.errs = res.errs;
        const trunc = p.total > p.max ? `showing the last ${p.max} of ${p.total} lines` : `${p.total} lines`;
        bar = `<div class="logbar">
          ${res.errs ? `<span class="chip c-error">${icon('error')}${res.errs} error line${res.errs > 1 ? 's' : ''}</span>` : `<span class="chip c-ok">${icon('check')}No errors found</span>`}
          <span class="muted" id="lv-count">${esc(trunc)}</span></div>
          <div class="logbar"><input type="search" id="lv-q" class="lv-search" placeholder="Search this log" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(p.q || '')}"></div>
          <div class="logbar">
            <label class="chipbtn ${p.onlyErr ? 'sel' : ''}"><input type="checkbox" id="lv-err" ${p.onlyErr ? 'checked' : ''}>Errors only</label>
            ${res.errs && !p.onlyErr ? `<button class="btn tonal" data-act="next-err">${icon('down')}Next error</button>` : ''}
            <button class="btn outlined" data-act="copy-log">${icon('copy')}Copy</button>
            <button class="btn outlined" data-act="export-log">Export</button>
            <button class="btn outlined" data-act="wrap-log">${p.wrap ? 'No wrap' : 'Wrap lines'}</button>
          </div>`;
        body = `<div class="logbox ${p.wrap ? 'wrap' : ''}" id="logbox">${res.html}</div>`;
      }
    }
    app.innerHTML = `${topbarBack(title || 'Log', right)}<div class="wrap">${bar}${body}</div>`;
    if (p.data && !p.missing && (p.q || p.onlyErr)) paintLogBox();
  };
  draw();
  if (!p.data) {
    ensurePatterns()
      .then(() => loadLogData(p))
      .then(() => {
        if (cur().params === p) {
          draw();
          const b = $('#logbox');
          if (b) b.scrollTop = b.scrollHeight;
        }
      });
  } else {
    const b = $('#logbox');
    if (b && p.scroll != null) b.scrollTop = p.scroll;
  }
}

function nextError() {
  const box = $('#logbox');
  if (!box) return;
  const errs = $$('.ln.err', box);
  if (!errs.length) return;
  const p = cur().params;
  p.errIdx = p.errIdx == null ? 0 : (p.errIdx + 1) % errs.length;
  $$('.ln.cur', box).forEach((x) => x.classList.remove('cur'));
  const el = errs[p.errIdx];
  el.classList.add('cur');
  box.scrollTop = el.offsetTop - box.clientHeight / 2;
}

/* ---- paste a log ---- */
function renderPaste() {
  app.innerHTML = `${topbarBack('Paste a log')}
  <div class="form">
    <p class="muted" style="margin:0 4px 16px">Paste any log (logcat, dmesg, script output). It is saved into the module's log folder, scanned for errors, and the error lines are highlighted in red.</p>
    <label class="field"><span>Name (optional)</span><input type="text" id="p-name" maxlength="60" placeholder="e.g. dmesg after boot" autocomplete="off"></label>
    <label class="field"><span>Log text</span><textarea id="p-text" class="wrapit" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" rows="14" placeholder="Paste here"></textarea></label>
    <div class="form-actions"><button class="btn filled grow" data-act="scan-save">Scan &amp; save</button>
      <button class="btn outlined" data-act="paste-clip">${icon('paste')}Paste from clipboard</button></div>
  </div>`;
}

async function scanAndSave() {
  const text = $('#p-text').value;
  if (!text.trim()) {
    toast('Paste something first');
    return;
  }
  const name = $('#p-name').value.trim();
  const btn = $('[data-act="scan-save"]');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Saving…';
  const parts = chunks(text, 45000);
  let file = '';
  const first = await bsr(['savelog', enc(name), enc(parts[0]), 'new']);
  const f1 = lines(first.out).find((l) => l.startsWith('F|'));
  if (!f1) {
    toast(`Could not save: ${(first.out || first.err).trim().slice(0, 100)}`);
    btn.disabled = false;
    btn.textContent = 'Scan & save';
    return;
  }
  file = f1.split('|')[1];
  for (let i = 1; i < parts.length; i += 1) {
    const r = await bsr(['savelog', enc(''), enc(parts[i]), 'append', file]);
    if (!r.ok) {
      toast('Saving stopped part-way');
      break;
    }
  }
  await ensurePatterns();
  const errs = logLinesHTML(text, true).errs;
  S.stack.pop(); // replace the paste page with the viewer
  S.stack.push({ view: 'logview', params: { kind: 'saved', name: file, data: null, wrap: false } });
  render();
  toast(
    errs ? `Saved as ${file}: ${errs} error line${errs > 1 ? 's' : ''} found` : `Saved as ${file}: no errors found`
  );
}
