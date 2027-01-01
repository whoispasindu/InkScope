import path from 'node:path'
import { checkLicences } from './checkLicences.js'
import { copyPackageLicences } from './packageLicences.js'

/** The builder calls this before it makes the installer: every licence must be in the packed app. */
export default function afterPack({ appOutDir, electronPlatformName, packager }) {
  const resources = electronPlatformName === 'darwin' ? `${packager.appInfo.productFilename}.app/Contents/Resources` : 'resources'
  const licences = path.join(appOutDir, resources, 'licences')
  copyPackageLicences(path.join(import.meta.dirname, '..'), path.join(licences, 'packages'))
  checkLicences(licences)
}
