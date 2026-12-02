const api = globalThis.browser || globalThis.chrome;
const DEFAULTS = { audioOnly: false, keepAlive: true };
const ids = ['audioOnly', 'keepAlive'];

api.storage.sync.get(DEFAULTS, (s) => {
  ids.forEach((id) => { document.getElementById(id).checked = !!s[id]; });
});
ids.forEach((id) => {
  document.getElementById(id).addEventListener('change', (e) => {
    api.storage.sync.set({ [id]: e.target.checked });
  });
});
