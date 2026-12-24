const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  shell,
  desktopCapturer,
  globalShortcut,
  nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { WebSocketServer } = require('ws');

const WS_PORT = 47821;
const EXTENSION_VERSION = '1.1.0';
let mainWindow = null;
let floatingWindow = null;
let tray = null;
let wss = null;
let isQuitting = false;
let runInBackground = true;
const extensionClients = new Set();

function createTrayIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="14" fill="#16171A" stroke="#353841" stroke-width="2"/>
      <path d="M18 20L32 46L46 20" fill="none" stroke="#F2F3F5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="32" cy="22" r="5" fill="#E53935"/>
    </svg>
  `.trim();
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return nativeImage.createFromDataURL(dataUrl).resize({ width: 16, height: 16 });
}

function startExtensionBridge() {
  try {
    wss = new WebSocketServer({ host: '127.0.0.1', port: WS_PORT });
    wss.on('connection', (socket) => {
      extensionClients.add(socket);
      socket.on('message', (data) => {
        try {
          const msg = JSON.parse(String(data));
          if (msg && msg.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong', ts: Date.now(), version: EXTENSION_VERSION }));
          }
        } catch {
          // ignore
        }
      });
      socket.on('close', () => extensionClients.delete(socket));
      socket.on('error', () => extensionClients.delete(socket));
    });
    wss.on('error', (err) => {
      console.error('Vortex WS bridge error:', err.message);
    });
  } catch (err) {
    console.error('Failed to start extension bridge:', err);
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#0F1012',
    title: 'Vortex Code',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VORTEX_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting && runInBackground) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createFloatingWindow() {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.show();
    return;
  }
  floatingWindow = new BrowserWindow({
    width: 186,
    height: 58,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const html = `<!doctype html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <style>
      html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; user-select: none; font-family: system-ui, sans-serif; }
      .bar {
        display: flex; align-items: center; gap: 8px; height: 48px; padding: 0 12px; margin: 4px;
        background: rgba(22, 23, 26, 0.94); border: 1px solid #353841; border-radius: 999px;
        -webkit-app-region: drag;
      }
      button {
        -webkit-app-region: no-drag; width: 32px; height: 32px; border-radius: 999px;
        border: none; background: #22252C; color: #F2F3F5; cursor: pointer; font-size: 13px;
        display: flex; align-items: center; justify-content: center;
      }
      button:hover { background: #E53935; }
      button.live { background: #16A34A; color: #fff; }
      .label { color: #98A0AB; font-size: 11px; flex: 1; }
    </style>
  </head>
  <body>
    <div class="bar">
      <span class="label">Vortex</span>
      <button id="mic" title="Microfone">🎙</button>
      <button id="cam" title="Tela ao vivo">📷</button>
    </div>
    <script>
      document.getElementById('mic').addEventListener('click', () => window.vortexDesktop.triggerQuickAction('mic'));
      document.getElementById('cam').addEventListener('click', () => {
        const cam = document.getElementById('cam');
        cam.classList.toggle('live');
        window.vortexDesktop.triggerQuickAction('screenshot');
      });
    </script>
  </body>
  </html>`;

  floatingWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  floatingWindow.setAlwaysOnTop(true, 'screen-saver');
}

function createTray() {
  tray = new Tray(createTrayIcon());
  const menu = Menu.buildFromTemplate([
    {
      label: 'Abrir Vortex Code',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { label: 'Mostrar painel flutuante', click: () => createFloatingWindow() },
    { type: 'separator' },
    {
      label: 'Sair completamente',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setToolTip('Vortex Code');
  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

// Run PowerShell helper
function execPS(command, timeout = 30000) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command],
      { timeout, maxBuffer: 1024 * 1024 * 4 },
      (error, stdout, stderr) => {
        if (error) {
          resolve({
            ok: false,
            output: (stdout || '').trim(),
            error: (stderr || error.message || 'Erro no PowerShell').trim(),
          });
          return;
        }
        resolve({ ok: true, output: (stdout || stderr || '').trim() });
      }
    );
  });
}

ipcMain.handle('vortex:powershell', async (_evt, command) => {
  if (typeof command !== 'string' || !command.trim()) {
    return { ok: false, output: '', error: 'Comando vazio.' };
  }
  return execPS(command);
});

ipcMain.handle('vortex:open-app', async (_evt, target) => {
  const safe = String(target || '').replace(/["`$]/g, '').trim();
  if (!safe) return { ok: false, error: 'Aplicativo inválido.' };
  return execPS(`Start-Process "${safe}"`);
});

ipcMain.handle('vortex:close-app', async (_evt, name) => {
  const safe = String(name || '').replace(/\.exe$/i, '').replace(/[^a-zA-Z0-9_\- ]/g, '').trim();
  if (!safe) return { ok: false, error: 'Nome de processo inválido.' };
  return execPS(`Stop-Process -Name "${safe}" -Force -ErrorAction Stop`);
});

ipcMain.handle('vortex:system-power', async (_evt, mode) => {
  const cmdMap = {
    shutdown: 'Stop-Computer -Force',
    restart: 'Restart-Computer -Force',
    sleep: 'rundll32.exe powrprof.dll,SetSuspendState 0,1,0',
  };
  return execPS(cmdMap[mode] || cmdMap.shutdown);
});

ipcMain.handle('vortex:open-external', async (_evt, url) => {
  if (typeof url === 'string' && (/^(https?|spotify):\/\//i.test(url) || url.startsWith('spotify:'))) {
    await shell.openExternal(url);
    return { ok: true };
  }
  return { ok: false };
});

ipcMain.handle('vortex:capture-screen', async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1280, height: 720 },
    });
    if (!sources || sources.length === 0) {
      return { ok: false, error: 'Nenhuma tela encontrada.' };
    }
    return { ok: true, dataUrl: sources[0].thumbnail.toDataURL() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao capturar tela.' };
  }
});

// Permanent Custom Cursor on Windows (writes .cur + updates HKCU Registry + SPI_SETCURSORS)
ipcMain.handle('vortex:apply-windows-cursor', async (_evt, curBase64, cursorId) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Disponível apenas no Windows.' };
  }
  try {
    const cursorsDir = path.join(app.getPath('userData'), 'cursors');
    if (!fs.existsSync(cursorsDir)) fs.mkdirSync(cursorsDir, { recursive: true });
    const safeId = String(cursorId || 'vortex').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const curPath = path.join(cursorsDir, `${safeId}.cur`);
    fs.writeFileSync(curPath, Buffer.from(curBase64, 'base64'));
    const escapedPath = curPath.replace(/'/g, "''");
    const ps = `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Cursors' -Name 'Arrow' -Value '${escapedPath}'
      $code = @'
using System.Runtime.InteropServices;
public class CursorRefresh {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
'@
      Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
      [CursorRefresh]::SystemParametersInfo(0x0057, 0, $null, 0x03) | Out-Null
    `;
    return execPS(ps);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao aplicar cursor.' };
  }
});

ipcMain.handle('vortex:restore-windows-cursor', async () => {
  if (process.platform !== 'win32') return { ok: false, error: 'Disponível apenas no Windows.' };
  const ps = `
    Set-ItemProperty -Path 'HKCU:\\Control Panel\\Cursors' -Name 'Arrow' -Value '%SystemRoot%\\cursors\\aero_arrow.cur'
    $code = @'
using System.Runtime.InteropServices;
public class CursorRefresh {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
'@
    Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
    [CursorRefresh]::SystemParametersInfo(0x0057, 0, $null, 0x03) | Out-Null
  `;
  return execPS(ps);
});

ipcMain.handle('vortex:browser-command', async (_evt, payload) => {
  if (extensionClients.size === 0) {
    return { ok: false, message: 'Extensão não conectada.' };
  }
  const msg = JSON.stringify({ id: Date.now(), ...(payload || {}) });
  for (const client of extensionClients) {
    if (client.readyState === 1) client.send(msg);
  }
  return { ok: true, message: 'Comando enviado à extensão.' };
});

ipcMain.handle('vortex:set-floating', async (_evt, enabled) => {
  if (enabled) createFloatingWindow();
  else if (floatingWindow && !floatingWindow.isDestroyed()) floatingWindow.hide();
});

ipcMain.handle('vortex:set-background', async (_evt, enabled) => {
  runInBackground = Boolean(enabled);
});

ipcMain.handle('vortex:extension-status', async () => {
  return {
    connected: extensionClients.size > 0,
    clients: extensionClients.size,
    version: EXTENSION_VERSION,
  };
});

ipcMain.on('vortex:quick-action', (_evt, action) => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('vortex:quick-action', action);
  }
});

app.whenReady().then(() => {
  startExtensionBridge();
  createMainWindow();
  createTray();

  globalShortcut.register('CommandOrControl+Shift+V', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) mainWindow.hide();
      else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (wss) wss.close();
});

app.on('window-all-closed', () => {
  if (!runInBackground || isQuitting) {
    app.quit();
  }
});
