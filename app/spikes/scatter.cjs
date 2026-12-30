// Phase 0 test: run with `pnpm exec electron spikes/scatter.cjs [picture.png]`
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 1060, height: 720, webPreferences: { backgroundThrottling: false } })
  await w.loadFile(path.join(__dirname, 'scatter.html'))
  console.log(JSON.stringify(await w.webContents.executeJavaScript('runAll()'), null, 1))
  await w.webContents.executeJavaScript('measure(true, 2000, 1)')
  await new Promise((done) => setTimeout(done, 300))
  if (process.argv[2]) fs.writeFileSync(process.argv[2], (await w.webContents.capturePage()).toPNG())
  app.quit()
})
