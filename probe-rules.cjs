const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const { createRequire } = require('node:module')
const req = createRequire(path.join(__dirname, 'package.json'))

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

const official = load(path.join(__dirname, 'probe-official.cjs'))
const base = official.officialPromptOptions ?? {}
const oldRule = 'When web search results are available, cite the sources you actually used inside TextContent or MarkDownRenderer as markdown links whose label is the source number: [1](https://exact-url). Copy the exact URL the tools returned, never invent or shorten one, and do not add a separate sources list.'
const newRule = 'When web search results are available, cite the sources you actually used inline as bare numbered markers — [1], [2], [3] — with the numbers from the tool output, inside TextContent or MarkDownRenderer. Never write a URL or a markdown link for a citation, never invent a number, and do not add a separate sources list: the reader resolves each number against the source list below the answer.'
const rulesFor = rule => [
  ...(Array.isArray(base.additionalRules) ? base.additionalRules : []),
  'Write every piece of UI copy in the language the user wrote in.',
  rule,
  'When a web page tool result lists image URLs, you can use them with ImageBlock("<url>", "<short alt>") — URL first — next to the text they belong to. Use only image URLs that appear in tool results; never invent one.',
  'Output the program directly: no code fences, no preamble, no commentary, and never mention the interface format or the component names.',
]
const promptOf = rule => official.officialLibrary.prompt({ ...base, inlineMode: true, additionalRules: rulesFor(rule) })

const tokenLine = fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', '.credentials.yaml'), 'utf8')
const token = /deepseek-account-platform\/default:[\s\S]*?token:\s*(\S+)/.exec(tokenLine)?.[1]
if (!token) { console.error('no token found'); process.exit(1) }

const question = process.argv[2] || '帮我查一下现在 iPhone 上能用的 Nintendo Switch 模拟器，对比一下各自的优缺点。'
const model = process.argv[3] || 'deepseek-v4-pro'

async function run(label, system) {
  const response = await fetch('https://api.deepseek.com/anthropic/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'text/event-stream',
      'anthropic-version': '2023-06-01',
      'x-dsh-auth-token': token,
      'user-agent': 'deepseek-harness/0.2.2-rc.5 (+https://github.com/deepseek-ai/deepseek-harness)',
    },
    body: JSON.stringify({
      model,
      stream: true,
      max_tokens: 900,
      thinking: { type: 'enabled' },
      output_config: { effort: 'high' },
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: question }] }],
    }),
  })
  if (!response.ok) {
    console.log(label, 'HTTP', response.status, (await response.text()).slice(0, 300))
    return
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let index = buffer.indexOf('\n\n')
    while (index !== -1) {
      const frame = buffer.slice(0, index)
      buffer = buffer.slice(index + 2)
      const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('')
      if (data.length > 0) {
        try {
          const event = JSON.parse(data)
          if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') text += event.delta.text ?? ''
        } catch { /* ignore */ }
      }
      index = buffer.indexOf('\n\n')
    }
  }
  const head = text.trim().slice(0, 200).replace(/\n/g, ' / ')
  console.log(`${label} chars=${text.length} startsWithRoot=${/^\s*(root\s*=|```openui)/.test(text)} head=${head}`)
}

;(async () => {
  await run('old-rule', promptOf(oldRule))
  await run('new-rule', promptOf(newRule))
})()
