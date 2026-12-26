const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vortexDesktop', {
  isDesktop: true,
  platform: process.platform,
  runPowerShell: (command) => ipcRenderer.invoke('vortex:powershell', command),
  openApp: (target) => ipcRenderer.invoke('vortex:open-app', target),
  closeApp: (name) => ipcRenderer.invoke('vortex:close-app', name),
  systemPower: (mode) => ipcRenderer.invoke('vortex:system-power', mode),
  openExternal: (url, options) => ipcRenderer.invoke('vortex:open-external', url, options),
  captureScreen: () => ipcRenderer.invoke('vortex:capture-screen'),
  sendBrowserCommand: (payload) => ipcRenderer.invoke('vortex:browser-command', payload),
  playMusic: (input) => ipcRenderer.invoke('vortex:music-play', input),
  musicControl: (action) => ipcRenderer.invoke('vortex:music-control', action),
  getMusicState: () => ipcRenderer.invoke('vortex:music-state'),
  spotifyStatus: () => ipcRenderer.invoke('vortex:spotify-status'),
  spotifyLogin: () => ipcRenderer.invoke('vortex:spotify-login'),
  spotifyLogout: () => ipcRenderer.invoke('vortex:spotify-logout'),
  onSpotifyAuthChange: (callback) => {
    const handler = (_evt, status) => callback(status);
    ipcRenderer.on('vortex:spotify-auth-changed', handler);
    return () => ipcRenderer.removeListener('vortex:spotify-auth-changed', handler);
  },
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
  listProviderKeys: () => ipcRenderer.invoke('vortex:provider-key-list'),
  saveProviderKey: (payload) => ipcRenderer.invoke('vortex:provider-key-save', payload),
  removeProviderKey: (providerId) => ipcRenderer.invoke('vortex:provider-key-remove', providerId),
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
  onActionProgress: (callback) => {
    const handler = (_evt, progress) => callback(progress);
    ipcRenderer.on('vortex:action-progress', handler);
    return () => ipcRenderer.removeListener('vortex:action-progress', handler);
  },
  getActionHistory: () => ipcRenderer.invoke('vortex:action-history-get'),
  clearActionHistory: () => ipcRenderer.invoke('vortex:action-history-clear'),
  onActionHistoryUpdate: (callback) => {
    const handler = (_evt, entries) => callback(entries);
    ipcRenderer.on('vortex:action-history-updated', handler);
    return () => ipcRenderer.removeListener('vortex:action-history-updated', handler);
  },
  devSetReadOnlySession: (enabled) => ipcRenderer.invoke('vortex:dev-set-readonly-session', enabled),
  devVerifySignature: (filePath) => ipcRenderer.invoke('vortex:dev-verify-signature', filePath),
  devDownloadOfficialInstaller: (input) =>
    ipcRenderer.invoke('vortex:dev-download-official-installer', input),
  alarmCreate: (input) => ipcRenderer.invoke('vortex:alarm-create', input),
  alarmList: () => ipcRenderer.invoke('vortex:alarm-list'),
  alarmDelete: (query) => ipcRenderer.invoke('vortex:alarm-delete', query),
  devSelectProjectFolder: () => ipcRenderer.invoke('vortex:dev-select-folder'),
  devListProjectFiles: (projectRoot) => ipcRenderer.invoke('vortex:dev-list-files', projectRoot),
  devReadProjectFile: (projectRoot, relPath) =>
    ipcRenderer.invoke('vortex:dev-read-file', projectRoot, relPath),
  devApplyProjectChanges: (projectRoot, changes) =>
    ipcRenderer.invoke('vortex:dev-apply-changes', projectRoot, changes),
  devDownloadProjectZip: (projectRoot, projectName) =>
    ipcRenderer.invoke('vortex:dev-download-zip', projectRoot, projectName),
  devCheckRuntimes: () => ipcRenderer.invoke('vortex:dev-check-runtimes'),
  devPlanRun: (input) => ipcRenderer.invoke('vortex:dev-plan-run', input),
  devStartRun: (confirmationId) => ipcRenderer.invoke('vortex:dev-start-run', confirmationId),
  devCancelRunPlan: (confirmationId) => ipcRenderer.invoke('vortex:dev-cancel-run-plan', confirmationId),
  devStopRun: () => ipcRenderer.invoke('vortex:dev-stop-run'),
  devCompileProject: (projectRoot, options) =>
    ipcRenderer.invoke('vortex:dev-compile-project', projectRoot, options),
  devStartPreviewServer: (projectRoot) => ipcRenderer.invoke('vortex:dev-server-start', projectRoot),
  devStopPreviewServer: () => ipcRenderer.invoke('vortex:dev-server-stop'),
  devGetPreviewServerStatus: () => ipcRenderer.invoke('vortex:dev-server-status'),
  onDevRunEvent: (callback) => {
    const handler = (_evt, payload) => callback(payload);
    ipcRenderer.on('vortex:dev-run-event', handler);
    return () => ipcRenderer.removeListener('vortex:dev-run-event', handler);
  },
});
