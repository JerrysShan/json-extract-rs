// npm invokes prepack in the selected workspace before assembling its tarball.
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const pkg = require('../package.json')
const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'))

if (manifest.version !== pkg.version) throw new Error('Update the workspace version for ' + manifest.name)
if (manifest.name === pkg.name) {
  for (const filename of manifest.files) fs.copyFileSync(path.join(root, filename), filename)
} else {
  fs.copyFileSync(path.join(root, 'native', manifest.main), manifest.main)
}
