const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const pkg = require('../package.json')
const main = require('../npm/packages/json-extract-rs/package.json')

function pack() {
  const [target, ...extra] = process.argv.slice(2)
  const platforms = Object.keys(main.optionalDependencies)
  const selected = target ? [main.name + '-' + target] : platforms
  if (extra.length || selected.some(name => !platforms.includes(name))) {
    throw new Error('Usage: npm run pack:npm -- [platform-arch-abi]')
  }

  const workspace = path.resolve(__dirname, '../npm')
  const directories = fs.readdirSync(path.join(workspace, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
  const expected = [main.name, ...platforms].sort()
  if (JSON.stringify(directories) !== JSON.stringify(expected) ||
      platforms.length !== pkg.napi.targets.length || main.version !== pkg.version) {
    throw new Error('Check the workspace package list and root release version')
  }
  for (const name of platforms) {
    const manifest = require(path.join(workspace, 'packages', name, 'package.json'))
    if (manifest.name !== name || manifest.version !== main.version ||
        main.optionalDependencies[name] !== manifest.version) {
      throw new Error('Check the package name and exact version for ' + name)
    }
  }

  const output = path.resolve('dist/npm', main.version, target || 'all')
  fs.mkdirSync(output, { recursive: true })
  const artifacts = []
  for (const name of [...selected, main.name]) {
    const result = execFileSync(process.execPath, [
      process.env.npm_execpath, 'pack', '--workspace', name, '--json', '--pack-destination', output,
    ], { cwd: workspace, encoding: 'utf8' })
    const [item] = JSON.parse(result)
    const files = item.files.map(file => file.path)
    const required = require(path.join(workspace, 'packages', name, 'package.json')).files
    if (required.some(file => !files.includes(file)) || item.name !== name) {
      throw new Error('Incomplete package: ' + name)
    }
    artifacts.push({ name, version: item.version, filename: item.filename, integrity: item.integrity })
  }
  fs.writeFileSync(path.join(output, 'release.json'), JSON.stringify(artifacts, null, 2) + '\n')
  console.log('Packed %d workspace packages in %s', artifacts.length, output)
}

pack()
