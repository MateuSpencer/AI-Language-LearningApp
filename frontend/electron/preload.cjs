const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
    selectVideoFile: () => ipcRenderer.invoke('dialog:selectVideo'),
    getVideoPath: (projectId) => ipcRenderer.invoke('video:getPath', projectId),
});
