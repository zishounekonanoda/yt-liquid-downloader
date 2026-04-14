const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  selectDirectory: () => ipcRenderer.invoke('dialog:select-directory'),
  startDownload: (options) => ipcRenderer.invoke('download:start', options),
  cancelDownload: () => ipcRenderer.invoke('download:cancel'),
  onDownloadEvent: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('download:event', listener)
    return () => ipcRenderer.removeListener('download:event', listener)
  },
})
