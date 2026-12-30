const { contextBridge, ipcRenderer } = require('electron')

// The complete list of things the screens may ask for.
contextBridge.exposeInMainWorld('inkscope', {
  ping: () => ipcRenderer.invoke('engine:ping'),
})
