const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const { createRequire } = require('node:module')

const nodeRequire = createRequire(path.join(__dirname, '..', 'package.json'))
const document = {
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }),
  head: { appendChild() {} },
  body: { hasAttribute: () => false, setAttribute() {}, appendChild() {}, addEventListener() {} },
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {},
  documentElement: { style: {} },
}
const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  document,
  crypto: require('node:crypto').webcrypto,
  performance: { now: () => Date.now() },
  MutationObserver: class { observe() {} disconnect() {} },
  localStorage: { getItem: () => null, setItem() {} },
  fetch: () => Promise.reject(new Error('no network')),
  requestAnimationFrame: c => setTimeout(c, 0),
  cancelAnimationFrame: h => clearTimeout(h),
  navigator: { language: 'zh-CN' },
  URL,
  URLSearchParams,
  TextEncoder,
  TextDecoder,
}
sandbox.window = sandbox
sandbox.globalThis = sandbox
sandbox.module = { exports: {} }
sandbox.exports = sandbox.module.exports
sandbox.require = nodeRequire
vm.createContext(sandbox)
const code = fs.readFileSync(path.join(__dirname, '..', 'vendor.bundle.cjs'), 'utf8')
vm.runInContext(code, sandbox, { filename: 'vendor.bundle.cjs' })
const openui = sandbox.module ? sandbox.module.exports : undefined
console.log('module?', typeof openui, openui && Object.keys(openui).slice(0, 20))

const lib = openui?.openuiLibrary
console.log('library?', lib && Object.keys(lib).slice(0, 10))
console.log('components', lib && Object.keys(lib.components).length)
console.log('has MarkDownRenderer', lib && Boolean(lib.components.MarkDownRenderer))
console.log('has TextContent', lib && Boolean(lib.components.TextContent))
const t0 = Date.now()
const prompt = lib.prompt({ inlineMode: true, additionalRules: ['x'] })
console.log('prompt chars', prompt.length, 'ms', Date.now() - t0)
console.log('prompt head', prompt.slice(0, 200))
