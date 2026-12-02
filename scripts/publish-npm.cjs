// Run from the tag-triggered release job using the exact archives tested by CI.
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { promisify } = require('node:util')
const execFile = promisify(require('node:child_process').execFile)
const pkg = require('../npm/packages/json-extract-rs/package.json')

async function publish() {
  if (process.env.GITHUB_REF !== 'refs/tags/v' + pkg.version) {
    throw new Error('The tag must match v' + pkg.version)
  }

  const directory = path.resolve(process.argv[2])
  const artifacts = JSON.parse(fs.readFileSync(path.join(directory, 'release.json')))
  const root = artifacts.pop()
  if (root?.name !== pkg.name || artifacts.length !== Object.keys(pkg.optionalDependencies).length ||
      artifacts.some(item => pkg.optionalDependencies[item.name] !== item.version) ||
      new Set(artifacts.map(item => item.name)).size !== artifacts.length) {
    throw new Error('Expected the root package and one archive per configured target')
  }

  const registry = 'https://registry.npmjs.org/'
  const tag = pkg.version.includes('-') ? 'next' : 'latest'
  // Inspect every archive and existing registry version before the first write.
  for (const item of [...artifacts, root]) {
    const tarball = fs.readFileSync(path.join(directory, item.filename))
    const integrity = 'sha512-' + createHash('sha512').update(tarball).digest('base64')
    if (item.version !== pkg.version || integrity !== item.integrity) {
      throw new Error('Version or integrity mismatch: ' + item.filename)
    }
    const response = await fetch(registry + encodeURIComponent(item.name) + '/' + item.version)
    if (response.status === 404) continue
    if (!response.ok) throw new Error('Registry check failed: ' + item.name + ' ' + response.status)
    if ((await response.json()).dist.integrity !== integrity) {
      throw new Error('Published archive differs: ' + item.name + '@' + item.version)
    }
    item.published = true
  }

  async function upload(item) {
    if (item.published) return console.log('Already published:', item.name)
    const { stdout } = await execFile('npm', [
      'publish', path.join(directory, item.filename), '--ignore-scripts',
      '--registry', registry, '--access', 'public', '--tag', tag,
    ])
    console.log(stdout.trim())
  }

  await Promise.all(artifacts.map(upload))
  await upload(root)
}

publish().catch(err => { console.error(err.message); process.exitCode = 1 })
