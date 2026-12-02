// Runs inside the page itself (MAIN world).
(() => {
  const root = () => document.documentElement;
  const keep = () => { const r = root(); return !r || r.dataset.atKeep !== '0'; };

  const hiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
  const visDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');

  // Keep-playing option: make the page believe the tab is always visible
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get() { return keep() ? false : hiddenDesc.get.call(document); }
  });
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get() { return keep() ? 'visible' : visDesc.get.call(document); }
  });
  document.addEventListener('visibilitychange', (e) => { if (keep()) e.stopImmediatePropagation(); }, true);
  window.addEventListener('blur', (e) => { if (keep()) e.stopImmediatePropagation(); }, true);

  // Audio-only option: ask YouTube for the lowest video quality to save data
  setInterval(() => {
    const r = root();
    if (!r || r.dataset.atAudio !== '1') return;
    try {
      const p = document.getElementById('movie_player');
      if (p && p.setPlaybackQualityRange) p.setPlaybackQualityRange('tiny', 'tiny');
    } catch (e) {}
  }, 3000);
})();
