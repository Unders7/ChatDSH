/**
 * Render-level smoke test: seed one rich conversation into the plugin store and
 * server-render the registered Chat panel, so the whole path — stored message →
 * RichAnswer → OpenUI renderer → component library — is exercised.
 */
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const { createRequire } = require('node:module')

const nodeRequire = createRequire(path.join(__dirname, 'package.json'))
const React = nodeRequire('react')
const { renderToString } = nodeRequire('react-dom/server')

const program = [
  'root = Stack([intro, table, note])',
  'intro = TextContent("下面是三款方案的关键差异[1](https://example.com/pricing)。")',
  'table = Table([col1, col2])',
  'col1 = Col("方案", ["Flash", "Pro"])',
  'col2 = Col("月费", ["¥2/M", "¥4/M"])',
  'note = Callout("info", "价格说明", "不含缓存命中折扣。")',
].join('\n')

const conversation = {
  id: 'c1',
  title: '方案对比',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  provider: 'deepseek',
  model: 'deepseek-flash',
  webSearch: false,
  rich: true,
  pinned: false,
  titleGenerated: true,
  titleAttempts: 0,
  messages: [
    { id: 'u1', role: 'user', text: '对比一下 Flash 和 Pro 的价格', createdAt: Date.now() },
    { id: 'a1', role: 'assistant', text: program, format: 'openui', createdAt: Date.now(), provider: 'deepseek', model: 'deepseek-flash' },
    { id: 'u2', role: 'user', text: '那缓存命中呢？', createdAt: Date.now() },
    { id: 'a2', role: 'assistant', text: '缓存命中按 0.5 元 / 百万 token 计。', createdAt: Date.now(), provider: 'deepseek', model: 'deepseek-flash' },
    { id: 'u3', role: 'user', text: '再查一个页面。', createdAt: Date.now() },
    {
      id: 'a3',
      role: 'assistant',
      text: '<\uFF5C\uFF5CDSML\uFF5C\uFF5C calls>\n<\uFF5C\uFF5CDSML\uFF5C\uFF5C invoke name="web_fetch">\n'
        + '<\uFF5C\uFF5CDSML\uFF5C\uFF5C parameter name="url" string="true">https://nxnative.org/</\uFF5C\uFF5CDSML\uFF5C\uFF5C parameter>\n'
        + '</\uFF5C\uFF5CDSML\uFF5C\uFF5C invoke>\n</\uFF5C\uFF5CDSML\uFF5C\uFF5C calls>',
      createdAt: Date.now(),
      provider: 'deepseek',
      model: 'deepseek-flash',
    },
  ],
}
const stored = JSON.stringify({
  version: 2,
  activeId: 'c1',
  conversations: [conversation],
  selection: { provider: 'deepseek', model: 'deepseek-flash' },
})

let definition = null
const created = []
const styleTags = []

const document = {
  createElement: tag => ({ tagName: tag, style: {}, setAttribute() {}, textContent: '', appendChild() {} }),
  head: { appendChild: element => styleTags.push(element) },
  body: { hasAttribute: () => false, setAttribute() {}, appendChild() {} },
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {},
}

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  document,
  performance: { now: () => Date.now() },
  MutationObserver: class { observe() {} disconnect() {} },
  localStorage: { getItem: () => stored, setItem() {} },
  fetch: () => Promise.reject(new Error('no network in smoke test')),
  requestAnimationFrame: callback => setTimeout(callback, 0),
  cancelAnimationFrame: handle => clearTimeout(handle),
  navigator: { language: 'zh-CN' },
}
sandbox.window = sandbox
sandbox.window.__ModuleLoader__ = { load: value => { definition = value } }
sandbox.globalThis = sandbox

vm.createContext(sandbox)
vm.runInContext(fs.readFileSync(path.join(__dirname, 'client.js'), 'utf8'), sandbox, { filename: 'client.js' })

const plugin = definition.factory(specifier => nodeRequire(specifier))

let panel = null
const ctx = {
  effect: callback => { created.push(callback()) },
  get: () => undefined,
  locale: { register: () => {}, bind: () => key => key },
  slots: {
    inject: (name, register) => register(),
    register: (options, component) => {
      if (options.name === 'main' && options.key === 'chat') panel = component
      return { dispose() {} }
    },
  },
  remote: { session: { modelCatalog: async () => ({ providers: [] }) } },
  logger: { warn: () => {} },
}
plugin.apply(ctx)
if (panel === null) throw new Error('the chat panel was not registered')

const warnings = []
const originalError = console.error
console.error = (...args) => { warnings.push(args.join(' ')) }
let html = ''
try {
  html = renderToString(React.createElement(panel, { t: undefined }))
} finally {
  console.error = originalError
}

console.log(JSON.stringify({
  htmlBytes: html.length,
  hasRich: html.includes('dsh-chat-rich'),
  hasTable: html.includes('openui-table'),
  hasText: html.includes('下面是三款方案的关键差异'),
  hasCallout: html.includes('价格说明'),
  hasCitationLink: html.includes('href="https://example.com/pricing"'),
  turnRail: (html.match(/class="dsh-chat-turn"/g) ?? []).length,
  hasTurnNav: html.includes('dsh-chat-turns'),
  leakedNotice: html.includes('dsh-chat-leaked-tool'),
  hasRawDsml: html.includes('DSML'),
  styleBytes: styleTags.reduce((total, element) => total + (element.textContent?.length ?? 0), 0),
  warnings: warnings.slice(0, 3),
  head: html.slice(0, 160),
}, null, 2))
