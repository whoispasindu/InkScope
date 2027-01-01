import { statSync } from 'node:fs'
import path from 'node:path'

const NEEDED = ['InkScope.txt', 'screens.md', 'engine/Python.txt', 'fonts/inter-LICENSE.txt', 'fonts/roboto-mono-LICENSE.txt', 'latex/Tectonic.txt', 'latex/LaTeX files.txt', 'electron/LICENSE', 'electron/LICENSES.chromium.html']

/** Stops the builder if the packed app misses a licence. The builder itself only mentions a missing file and goes on. */
export default function checkLicences({ appOutDir, electronPlatformName, packager }) {
  const resources = electronPlatformName === 'darwin' ? `${packager.appInfo.productFilename}.app/Contents/Resources` : 'resources'
  const missing = NEEDED.filter((name) => !statSync(path.join(appOutDir, resources, 'licences', name), { throwIfNoEntry: false })?.size)
  if (missing.length) throw new Error(`The packed app has no licence file: ${missing.join(', ')}`)
}
