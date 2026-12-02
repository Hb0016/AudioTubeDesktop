const { app, BrowserWindow, Tray, Menu, globalShortcut, nativeImage, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// Look like normal Chrome (not "Electron")
app.userAgentFallback = app.userAgentFallback.replace(/\s(Electron|audio-tube)\/\S+/gi, '');

// Keep audio running when the window is hidden or minimised
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const HOME = 'https://music.youtube.com';

// ---------- Settings (saved in the app's user-data folder) ----------
const DEFAULTS = { audioOnly: false, keepAlive: true };
let settings = { ...DEFAULTS };
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch (e) {}
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify(settings)); } catch (e) {}
}

// ---------- Scripts injected into the YouTube Music page ----------
// Installed once per page load. Behaviour is switched live via window.__atKeep / window.__atAudio.
const INSTALL_JS = `
(function () {
  if (window.__atInstalled) return;
  window.__atInstalled = true;
  window.__atKeep = true;
  window.__atAudio = false;
  try {
    var hiddenGet = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden').get;
    var visGet = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState').get;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: function () { return window.__atKeep ? false : hiddenGet.call(document); }
    });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: function () { return window.__atKeep ? 'visible' : visGet.call(document); }
    });
    document.addEventListener('visibilitychange', function (e) { if (window.__atKeep) e.stopImmediatePropagation(); }, true);
    window.addEventListener('blur', function (e) { if (window.__atKeep) e.stopImmediatePropagation(); }, true);
  } catch (e) {}
  setInterval(function () {
    if (!window.__atAudio) return;
    try {
      var p = document.getElementById('movie_player');
      if (p && p.setPlaybackQualityRange) p.setPlaybackQualityRange('tiny', 'tiny');
    } catch (e) {}
  }, 3000);
})();
`;

const AUDIO_ONLY_CSS = `
  video { visibility: hidden !important; }
  #movie_player, .html5-video-player, ytmusic-player { background: #000 !important; }
  #movie_player::after {
    content: "🎧 Audio only";
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
    color: #fff; font: 600 20px system-ui, sans-serif; pointer-events: none;
  }
`;

const TOGGLE_JS = "(function(){var v=document.querySelector('video');if(v){if(v.paused){v.play();}else{v.pause();}}})();";
const NEXT_JS = "(function(){var b=document.querySelector('.next-button');if(b){b.click();}})();";
const PREV_JS = "(function(){var b=document.querySelector('.previous-button');if(b){b.click();}})();";

let win = null;
let settingsWin = null;
let tray = null;
let quitting = false;
let cssKey = null;

function run(js) {
  if (win && !win.isDestroyed()) return win.webContents.executeJavaScript(js).catch(() => {});
  return Promise.resolve();
}

// Push the current settings into the page (no reload needed)
function applySettings() {
  if (!win || win.isDestroyed()) return;
  run(`window.__atKeep = ${settings.keepAlive}; window.__atAudio = ${settings.audioOnly};`);
  if (settings.audioOnly && !cssKey) {
    cssKey = 'pending';
    win.webContents.insertCSS(AUDIO_ONLY_CSS).then((k) => {
      if (settings.audioOnly) { cssKey = k; }
      else { win.webContents.removeCSS(k).catch(() => {}); cssKey = null; }
    }).catch(() => { cssKey = null; });
  } else if (!settings.audioOnly && cssKey && cssKey !== 'pending') {
    win.webContents.removeCSS(cssKey).catch(() => {});
    cssKey = null;
  }
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show();
    settingsWin.focus();
    return;
  }
  settingsWin = new BrowserWindow({
    width: 340,
    height: 290,
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: 'Audio Tube Settings',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    parent: win && win.isVisible() ? win : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  settingsWin.setMenuBarVisibility(false);
  settingsWin.loadFile(path.join(__dirname, 'settings.html'));
  settingsWin.on('closed', () => { settingsWin = null; });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#000000',
    title: 'Audio Tube',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.setMenuBarVisibility(false);

  // Full page loads wipe injected CSS/scripts, so set them up again
  win.webContents.on('dom-ready', () => {
    cssKey = null;
    run(INSTALL_JS).then(applySettings);
  });

  // Ctrl+, (Cmd+, on Mac) opens Settings
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && (input.control || input.meta) && input.key === ',') {
      e.preventDefault();
      openSettings();
    }
  });

  // Keep YouTube / Google pages inside the app, open everything else in the browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const h = new URL(url).hostname;
      if (/(^|\.)(youtube\.com|youtu\.be|google\.com)$/.test(h)) return { action: 'allow' };
    } catch (e) {}
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Closing the window hides it to the tray so music keeps playing
  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });

  win.loadURL(HOME);
}

function createTray() {
  const img = nativeImage
    .createFromPath(path.join(__dirname, 'assets', 'icon.png'))
    .resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('Audio Tube');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show', click: showWindow },
      { label: 'Play / Pause', click: () => run(TOGGLE_JS) },
      { label: 'Next', click: () => run(NEXT_JS) },
      { label: 'Previous', click: () => run(PREV_JS) },
      { type: 'separator' },
      { label: 'Settings…', click: openSettings },
      { type: 'separator' },
      { label: 'Quit', click: () => { quitting = true; app.quit(); } }
    ])
  );
  tray.on('click', showWindow);
}

ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:set', (e, key, value) => {
  if (Object.prototype.hasOwnProperty.call(DEFAULTS, key) && typeof value === 'boolean') {
    settings[key] = value;
    saveSettings();
    applySettings();
  }
  return settings;
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    loadSettings();
    createWindow();
    createTray();
    globalShortcut.register('MediaPlayPause', () => run(TOGGLE_JS));
    globalShortcut.register('MediaNextTrack', () => run(NEXT_JS));
    globalShortcut.register('MediaPreviousTrack', () => run(PREV_JS));
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => { /* stay alive in the tray */ });
}
