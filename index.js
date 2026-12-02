'use strict'

const { existsSync } = require('node:fs')
const { join } = require('node:path')
const { isSharedArrayBuffer } = require('node:util/types')
const { arch, platform } = process

function loadBinding() {
  let target = platform + '-' + arch
  if (platform === 'linux') {
    const { glibcVersionRuntime } = process.report.getReport().header
    target += glibcVersionRuntime ? '-gnu' : '-musl'
  } else if (platform === 'win32') {
    target += '-msvc'
  }

  const filename = './native/json_extract_rs.' + target + '.node'
  const platformPackage = 'json-extract-rs-' + target
  try {
    if (existsSync(join(__dirname, filename))) return require(filename)
    if (require('./package.json').optionalDependencies?.[platformPackage]) {
      return require(platformPackage)
    }
    throw new Error('No matching packaged binary')
  } catch (cause) {
    throw new Error(
      'Could not load json-extract-rs for ' + target +
      '. Install with optional dependencies enabled (' + platformPackage +
      '), or run npm run build in the source checkout.',
      { cause }
    )
  }
}

const { extractRaw } = loadBinding()

function getRaw(input, path) {
  if (!Buffer.isBuffer(input) || isSharedArrayBuffer(input.buffer)) {
    throw new TypeError('Expected a Buffer backed by non-shared memory')
  }
  if (!Array.isArray(path)) throw new TypeError('Expected an array of path segments')
  return extractRaw(path, input)
}

function get(input, path) {
  return JSON.parse(getRaw(input, path))
}

module.exports = { getRaw, get }
