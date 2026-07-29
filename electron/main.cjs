const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

let overlay;
let tray;
let paused = false;
let poller;
let pollingChild;
let quitting = false;

if (!app.requestSingleInstanceLock()) app.quit();

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
const settings = () => {
  try { return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); }
  catch { return { launchAtLogin: false }; }
};
const saveSettings = next => fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2), 'utf8');
const virtualBounds = () => screen.getAllDisplays().reduce((all, display) => ({
  x: Math.min(all.x, display.bounds.x),
  y: Math.min(all.y, display.bounds.y),
  right: Math.max(all.right, display.bounds.x + display.bounds.width),
  bottom: Math.max(all.bottom, display.bounds.y + display.bounds.height),
}), { x: Infinity, y: Infinity, right: -Infinity, bottom: -Infinity });
const resizeOverlay = () => {
  if (!overlay || overlay.isDestroyed()) return;
  const bounds = virtualBounds();
  overlay.setBounds({ x: bounds.x, y: bounds.y, width: bounds.right - bounds.x, height: bounds.bottom - bounds.y });
};
const setLaunchAtLogin = enabled => {
  try { app.setLoginItemSettings({ openAtLogin: enabled }); }
  catch { /* Portable apps or managed Windows devices can reject this setting. */ }
};
const updateTray = () => {
  if (!tray) return;
  const current = settings();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: paused ? '继续活动' : '暂停活动', click: () => { paused = !paused; overlay?.webContents.send('activity-paused', paused); updateTray(); } },
    { label: overlay?.isVisible() ? '隐藏桌宠' : '显示桌宠', click: () => overlay?.isVisible() ? overlay.hide() : overlay?.showInactive() },
    {
      type: 'checkbox', label: '开机启动', checked: Boolean(current.launchAtLogin),
      click: item => { saveSettings({ ...current, launchAtLogin: item.checked }); setLaunchAtLogin(item.checked); updateTray(); },
    },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() },
  ]));
};

function toOverlayRect(rect, bounds) {
  // EnumWindows/GetWindowRect is in physical screen pixels, while BrowserWindow bounds are DIP.
  // Electron performs the per-monitor conversion, including negative monitor coordinates.
  const topLeft = screen.screenToDipPoint({ x: rect.x, y: rect.y });
  const bottomRight = screen.screenToDipPoint({ x: rect.x + rect.width, y: rect.y + rect.height });
  const left = Math.max(bounds.x, topLeft.x);
  const top = Math.max(bounds.y, topLeft.y);
  const right = Math.min(bounds.right, bottomRight.x);
  const bottom = Math.min(bounds.bottom, bottomRight.y);
  if (right - left < 32 || bottom - top < 32) return null;
  return { x: left - bounds.x, y: top - bounds.y, width: right - left, height: bottom - top };
}

function stopPollingChild() {
  if (pollingChild && !pollingChild.killed) pollingChild.kill();
  pollingChild = undefined;
}

function pollWindows() {
  if (!overlay || overlay.isDestroyed() || pollingChild) return;
  const helper = app.isPackaged
    ? path.join(process.resourcesPath, 'scripts', 'windows-visible-windows.ps1')
    : path.join(app.getAppPath(), 'scripts', 'windows-visible-windows.ps1');
  const child = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', helper, '-ExcludePid', String(process.pid)], { windowsHide: true });
  pollingChild = child;
  let stdout = '';
  const timeout = setTimeout(() => child.kill(), 5000);
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.on('error', () => { /* PowerShell is optional; roaming still works without window perches. */ });
  child.on('close', () => {
    clearTimeout(timeout);
    if (pollingChild === child) pollingChild = undefined;
    if (!overlay || overlay.isDestroyed()) return;
    try {
      const parsed = JSON.parse(stdout);
      const rawRects = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
      const bounds = virtualBounds();
      const rects = rawRects
        .filter(rect => Number.isFinite(rect?.x) && Number.isFinite(rect?.y) && Number.isFinite(rect?.width) && Number.isFinite(rect?.height))
        .map(rect => toOverlayRect(rect, bounds))
        .filter(Boolean);
      overlay.webContents.send('visible-window-rects', rects);
    } catch { /* The helper is deliberately best-effort. */ }
  });
}

function createOverlay() {
  const bounds = virtualBounds();
  overlay = new BrowserWindow({
    x: bounds.x, y: bounds.y, width: bounds.right - bounds.x, height: bounds.bottom - bounds.y,
    frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true,
    focusable: false, hasShadow: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.setMenuBarVisibility(false);
  overlay.once('ready-to-show', () => overlay?.showInactive());
  overlay.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  overlay.webContents.on('will-navigate', event => event.preventDefault());
  overlay.on('show', updateTray);
  overlay.on('hide', updateTray);
  overlay.on('closed', () => { stopPollingChild(); overlay = undefined; });
  if (process.env.ELECTRON_RENDERER_URL) overlay.loadURL(process.env.ELECTRON_RENDERER_URL);
  else overlay.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
}

app.whenReady().then(() => {
  setLaunchAtLogin(Boolean(settings().launchAtLogin));
  createOverlay();
  const traySvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="13" fill="#d69a55"/><circle cx="11" cy="14" r="4" fill="none" stroke="#252321" stroke-width="2"/><circle cx="21" cy="14" r="4" fill="none" stroke="#252321" stroke-width="2"/><path d="M15 14h2M10 22c4 3 8 3 12 0" fill="none" stroke="#252321" stroke-width="2" stroke-linecap="round"/></svg>';
  tray = new Tray(nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(traySvg).toString('base64')}`));
  tray.setToolTip('星途桌宠');
  tray.on('click', () => overlay?.isVisible() ? overlay.hide() : overlay?.showInactive());
  updateTray();
  poller = setInterval(pollWindows, 2000);
  pollWindows();
  screen.on('display-added', resizeOverlay);
  screen.on('display-removed', resizeOverlay);
  screen.on('display-metrics-changed', resizeOverlay);
});

ipcMain.on('pointer-interactive', (_event, interactive) => {
  if (overlay && !overlay.isDestroyed()) overlay.setIgnoreMouseEvents(!interactive, { forward: true });
});
app.on('second-instance', () => overlay?.showInactive());
app.on('window-all-closed', event => { if (!quitting) event.preventDefault(); });
app.on('before-quit', () => { quitting = true; clearInterval(poller); stopPollingChild(); });
