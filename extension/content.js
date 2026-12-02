// Runs in the extension's own world: reads options and applies them.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const DEFAULTS = { audioOnly: false, keepAlive: true };
  const root = document.documentElement;

  const CSS = `
    video { visibility: hidden !important; }
    #movie_player, .html5-video-player, ytmusic-player { background: #000 !important; }
    #movie_player::after {
      content: "🎧 Audio only";
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      color: #fff; font: 600 20px system-ui, sans-serif; pointer-events: none;
    }
  `;

  function apply(s) {
    root.dataset.atKeep = s.keepAlive ? '1' : '0';
    root.dataset.atAudio = s.audioOnly ? '1' : '0';
    let st = document.getElementById('audiotube-style');
    if (s.audioOnly) {
      if (!st) {
        st = document.createElement('style');
        st.id = 'audiotube-style';
        st.textContent = CSS;
        (document.head || root).appendChild(st);
      }
    } else if (st) {
      st.remove();
    }
  }

  api.storage.sync.get(DEFAULTS, apply);
  api.storage.onChanged.addListener(() => api.storage.sync.get(DEFAULTS, apply));
})();
