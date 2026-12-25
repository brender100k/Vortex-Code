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
  playMusic: (input) => ipcRenderer.invoke('vortex:music-play', input),
  setFloatingPanel: (enabled) => ipcRenderer.invoke('vortex:set-floating', enabled),
  setBackgroundMode: (enabled) => ipcRenderer.invoke('vortex:set-background', enabled),
  setAuthState: (signedIn) => ipcRenderer.invoke('vortex:set-auth-state', signedIn),
  syncFloatingState: (state) => ipcRenderer.send('vortex:floating-state', state),
  onFloatingState: (callback) => {
    const handler = (_evt, state) => callback(state);
    ipcRenderer.on('vortex:floating-state', handler);
    return () => ipcRenderer.removeListener('vortex:floating-state', handler);
  },
  getExtensionStatus: () => ipcRenderer.invoke('vortex:extension-status'),
  onExtensionStatusChange: (callback) => {
    const handler = (_evt, status) => callback(status);
    ipcRenderer.on('vortex:extension-status-changed', handler);
    return () => ipcRenderer.removeListener('vortex:extension-status-changed', handler);
  },
  getAiStudioKeyStatus: () => ipcRenderer.invoke('vortex:ai-studio-key-status'),
  verifyAndSaveAiStudioKey: (apiKey) =>
    ipcRenderer.invoke('vortex:ai-studio-key-verify-and-save', apiKey),
  removeAiStudioKey: () => ipcRenderer.invoke('vortex:ai-studio-key-remove'),
  applyWindowsCursor: (curBase64, cursorId) =>
    ipcRenderer.invoke('vortex:apply-windows-cursor', curBase64, cursorId),
  restoreWindowsCursor: () => ipcRenderer.invoke('vortex:restore-windows-cursor'),
  triggerQuickAction: (action) => ipcRenderer.send('vortex:quick-action', action),
  onQuickAction: (callback) => {
    const handler = (_evt, action) => callback(action);
    ipcRenderer.on('vortex:quick-action', handler);
    return () => ipcRenderer.removeListener('vortex:quick-action', handler);
  },
  prepareAction: (input) => ipcRenderer.invoke('vortex:action-prepare', input),
  executeAction: (input) => ipcRenderer.invoke('vortex:action-execute', input),
  cancelPendingAction: (confirmationId, reason) =>
    ipcRenderer.invoke('vortex:action-cancel', confirmationId, reason),
  stopAction: (actionId) => ipcRenderer.invoke('vortex:action-stop', actionId),
  getActionHistory: () => ipcRenderer.invoke('vortex:action-history-get'),
  clearActionHistory: () => ipcRenderer.invoke('vortex:action-history-clear'),
  onActionHistoryUpdate: (callback) => {
    const handler = (_evt, entries) => callback(entries);
    ipcRenderer.on('vortex:action-history-updated', handler);
    return () => ipcRenderer.removeListener('vortex:action-history-updated', handler);
  },
});
