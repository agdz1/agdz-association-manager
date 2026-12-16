const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopInfo', {
  isElectron: true,
  platform: process.platform,
  chooseArchiveDir: () => ipcRenderer.invoke('archive:chooseDir'),
  writeArchiveSnapshot: (folderPath, jsonContent) =>
    ipcRenderer.invoke('archive:writeSnapshot', { folderPath, jsonContent }),
  readArchiveSnapshot: (folderPath) =>
    ipcRenderer.invoke('archive:readSnapshot', { folderPath }),
  openArchiveDir: (folderPath) =>
    ipcRenderer.invoke('archive:openDir', { folderPath }),
});
