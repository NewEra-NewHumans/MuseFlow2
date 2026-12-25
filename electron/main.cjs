const { app, BrowserWindow } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = Number(process.env.PORT || 3100);
let mainWindow = null;
let serverProc = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function getAppRoot() {
  return app.isPackaged ? path.join(process.resourcesPath, 'app') : path.resolve(__dirname, '..');
}

function getToolsDir() {
  return app.isPackaged ? path.join(process.resourcesPath, 'tools') : path.resolve(__dirname, '..', 'tools');
}

function startBackendServer() {
  const appRoot = getAppRoot();
  const serverEntry = path.join(appRoot, 'server', 'index.ts');
  const dataDir = path.join(app.getPath('userData'), 'data');

  serverProc = spawn(process.execPath, ['--experimental-strip-types', serverEntry], {
    cwd: appRoot,
    windowsHide: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(PORT),
      MUSEFLOW_DATA_DIR: dataDir,
      MUSEFLOW_TOOLS_DIR: getToolsDir(),
    },
  });
}

async function waitForServer(retries = 40) {
  for (let i = 0; i < retries; i++) {
    try {
      const resp = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (resp.ok) return true;
    } catch {
      // waiting for server startup
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    title: 'MuseFlow · 无限画布 AI 创作工作台',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${PORT}`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  startBackendServer();
  await waitForServer();
  createWindow();
});

app.on('window-all-closed', () => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
  app.quit();
});

app.on('before-quit', () => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
});
