const fs = require('node:fs')
const path = require('node:path')
const { version } = require('../package.json')
const packages = path.resolve(__dirname, '../npm/packages')

for (const entry of fs.readdirSync(packages, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const file = path.join(packages, entry.name, 'package.json')
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
  manifest.version = version
  for (const name of Object.keys(manifest.optionalDependencies || {})) {
    manifest.optionalDependencies[name] = version
  }
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
}
