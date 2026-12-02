# json-extract-rs

English · [简体中文](README.zh-CN.md)

Read a field from a UTF-8 Node.js Buffer by path. The napi-rs addon uses [sonic-rs](https://github.com/cloudwego/sonic-rs) to locate the value. For example, a router can read a tenant ID near the start of a message and leave the remaining payload untouched.

## Install and use

Install the published root package with optional dependencies enabled. npm selects the matching OS, CPU and Linux libc package.

```sh
npm install json-extract-rs
```

For an unreleased build, use the standalone tarball. Download the `json-extract-rs` artifact from a successful CI run and unzip it, or build a tarball locally using the commands below.

```sh
npm install ./json-extract-rs-0.1.0.tgz
```

```js
const { get, getRaw } = require('json-extract-rs')
const input = Buffer.from('{"meta":{"tenant":"acme"},"events":[{"id":9007199254740993}]}')

get(input, ['meta'])                     // { tenant: 'acme' }
get(input, ['meta', 'tenant'])           // 'acme'
getRaw(input, ['meta', 'tenant'])        // '"acme"' (JSON text, including quotes)
BigInt(getRaw(input, ['events', 0, 'id'])) // 9007199254740993n
```

- `getRaw(buffer, path)` returns the selected JSON text as a JS string and preserves numeric literals and string escapes. `get(buffer, path)` calls `JSON.parse` on that text and returns a JS value with standard JS number precision.
- String path segments select object keys. Integer segments from 0 through 4294967295 select array indexes. An empty path selects the root. Missing keys, out-of-range indexes and type mismatches throw.
- Lookup uses the first matching duplicate key and can finish before the end of the document. Use a full parse when the entire message must be validated.
- Both calls run synchronously on the calling thread. Buffer slices are supported. Inputs backed by shared memory are rejected. Converting an existing JS string to a Buffer adds a cost outside the benchmark below.

## Platforms and builds

| Target | Architectures | Build environment in CI |
| --- | --- | --- |
| macOS | x64, arm64 | Native Intel and Apple Silicon runners |
| Windows | x64, arm64 | Native runners with MSVC |
| Linux, glibc | x64, arm64 | Ubuntu 22.04 |
| Linux, musl | x64, arm64 | Alpine containers on matching Linux hosts |

The [workflow](.github/workflows/native.yml) builds and tests each target with Node.js 24, then generates both the standalone archive and separate npm packages. The loader selects the binary for the running Node.js process. Each matrix job exercises the addon and installs its packaged binary before uploading it.

To build from a source checkout, use Node.js 24, Rust 1.88 or later, and a native linker. The local build produces the binary for the current host. Run these commands at the repository root. On musl, set `RUSTFLAGS="-C target-feature=-crt-static"` and use the installed Rust host triple as in the Alpine workflow step.

```sh
npm ci
npm run build
npm test
npm run bench
npm pack
```

A local tarball contains the target binaries built in that checkout. To try the API inside the checkout, use `require('.')`.

## Publish a release

The [release workspace](npm/package.json) contains nine packages under `npm/packages/`. The [public entry point](npm/packages/json-extract-rs/package.json) pins each platform package in `optionalDependencies`. For instance, [linux-arm64-musl](npm/packages/json-extract-rs-linux-arm64-musl/package.json) declares Linux, arm64 and musl and ships one native binary. Run development commands at the repository root. Packaging from the release workspace requires no workspace dependency installation.

1. Configure a GitHub Actions secret named `NPM_TOKEN` with npm publish rights for the root package and its eight platform packages, including creation on first release. For unattended publishing use a granular token with bypass 2FA enabled.
2. Set the release version in the npm and Cargo manifests, update both lockfiles, run `npm run sync:npm-versions` to align the nine workspace manifests, and commit. Push the matching Git tag, for example `v0.1.0` for version `0.1.0`.
3. After the build, tests and packaging checks pass, CI publishes the eight platform packages in parallel and then the small root package. Its optional dependencies pin the exact release version. Stable releases use the `latest` tag and prereleases use `next`.

To inspect the npm archives locally, run `npm run pack:npm` with all eight binaries in `native/`. To preview a single target and the root, use e.g. `npm run pack:npm -- darwin-x64`. Archives and their integrity hashes are under `dist/npm/<version>/`. Plain `npm pack` still creates the standalone archive.

To reuse a fully tested build for an existing version tag, manually run the workflow on `main` and supply its successful push run ID as `tested_run_id`. CI checks the repository, workflow and tagged commit before downloading those exact archives.

If a publish fails partway, rerun the failed job with the same build artifacts. Identical published archives are skipped. A digest mismatch stops the release because npm package versions are immutable.

## Performance

Both implementations start with the same Buffer and return the same JS value. The baseline runs `JSON.parse(buffer.toString('utf8'))` and selects the field. The addon uses `get`, including the native call and parsing of the selected text. Times are median microseconds per call across five warmed-up rounds, with payload construction outside the timer. Lower is faster.

| Payload and selected value | JS baseline (µs) | json-extract-rs (µs) |
| --- | ---: | ---: |
| 83 B, select metadata | 0.99 | 1.75 |
| 41,858 B, metadata first | 232.09 | 1.65 |
| 41,858 B, metadata last | 222.73 | 92.03 |
| 41,858 B, entire object | 238.75 | 331.11 |

Moving the metadata behind 1,024 records reduces the speedup from about 141× to 2.4× because the addon must scan past those records. For the small message and the entire object, the JS baseline wins. These are measurements on one Intel Core i7-9750H Mac with Node.js 25.9.0, Rust 1.88 and a release build. Reproduce with `npm run bench`. [Benchmark source](bench.cjs)
