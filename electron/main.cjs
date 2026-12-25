const { app, BrowserWindow } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

let mainWindow = null;
let serverProc = null;
let serverLogs = '';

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

function findFreePort(preferred = 3100) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.listen(0, '127.0.0.1', () => {
        const { port } = fallback.address();
        fallback.close(() => resolve(port));
      });
    });
    srv.listen(preferred, '127.0.0.1', () => {
      srv.close(() => resolve(preferred));
    });
  });
}

function buildLoadingHtml(title, subtitle) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;}
    .card{width:420px;padding:28px;border-radius:20px;background:linear-gradient(135deg,#0d1f1d,#11131a,#231f12);border:1px solid #27272a;box-shadow:0 24px 64px rgba(0,0,0,.6);}
    h1{margin:0 0 8px;font-size:22px;background:linear-gradient(90deg,#fff,#6ee7b7);-webkit-background-clip:text;-webkit-text-fill-color:transparent;}
    p{margin:0;font-size:13px;color:#a1a1aa;line-height:1.5;word-break:break-all;}
  </style></head><body><div class="card"><h1>${title}</h1><p>${subtitle}</p></div></body></html>`;
}

function startBackendServer(port) {
  const appRoot = getAppRoot();
  const serverEntry = path.join(appRoot, 'server', 'index.ts');
  const userDataDir = app.getPath('userData');
  const dataDir = path.join(userDataDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const logFile = path.join(userDataDir, 'server.log');

  serverProc = spawn(process.execPath, ['--experimental-strip-types', serverEntry], {
    cwd: appRoot,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(port),
      MUSEFLOW_DATA_DIR: dataDir,
      MUSEFLOW_TOOLS_DIR: getToolsDir(),
    },
  });

  const appendLog = (chunk) => {
    const text = chunk.toString();
    serverLogs = (serverLogs + text).slice(-4000);
    try {
      fs.appendFileSync(logFile, text);
    } catch {
      // ignore log write failure
    }
  };

  serverProc.stdout?.on('data', appendLog);
  serverProc.stderr?.on('data', appendLog);
}

async function waitForServer(port, retries = 60) {
  for (let i = 0; i < retries; i++) {
    if (!serverProc || serverProc.exitCode !== null) {
      return false;
    }
    try {
      const resp = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (resp.ok) return true;
    } catch {
      // waiting for server startup
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function createWindow() {
  const iconPath = path.join(getAppRoot(), 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    title: 'MuseFlow · 无限画布 AI 创作工作台',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL(
    'data:text/html;charset=utf-8,' +
      encodeURIComponent(buildLoadingHtml('MuseFlow 正在启动...', '正在初始化本地服务与工作区，请稍候'))
  );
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
  if (!gotLock) return;
  createWindow();
  const port = await findFreePort(3100);
  startBackendServer(port);
  const ready = await waitForServer(port);
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (ready) {
      mainWindow.loadURL(`http://127.0.0.1:${port}`);
    } else {
      const msg = serverLogs.trim() || '本地服务未能及时就绪，请检查日志。';
      mainWindow.loadURL(
        'data:text/html;charset=utf-8,' +
          encodeURIComponent(buildLoadingHtml('MuseFlow 启动失败', msg))
      );
    }
  }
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
