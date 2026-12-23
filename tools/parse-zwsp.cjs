const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const { createRequire } = require('node:module')
const req = createRequire(path.join(__dirname, '..', 'package.json'))
const { createParser } = require('@openuidev/lang-core')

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
  console, setTimeout, clearTimeout, document,
  crypto: require('node:crypto').webcrypto,
  performance: { now: Date.now },
  MutationObserver: class { observe() {} disconnect() {} },
  localStorage: { getItem: () => null, setItem() {} },
  URL, URLSearchParams, TextEncoder, TextDecoder,
}
sandbox.window = sandbox
sandbox.globalThis = sandbox
sandbox.module = { exports: {} }
sandbox.exports = sandbox.module.exports
sandbox.require = req
vm.createContext(sandbox)
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'vendor.bundle.cjs'), 'utf8'), sandbox)
const lib = sandbox.module.exports.openuiLibrary
const schema = lib.toJSONSchema()
const parser = createParser(schema, lib.root)
const clean = 'root = Stack([t])\nt = TextContent("方案 [1] 与 [25]。")'
const zwsp = 'root = Stack([t])\nt = TextContent("方案 [1] 与 [​25]。")'
const fullwidth = 'root = Stack([t])\nt = TextContent("方案 [1] 与 ［25］。")'
for (const [name, program] of [['clean', clean], ['zwsp', zwsp], ['fullwidth', fullwidth]]) {
  try {
    const result = parser.parse(program)
    console.log(name, 'statements', result?.meta?.statementCount, 'errors', result?.meta?.errors?.length, 'root', Boolean(result?.root))
  } catch (error) {
    console.log(name, 'THROW', error.message)
  }
}
