const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vortexDesktop', {
  isDesktop: true,
  platform: process.platform,
  runPowerShell: (command) => ipcRenderer.invoke('vortex:powershell', command),
  openApp: (target) => ipcRenderer.invoke('vortex:open-app', target),
  closeApp: (name) => ipcRenderer.invoke('vortex:close-app', name),
  systemPower: (mode) => ipcRenderer.invoke('vortex:system-power', mode),
  openExternal: (url) => ipcRenderer.invoke('vortex:open-external', url),
  captureScreen: () => ipcRenderer.invoke('vortex:capture-screen'),
  sendBrowserCommand: (payload) => ipcRenderer.invoke('vortex:browser-command', payload),
  setFloatingPanel: (enabled) => ipcRenderer.invoke('vortex:set-floating', enabled),
  setBackgroundMode: (enabled) => ipcRenderer.invoke('vortex:set-background', enabled),
  getExtensionStatus: () => ipcRenderer.invoke('vortex:extension-status'),
  applyWindowsCursor: (curBase64, cursorId) =>
    ipcRenderer.invoke('vortex:apply-windows-cursor', curBase64, cursorId),
  restoreWindowsCursor: () => ipcRenderer.invoke('vortex:restore-windows-cursor'),
  triggerQuickAction: (action) => ipcRenderer.send('vortex:quick-action', action),
  onQuickAction: (callback) => {
    const handler = (_evt, action) => callback(action);
    ipcRenderer.on('vortex:quick-action', handler);
    return () => ipcRenderer.removeListener('vortex:quick-action', handler);
  },
});
