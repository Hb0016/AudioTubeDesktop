const { app, BrowserWindow, Tray, Menu, globalShortcut, nativeImage, shell } = require('electron');
const path = require('path');

// Look like normal Chrome (not "Electron")
app.userAgentFallback = app.userAgentFallback.replace(/\s(Electron|audio-tube)\/\S+/gi, '');

// Keep audio running when the window is hidden or minimised
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const HOME = 'https://music.youtube.com';

// Makes the page believe it is always visible so it does not pause itself.
const KEEP_ALIVE_JS = `
(function () {
  try {
    Object.defineProperty(document, 'hidden', { get: function () { return false; }, configurable: true });
    Object.defineProperty(document, 'visibilityState', { get: function () { return 'visible'; }, configurable: true });
    document.addEventListener('visibilitychange', function (e) { e.stopImmediatePropagation(); }, true);
    window.addEventListener('blur', function (e) { e.stopImmediatePropagation(); }, true);
  } catch (e) {}
})();
`;
const TOGGLE_JS = "(function(){var v=document.querySelector('video');if(v){if(v.paused){v.play();}else{v.pause();}}})();";
const NEXT_JS = "(function(){var b=document.querySelector('.next-button');if(b){b.click();}})();";
const PREV_JS = "(function(){var b=document.querySelector('.previous-button');if(b){b.click();}})();";

let win = null;
let tray = null;
let quitting = false;

function run(js) {
  if (win && !win.isDestroyed()) win.webContents.executeJavaScript(js).catch(() => {});
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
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

  win.webContents.on('dom-ready', () => run(KEEP_ALIVE_JS));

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
      { label: 'Quit', click: () => { quitting = true; app.quit(); } }
    ])
  );
  tray.on('click', showWindow);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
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
