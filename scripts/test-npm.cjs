// Install the main package and this runner's binary offline, then exercise the public API.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { name, version } = require('../npm/packages/json-extract-rs/package.json')
const target = process.argv[2]
const output = path.resolve('dist/npm', version, target)
const consumer = fs.mkdtempSync(path.join(os.tmpdir(), 'json-extract-consumer-'))

try {
  execFileSync(process.execPath, [process.env.npm_execpath, 'install', '--offline', '--no-audit',
    '--no-fund', '--ignore-scripts', '--prefix', consumer,
    path.join(output, name + '-' + version + '.tgz'),
    path.join(output, name + '-' + target + '-' + version + '.tgz'),
  ], { stdio: 'inherit' })

  const installed = path.join(consumer, 'node_modules', name)
  fs.copyFileSync('test.cjs', path.join(installed, 'test.cjs'))
  execFileSync(process.execPath, ['--test', 'test.cjs'], { cwd: installed, stdio: 'inherit' })
} finally {
  fs.rmSync(consumer, { recursive: true, force: true })
}
