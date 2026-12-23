/* nav.js
   Page navigation and the Android back-button stack. */
'use strict';
const cur = () => S.stack[S.stack.length - 1];

function go(view, params = {}) {
  if (cur().view === 'home') S.homeScroll = window.scrollY;
  S.stack.push({ view, params });
  render();
}
async function canLeave() {
  if (cur().view === 'edit' && S.edit && S.edit.dirty) {
    const v = await dialog({
      title: 'Unsaved changes',
      body: 'You have unsaved changes to this script.',
      actions: [
        { label: 'Keep editing', value: 'keep' },
        { label: 'Discard', value: 'discard', kind: 'danger-filled' },
        { label: 'Save', value: 'save', kind: 'filled' },
      ],
    });
    if (v === 'save') return saveScript();
    return v === 'discard';
  }
  return true;
}
async function back() {
  if (S.stack.length <= 1) return;
  if (!(await canLeave())) return;
  const left = S.stack.pop();
  if (left && ['edit', 'settings', 'paste'].includes(left.view)) S.homeDirty = true;
  render();
}
window.addEventListener('popstate', async () => {
  if (dialogBack) {
    history.pushState({ app: 1 }, '');
    dialogBack();
    return;
  }
  if (S.stack.length > 1) {
    history.pushState({ app: 1 }, '');
    await back();
  } else {
    history.back();
  }
});

function render() {
  const v = cur().view;
  ({
    home: renderHome,
    edit: renderEdit,
    logs: renderLogs,
    logview: renderLogView,
    paste: renderPaste,
    settings: renderSettings,
  })[v]();
  window.scrollTo(0, v === 'home' ? S.homeScroll : 0);
  applyEditTone();
}

const topbarBack = (title, right = '<span class="spacer-48"></span>') =>
  `<header class="topbar"><button class="btn-circle" data-act="back" aria-label="Back">${icon('back')}</button><h1>${esc(title)}</h1>${right}</header>`;
