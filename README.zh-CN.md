# json-extract-rs

[English](README.md) · 简体中文

按路径从 Node.js 的 UTF-8 Buffer 中提取 JSON 字段。插件通过 napi-rs 调用 [sonic-rs](https://github.com/cloudwego/sonic-rs) 定位目标值。例如，网关可以读取消息头部的租户 ID 并决定转发目的地，省去解析后面整段业务数据的开销。

## 安装与使用

安装已发布的主包即可。保留 npm 默认启用的可选依赖，npm 会按操作系统、CPU 和 Linux libc 选择平台包。

```sh
npm install json-extract-rs
```

试用尚未发布的版本时，可以安装独立 tarball。可以从成功的 CI 运行中下载名为 `json-extract-rs` 的构建产物，解压得到安装包，也可以按下文的命令在本地打包。

```sh
npm install ./json-extract-rs-0.1.0.tgz
```

```js
const { get, getRaw } = require('json-extract-rs')
const input = Buffer.from('{"meta":{"tenant":"acme"},"events":[{"id":9007199254740993}]}')

get(input, ['meta'])                     // { tenant: 'acme' }
get(input, ['meta', 'tenant'])           // 'acme'
getRaw(input, ['meta', 'tenant'])        // '"acme"'，JSON 原文保留双引号
BigInt(getRaw(input, ['events', 0, 'id'])) // 9007199254740993n
```

- `getRaw(buffer, path)` 返回命中片段的 JSON 原文字符串，保留数字字面量和字符串转义。`get(buffer, path)` 对该片段调用 `JSON.parse`，返回普通 JS 值，数字精度遵循 JS Number 规则。
- 字符串路径段表示对象键，0 至 4294967295 的整数表示数组下标，空路径选择根值。缺少字段、下标越界或类型不匹配时会抛出异常。
- 查找遇到重名键时选第一个，命中后可以提前返回。需要验证整份报文是否合法时，应完整解析。
- 两个接口都在调用线程同步执行。支持 Buffer 子切片；传入共享内存支持的 Buffer 会抛出异常。如果输入已经是 JS 字符串，转成 Buffer 的开销需另计。

## 平台与构建

| 目标平台 | 架构 | CI 构建环境 |
| --- | --- | --- |
| macOS | x64、arm64 | Intel 和 Apple Silicon 原生运行器 |
| Windows | x64、arm64 | 对应架构的原生运行器，使用 MSVC |
| Linux，glibc | x64、arm64 | Ubuntu 22.04 |
| Linux，musl | x64、arm64 | 在对应架构的 Linux 主机上运行 Alpine 容器 |

[CI 工作流](.github/workflows/native.yml) 在每个目标平台上用 Node.js 24 构建并运行测试，全部通过后同时生成独立 tarball 和按架构拆分的 npm 包。加载器根据当前 Node.js 进程选择对应文件。每个构建任务都会在目标平台运行测试，并验证平台包安装后可以正常使用。

从源码构建需要 Node.js 24、Rust 1.88 或以上版本，以及本机链接器。在仓库根目录执行以下命令，默认构建当前平台的二进制。在 musl 上，请按工作流示例设置 `RUSTFLAGS="-C target-feature=-crt-static"`，并按 Alpine 步骤指定本机 Rust 工具链的目标三元组。

```sh
npm ci
npm run build
npm test
npm run bench
npm pack
```

本地打包只包含当前工作目录中已经构建好的平台二进制。在仓库目录内试用时，可通过 `require('.')` 加载。

## 发布版本

[发布 workspace](npm/package.json) 在 `npm/packages/` 下管理九个独立 npm 包。[主包清单](npm/packages/json-extract-rs/package.json) 通过 `optionalDependencies` 锁定每个平台包的精确版本。例如，[linux-arm64-musl 包](npm/packages/json-extract-rs-linux-arm64-musl/package.json) 声明 Linux、arm64 和 musl，包含对应的一个原生二进制。开发命令在仓库根目录执行，打包时可直接选择发布 workspace 中的目标包，无需在该目录安装依赖。

1. 在 GitHub Actions 中设置 Secret `NPM_TOKEN`，授予主包及八个平台包的发布权限，首次发布还需要创建包的权限。自动发布使用允许绕过双因素验证的细粒度令牌。
2. 更新仓库根目录的 npm 和 Cargo 版本号及对应锁文件，运行 `npm run sync:npm-versions` 同步九个 workspace 包清单，提交后推送与版本一致的 Git 标签。例如，版本 `0.1.0` 使用标签 `v0.1.0`。
3. 全部构建、测试和打包检查通过后，CI 并行发布八个平台包，再发布主包。主包通过可选依赖锁定同版本的平台包。正式版使用 `latest`，预发布版使用 `next`。

本地预览全部发布包时，将八个平台二进制放入 `native/` 并运行 `npm run pack:npm`。只预览一个平台和主包可运行 `npm run pack:npm -- darwin-x64`。压缩包及其完整性校验值存放在 `dist/npm/<版本>/`。直接运行 `npm pack` 仍会生成独立 tarball。

已有版本标签且对应提交已通过全部构建时，可以在 `main` 上手动运行工作流，在 `tested_run_id` 中填写成功的 push 工作流运行 ID。CI 会先验证仓库、工作流和标签提交，再取用该轮已测试的安装包。

发布中途失败时，使用原构建产物重跑失败的任务。已发布且校验值相同的包会跳过。若校验值不同，流程会停止，因为 npm 上的同版本包无法覆盖。

## 性能对比

两种实现都从同一个 Buffer 读取，返回相同的 JS 值。JS 基线执行 `JSON.parse(buffer.toString('utf8'))` 后取值；插件调用 `get`，耗时包括跨语言调用和解析命中片段。下表是预热后五轮测量的每次调用耗时中位数，单位为微秒，越低越快。构造报文的时间不计入结果。

| 报文大小及读取内容 | JS 基线（µs） | json-extract-rs（µs） |
| --- | ---: | ---: |
| 83 B，取元数据 | 0.99 | 1.75 |
| 41,858 B，元数据在开头 | 232.09 | 1.65 |
| 41,858 B，元数据在末尾 | 222.73 | 92.03 |
| 41,858 B，返回完整对象 | 238.75 | 331.11 |

把元数据移到 1,024 条记录之后，插件需要扫描前面的记录，加速比从约 141 倍降到 2.4 倍。对于小报文以及需要完整对象的场景，原生 JS 更快。以上数据来自 Intel Core i7-9750H Mac、Node.js 25.9.0、Rust 1.88 和 release 构建。可运行 `npm run bench` 复测。[基准脚本](bench.cjs)
