/* backend.js
   Calls into the module engine (bin/pbsr) through ksu.exec. */
'use strict';
let cbSeq = 0;
function execRaw(cmd, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    if (!window.ksu || typeof window.ksu.exec !== 'function') {
      reject(new Error('NO_KSU'));
      return;
    }
    const name = `bsr_cb_${Date.now()}_${cbSeq++}`;
    const timer = setTimeout(() => {
      delete window[name];
      reject(new Error('TIMEOUT'));
    }, timeoutMs);
    window[name] = (errno, stdout, stderr) => {
      clearTimeout(timer);
      delete window[name];
      resolve({ errno, stdout: stdout || '', stderr: stderr || '' });
    };
    try {
      window.ksu.exec(cmd, JSON.stringify({}), name);
    } catch (e) {
      clearTimeout(timer);
      delete window[name];
      reject(e);
    }
  });
}
// For actions that change something: true only when the engine confirmed it, otherwise the reason is shown.
async function did(what, args, timeoutMs) {
  const r = await bsr(args, timeoutMs);
  if (r.ok && r.out.startsWith('OK')) return true;
  const why = r.out.startsWith('ERR|') ? r.out.slice(4) : r.err || r.out || 'no answer from the module';
  toast(`Could not ${what}: ${why.trim().slice(0, 120)}`, 7000);
  return false;
}
// The whole engine call is one argument for Linux, which allows 128 KB; base64 adds a third.
const MAX_BODY = 90000;
const byteLen = (s) => new Blob([s]).size;
const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

async function bsr(args, timeoutMs) {
  const cmd = `sh ${q(BSR)} ${args.map(q).join(' ')}`;
  try {
    const r = await execRaw(cmd, timeoutMs);
    return { ok: Number(r.errno) === 0, out: r.stdout, err: r.stderr, errno: r.errno };
  } catch (e) {
    return { ok: false, out: '', err: e.message, errno: -1, fatal: e.message };
  }
}
