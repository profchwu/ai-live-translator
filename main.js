// Electron 桌面版：主視窗 + 永遠置頂、可穿透點擊的浮動字幕視窗
const { app, BrowserWindow, ipcMain, screen, session, desktopCapturer, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWin = null;
let overlay = null;
let overlayCfg = { position: 'bottom', fontSize: 32, visible: true, widthRatio: 0.8 };

function overlayBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  // 直式（左／右）：約佔螢幕寬度 25%，整個高度
  if (overlayCfg.position === 'left' || overlayCfg.position === 'right') {
    const w = Math.round(wa.width * 0.25);
    return { x: overlayCfg.position === 'left' ? wa.x + 8 : wa.x + wa.width - w - 8, y: wa.y + 8, width: w, height: wa.height - 16 };
  }
  const width = Math.round(wa.width * overlayCfg.widthRatio);
  const height = Math.round(overlayCfg.fontSize * 3.6 + 40);
  const x = wa.x + Math.round((wa.width - width) / 2);
  const y = overlayCfg.position === 'top' ? wa.y + 12 : wa.y + wa.height - height - 12;
  return { x, y, width, height };
}

function createOverlay() {
  overlay = new BrowserWindow({
    ...overlayBounds(),
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(true); // 滑鼠可穿透，不影響下方的 Meet / PPT 操作
  overlay.loadFile('overlay.html');
}

function createMain() {
  mainWin = new BrowserWindow({
    width: 1320, height: 860,
    title: 'AI 即時翻譯',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  // 安全：不允許在 App 裡開新視窗或跳到其他網址，外部連結交給系統瀏覽器
  mainWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  mainWin.webContents.on('will-navigate', (e) => e.preventDefault());
  mainWin.loadFile('index.html');
  mainWin.on('closed', () => { mainWin = null; if (overlay) overlay.close(); });
}

app.whenReady().then(() => {
  // 允許麥克風 / 螢幕擷取
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(wc === mainWin?.webContents && ['media', 'display-capture'].includes(permission));
  });
  // 螢幕擷取：交給主視窗的來源選單決定要擷取哪個畫面/視窗，並擷取系統聲音
  let pendingSourceId = null;
  ipcMain.handle('list-sources', async () => {
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } });
    return sources.map(s => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL() }));
  });
  ipcMain.handle('choose-source', (e, id) => { if (e.sender !== mainWin?.webContents) return false; pendingSourceId = id; return true; });
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    if (!pendingSourceId || request.frame !== mainWin?.webContents.mainFrame) return callback({});
    const selected = pendingSourceId;
    pendingSourceId = null;
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] }).catch(() => []);
    const src = sources.find(s => s.id === selected);
    if (!src) return callback({});
    const opts = { video: src };
    if (request.audioRequested && ['win32', 'darwin'].includes(process.platform)) opts.audio = 'loopback';
    callback(opts);
  });

  ipcMain.on('subtitle', (e, payload) => { if (overlay) overlay.webContents.send('subtitle', payload); });
  ipcMain.on('overlay-config', (e, cfg) => {
    overlayCfg = { ...overlayCfg, ...cfg };
    if (!overlay) return;
    overlay.setBounds(overlayBounds());
    overlay.webContents.send('overlay-config', overlayCfg);
    if (overlayCfg.visible) overlay.showInactive(); else overlay.hide();
  });
  let normalBounds = null;
  ipcMain.on('mini', (e, on) => {
    if (!mainWin) return;
    const wa = screen.getPrimaryDisplay().workArea;
    if (on) {
      normalBounds = mainWin.getBounds();
      const w = Math.min(1180, wa.width - 40);
      mainWin.setMinimumSize(400, 50);
      mainWin.setBounds({ x: wa.x + Math.round((wa.width - w) / 2), y: wa.y + 8, width: w, height: 64 });
      mainWin.setAlwaysOnTop(true, 'floating');
    } else {
      mainWin.setAlwaysOnTop(false);
      if (normalBounds) mainWin.setBounds(normalBounds);
    }
  });
  ipcMain.handle('save-text', async (e, { name, text }) => {
    if (typeof text !== 'string' || typeof name !== 'string') return null;
    name = path.basename(name);
    const r = await dialog.showSaveDialog(mainWin, { defaultPath: name, filters: [{ name: 'Text', extensions: ['txt', 'md'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, text, 'utf8');
    return r.filePath;
  });

  createMain();
  createOverlay();
});

app.on('window-all-closed', () => app.quit());
