const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  isElectron: true,
  sendSubtitle: (p) => ipcRenderer.send('subtitle', p),
  setOverlay: (cfg) => ipcRenderer.send('overlay-config', cfg),
  onSubtitle: (fn) => ipcRenderer.on('subtitle', (e, p) => fn(p)),
  onOverlayConfig: (fn) => ipcRenderer.on('overlay-config', (e, c) => fn(c)),
  listSources: () => ipcRenderer.invoke('list-sources'),
  chooseSource: (id) => ipcRenderer.invoke('choose-source', id),
  setMini: (on) => ipcRenderer.send('mini', on),
  saveText: (name, text) => ipcRenderer.invoke('save-text', { name, text })
});
