const test = require('node:test')
const assert = require('node:assert/strict')
const { getRaw, get } = require('.')

test('preserves raw JSON and converts only the selected value', () => {
  const input = Buffer.from('{"rows":[{"名字":"a\\nb","id":9007199254740993}],"nil":null}')
  assert.equal(getRaw(input, ['rows', 0, 'id']), '9007199254740993')
  assert.equal(getRaw(input, ['rows', 0, '名字']), '"a\\nb"')
  assert.equal(get(input, ['rows', 0, '名字']), 'a\nb')
  assert.equal(get(input, ['nil']), null)
  assert.deepEqual(get(input, ['rows']), JSON.parse(input).rows)
  assert.deepEqual(get(input, []), JSON.parse(input))
})

test('respects Buffer slice boundaries and distinguishes keys from indexes', () => {
  const input = Buffer.from('xx{"0":[false]}xx').subarray(2, -2)
  assert.equal(get(input, ['0', 0]), false)
  assert.throws(() => get(input, [0]))
  assert.throws(() => get(input, ['missing']))
  assert.throws(() => get(input, ['0', 1]))
})

test('reports malformed selected values and partially reads past a matched path only as needed', () => {
  assert.throws(() => getRaw(Buffer.from('{"x":tru}'), ['x']))
  assert.throws(() => getRaw(Buffer.from([0x22, 0xff, 0x22]), []))
  assert.equal(get(Buffer.from('{"x":1,"tail":'), ['x']), 1)
  assert.equal(get(Buffer.from('{"x":1,"x":2}'), ['x']), 1)
})

test('rejects invalid inputs and path segments', () => {
  assert.throws(() => get('{}', []), TypeError)
  assert.throws(() => get(Buffer.from(new SharedArrayBuffer(2)), []), TypeError)
  const input = Buffer.from('[1]')
  assert.throws(() => get(input, '0'), TypeError)
  for (const invalid of [-1, 0.5, 2 ** 32, NaN, Infinity, true, null, {}]) {
    assert.throws(() => get(input, [invalid]))
  }
})
