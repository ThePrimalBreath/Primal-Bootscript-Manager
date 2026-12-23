/* config.js
   Settings keys, defaults and the backend path. */
'use strict';
const BSR = '/data/adb/modules/primal-bootscript-manager/bin/pbsr';
const SETTING_KEYS = [
  'GUARD',
  'GUARD_THRESHOLD',
  'GUARD_SCOPE',
  'GUARD_ACTION',
  'NOTIFY',
  'BOOT_TIMEOUT',
  'POST_WAIT',
  'RADIO_TIMEOUT',
  'POST_DELAY',
  'EARLY_TIMEOUT',
  'EARLY_BUDGET',
  'STANDARD_TIMEOUT',
  'POST_TIMEOUT',
  'RETRY_DELAY',
  'LOG_MAX_KB',
  'LOG_KEEP_BOOTS',
  'LOG_KEEP_DAYS',
  'LOG_SAVED_MAX',
  'LOG_SAVED_DAYS',
  'WAIT_MASK',
  'WIPE_ON_UNINSTALL',
  'TRASH_DAYS',
  'SNAPSHOT_KEEP',
];
// Same limits the backend enforces.
const RANGE = {
  TRASH_DAYS: [1, 90],
  BOOT_TIMEOUT: [30, 1800],
  LOG_MAX_KB: [64, 10240],
  RADIO_TIMEOUT: [5, 900],
  POST_DELAY: [0, 300],
  EARLY_TIMEOUT: [1, 9],
  EARLY_BUDGET: [1, 8],
  STANDARD_TIMEOUT: [1, 3600],
  POST_TIMEOUT: [1, 3600],
  RETRY_DELAY: [0, 60],
  LOG_KEEP_BOOTS: [0, 100],
  LOG_KEEP_DAYS: [0, 365],
  LOG_SAVED_MAX: [0, 500],
  LOG_SAVED_DAYS: [0, 365],
};

/* Display font (Morpheus): decoded from font.js in memory; falls back to the system font if anything fails. */
(async () => {
  try {
    const [k, b] = window.__pbf || [];
    if (!k || !b) return;
    const key = new Uint8Array(k.match(/../g).map((h) => parseInt(h, 16)));
    const raw = atob(b),
      n = raw.length,
      u = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) u[i] = raw.charCodeAt(n - 1 - i) ^ key[i % key.length] ^ ((i * 7) & 255);
    const face = new FontFace('PBMorpheus', u.buffer);
    await face.load();
    document.fonts.add(face);
    document.documentElement.classList.add('mf-on');
  } catch {
    /* keep the system font */
  }
})();

const STAGES = [
  {
    id: 'early',
    icon: 'bolt',
    title: 'Super early boot',
    sub: 'Before Android starts. Blocks boot, so keep it quick.',
    long: 'Runs before Android starts (post-fs-data). KernelSU and APatch stop this stage after 10 seconds, so the whole stage gets a short time budget.',
  },
  {
    id: 'standard',
    icon: 'play',
    title: 'Standard',
    sub: 'Runs alongside the system as it starts.',
    long: 'Runs while Android is starting up (late start), in parallel with the rest of boot. Android services like settings and pm may not be ready yet.',
  },
  {
    id: 'post',
    icon: 'signal',
    title: 'Post-boot',
    sub: 'After Android has finished booting.',
    long: "Runs when Android reports that boot has finished (the root manager's boot-completed stage). settings, pm, cmd and the other system services are ready.",
  },
];

const STATE_LABEL = {
  ok: 'OK',
  warn: 'Unverified',
  error: 'Failed',
  pending: 'Pending',
  disabled: 'Disabled',
  ran: 'Ran',
  running: 'Running',
  skipped: 'Skipped',
};
const STATE_ICON = {
  ok: 'check',
  warn: 'warning',
  error: 'error',
  pending: 'schedule',
  disabled: 'block',
  ran: 'schedule',
  running: 'schedule',
  skipped: 'block',
};

const P = {
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  drag: 'M11 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm-2-8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6 4c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  check:
    'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  error: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z',
  warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  schedule:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  block:
    'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9C4.63 15.55 4 13.85 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1C19.37 8.45 20 10.15 20 12c0 4.42-3.58 8-8 8z',
  logs: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  refresh:
    'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
  del: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  play: 'M10 16.5l6-4.5-6-4.5v9zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  run: 'M8 5v14l11-7z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  down: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
  bolt: 'M7 2v11h3v9l7-12h-4l4-8z',
  signal: 'M17 4h3v16h-3V4zM5 14h3v6H5v-6zm6-5h3v11h-3V9z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  power:
    'M13 3h-2v10h2V3zm4.83 2.17l-1.42 1.42C17.99 7.86 19 9.81 19 12c0 3.87-3.13 7-7 7s-7-3.13-7-7c0-2.19 1.01-4.14 2.58-5.42L6.17 5.17C4.23 6.82 3 9.26 3 12c0 4.97 4.03 9 9 9s9-4.03 9-9c0-2.74-1.23-5.18-3.17-6.83z',
  paste:
    'M19 2h-4.18C14.4.84 13.3 0 12 0S9.6.84 9.18 2H5c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 18H5V4h2v3h10V4h2v16z',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
