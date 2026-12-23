/* util.js
   Small helpers: escaping, base64, formatting, DOM shortcuts. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const app = $('#app');

const esc = (s) =>
  String(s == null ? '' : s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

function enc(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function dec(s) {
  try {
    const bin = atob(String(s || '').replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return '';
  }
}
function chunks(text, size) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    let end = Math.min(i + size, text.length);
    const c = text.charCodeAt(end - 1);
    if (end < text.length && c >= 0xd800 && c <= 0xdbff) end -= 1; // don't split a surrogate pair
    out.push(text.slice(i, end));
    i = end;
  }
  return out.length ? out : [''];
}
const pad = (n) => String(n).padStart(2, '0');
// Times before Nov 2023 mean the phone's clock was not set yet (e.g. 1970): never show them.
const CLOCK_MIN = 1700000000;
function fmtDateTime(epoch) {
  if (!epoch) return '';
  if (!(Number(epoch) >= CLOCK_MIN)) return 'time unknown';
  const d = new Date(Number(epoch) * 1000);
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}
function fmtClock(epoch) {
  if (!epoch) return '';
  if (!(Number(epoch) >= CLOCK_MIN)) return '';
  return new Date(Number(epoch) * 1000).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}
function fmtSize(n) {
  n = Number(n) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}
function stamp() {
  const d = new Date();
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}
function makeId(name) {
  const base =
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'script';
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}
const lines = (s) =>
  String(s || '')
    .split('\n')
    .map((l) => l.replace(/\r$/, ''))
    .filter((l) => l !== '');
const stageOf = (id) => STAGES.find((s) => s.id === id) || STAGES[1];

let snackTimer = 0;
function toast(msg, ms = 3200) {
  const el = $('#snack');
  el.textContent = msg;
  el.classList.remove('has-act');
  el.classList.add('show');
  clearTimeout(snackTimer);
  snackTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function hideToast() {
  clearTimeout(snackTimer);
  const el = $('#snack');
  if (el) el.classList.remove('show', 'has-act');
}

function toastUndo(msg, fn) {
  const el = $('#snack');
  el.innerHTML = `<span>${esc(msg)}</span><button class="snack-act" type="button">Undo</button>`;
  el.classList.add('show', 'has-act');
  clearTimeout(snackTimer);
  const done = () => {
    el.classList.remove('show', 'has-act');
  };
  el.querySelector('button').onclick = () => {
    done();
    fn();
  };
  snackTimer = setTimeout(done, 7000);
}

let dialogBack = null; // Android's Back closes an open dialog the way its Cancel does
function dialog({ title, body, html, actions, close }) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    const above = actions.map((a, i) => [a, i]).filter(([a]) => a.pos === 'above');
    const below = actions.map((a, i) => [a, i]).filter(([a]) => a.pos !== 'above' && a.pos !== 'none');
    const btn = ([a, i]) => `<button class="btn ${a.kind || 'text'}" data-i="${i}">${esc(a.label)}</button>`;
    root.innerHTML = `<div class="scrim"><div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      ${close ? `<button class="d-close" data-i="x" aria-label="Close">${icon('close')}</button>` : ''}
      <h3>${esc(title)}</h3>${body ? `<div class="d-body">${esc(body)}</div>` : ''}${html || ''}
      ${above.length ? `<div class="d-above">${above.map(btn).join('')}</div>` : ''}
      <div class="d-actions">${below.map(btn).join('')}</div>
    </div></div>`;
    const no = actions.find((a) => a.value == null || a.value === false || ['cancel', 'keep'].includes(a.value));
    dialogBack = () => {
      root.onclick = null;
      root.innerHTML = '';
      dialogBack = null;
      resolve(no || actions.length > 1 ? (no || { value: null }).value : actions[0].value);
    };
    root.onclick = (ev) => {
      const b = ev.target.closest('[data-i]');
      if (!b) return;
      dialogBack = null;
      root.onclick = null;
      root.innerHTML = '';
      resolve(b.dataset.i === 'x' ? null : actions[Number(b.dataset.i)].value);
    };
  });
}
const confirmDialog = (title, body, okLabel = 'OK', danger = false) =>
  dialog({
    title,
    body,
    actions: [
      { label: 'Cancel', value: false },
      { label: okLabel, value: true, kind: danger ? 'danger-filled' : 'filled' },
    ],
  });

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      /* ignore */
    }
    ta.remove();
  }
  toast('Copied');
}
