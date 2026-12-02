const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const { get } = require('.')

const meta = { tenant: 'acme', count: 42 }
const metaPath = ['meta']
const rootPath = []
const rows = Array.from({ length: 1024 }, (_, id) => ({ id, label: 'event-' + id, ok: true }))
const cases = [
  ['small', { meta, rows: rows.slice(0, 1) }, false, 20000],
  ['large / first', { meta, rows }, false, 1000],
  ['large / last', { rows, meta }, false, 1000],
  ['large / whole', { meta, rows }, true, 500],
]

console.log(process.version, process.platform, process.arch, require('node:os').cpus()[0].model)
console.log('median µs/op, five timed rounds, including input/output conversions')
for (const [label, object, whole, iterations] of cases) {
  const input = Buffer.from(JSON.stringify(object))
  const native = whole ? () => get(input, rootPath) : () => get(input, metaPath)
  const js = whole
    ? () => JSON.parse(input.toString('utf8'))
    : () => JSON.parse(input.toString('utf8')).meta
  assert.deepEqual(native(), js())

  function measure(fn, count) {
    let last
    const start = performance.now()
    for (let i = 0; i < count; i++) last = fn()
    const micros = (performance.now() - start) * 1000 / count
    assert.equal(whole ? last.meta.count : last.count, 42)
    return micros
  }

  const samples = [[], []]
  const methods = [js, native]
  for (const method of methods) measure(method, 100)
  for (let round = 0; round < 5; round++) {
    for (const id of round % 2 ? [1, 0] : [0, 1]) {
      samples[id].push(measure(methods[id], iterations))
    }
  }
  const [jsTime, nativeTime] = samples.map(xs => xs.sort((a, b) => a - b)[2])
  console.log(label, input.length, 'bytes | JS', jsTime.toFixed(2), '| addon', nativeTime.toFixed(2))
}
