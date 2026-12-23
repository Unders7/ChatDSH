const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const { createRequire } = require('node:module')
const req = createRequire(path.join(__dirname, '..', 'package.json'))

function load(file) {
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
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file })
  return sandbox.module.exports
}

const current = load(path.join(__dirname, '..', 'vendor.bundle.cjs'))
const official = load(path.join(__dirname, '..', 'probe-official.cjs'))
const opts = { inlineMode: true, additionalRules: [] }
const a = current.openuiLibrary.prompt(opts)
const b = official.officialPrompt
console.log('current', a.length, 'official', b.length, 'equal', a === b)
if (a !== b) {
  let at = 0
  while (at < a.length && at < b.length && a[at] === b[at]) at += 1
  console.log('first diff at', at)
  console.log('current :', JSON.stringify(a.slice(Math.max(0, at - 120), at + 240)))
  console.log('official:', JSON.stringify(b.slice(Math.max(0, at - 120), at + 240)))
}
console.log('current components', Object.keys(current.openuiLibrary.components).length)
console.log('official components', Object.keys(official.officialLibrary.components).length)
