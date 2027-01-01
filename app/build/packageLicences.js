import { copyFileSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'

const LICENCE = /^(licen[cs]e|copying)(\.|$)/i

/** The licence file of every package that the packed app needs while it runs: `{ name: file }`. It follows the packages that these packages need. */
export function packageLicences(appFolder) {
  const found = {}
  const visit = (folder) => {
    const { dependencies = {} } = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'))
    for (const name of Object.keys(dependencies)) {
      if (found[name]) continue
      const place = folderOf(name, folder)
      const licence = readdirSync(place).find((file) => LICENCE.test(file))
      if (!licence) throw new Error(`The package ${name} has no licence file.`)
      found[name] = path.join(place, licence)
      visit(place)
    }
  }
  visit(realpathSync(appFolder))
  return found
}

/** Copies them into the folder of licences that comes with the app. */
export function copyPackageLicences(appFolder, target) {
  mkdirSync(target, { recursive: true })
  for (const [name, file] of Object.entries(packageLicences(appFolder))) copyFileSync(file, path.join(target, `${name.replace('/', ' ')}.txt`))
}

/** A package is in the nearest `node_modules` above the one that needs it. */
function folderOf(name, from) {
  for (let folder = from; ; folder = path.dirname(folder)) {
    try {
      return realpathSync(path.join(folder, 'node_modules', name))
    } catch (error) {
      if (folder === path.dirname(folder)) throw error
    }
  }
}
