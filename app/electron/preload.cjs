const { contextBridge, ipcRenderer, webUtils } = require('electron')

// The complete list of things the screens may ask for. The app checks every request again.
const channels = {
  askEngine: 'engine:ask',
  cancelJob: 'engine:cancel',
  copyCells: 'engine:copy',
  copyResults: 'engine:copy-results',
  copyText: 'app:copy-text',
  chooseFiles: 'files:choose',
  recentProjects: 'projects:list',
  currentProject: 'projects:current',
  defaultParent: 'projects:default-parent',
  chooseParent: 'projects:choose-parent',
  freeProjectName: 'projects:free-name',
  createProject: 'projects:create',
  openProject: 'projects:open',
  openRecent: 'projects:open-recent',
  openExample: 'projects:open-example',
  findProject: 'projects:find',
  forgetProject: 'projects:forget',
  bringBackProjects: 'projects:bring-back',
  closeProject: 'projects:close',
  showProjectFolder: 'projects:show-folder',
  chooseExportFolder: 'exports:choose-folder',
  lookForFiles: 'exports:look',
  saveFigures: 'exports:save-figures',
  saveSheet: 'exports:save-sheet',
  saveResults: 'exports:save-results',
  showExportFolder: 'exports:show-folder',
  askPaper: 'paper:ask',
  choosePaperFolder: 'paper:choose-folder',
  choosePaperZip: 'paper:choose-zip',
  linkPaper: 'paper:link',
  savePaperFiles: 'paper:save-files',
  openPaperFile: 'paper:open-file',
  compilePaper: 'paper:compile',
  lastPaperPdf: 'paper:last-pdf',
  savePaperPdf: 'paper:save-pdf',
  askLibrary: 'library:ask',
  chooseReferences: 'library:choose-file',
  lastReferences: 'library:last-file',
  saveReferences: 'library:save-file',
  openDoi: 'library:open-doi',
  lockedCopySizes: 'copies:sizes',
  makeLockedCopy: 'copies:make',
  showLockedCopy: 'copies:show-made',
  chooseLockedCopy: 'copies:choose',
  lockedCopyPlace: 'copies:place',
  openLockedCopy: 'copies:open',
  savedStyles: 'styles:list',
  saveStyle: 'styles:save',
  removeStyle: 'styles:remove',
  pasteHere: 'edit:paste',
  hasLeft: 'app:left',
  appearance: 'app:appearance',
  setAppearance: 'app:set-appearance',
  showLicences: 'app:show-licences',
}
const listen = (channel) => (hear) => {
  const pass = (_event, ...values) => hear(...values)
  ipcRenderer.on(channel, pass)
  return () => ipcRenderer.removeListener(channel, pass)
}

contextBridge.exposeInMainWorld('inkscope', {
  system: process.platform,
  ...Object.fromEntries(Object.entries(channels).map(([name, channel]) => [name, (...values) => ipcRenderer.invoke(channel, ...values)])),
  // Only a file that the user really dropped has a path. A file made by a script has none.
  dropFiles: (files) => ipcRenderer.invoke('files:dropped', files.map((file) => webUtils.getPathForFile(file)).filter(Boolean)),
  onProgress: listen('engine:progress'),
  onEngineEvent: listen('engine:event'),
  onLeaving: listen('app:leaving'),
})
