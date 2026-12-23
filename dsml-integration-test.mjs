// End-to-end checks for the web-turn repair path. Run: node dsml-integration-test.mjs
import assert from 'node:assert/strict'
import { resolveSearchSettings, runWebTurn } from './search.js'

const MARK = '\uFF5C' // fullwidth vertical bar
const page = `<html><head><title>Nx Native</title></head><body><article><p>${
  'The page body explains the project in enough detail to be useful. '.repeat(8)
}</p></article></body></html>`

const fetchBlock = [
  `<${MARK}${MARK}DSML${MARK}${MARK} calls>`,
  `<${MARK}${MARK}DSML${MARK}${MARK} invoke name="web_fetch">`,
  `<${MARK}${MARK}DSML${MARK}${MARK} parameter name="url" string="true">https://nxnative.org/</${MARK}${MARK}DSML${MARK}${MARK} parameter>`,
  `</${MARK}${MARK}DSML${MARK}${MARK} invoke>`,
  `</${MARK}${MARK}DSML${MARK}${MARK} calls>`,
].join('\n')

/** A text block streamed one character at a time, then a stop finish. */
function textScript(text, { reasoning = '', replay = undefined } = {}) {
  const chunks = []
  if (reasoning.length > 0) {
    chunks.push({ type: 'block-start', index: 0, blockType: 'reasoning' })
    for (const character of reasoning) chunks.push({ type: 'reasoning-delta', index: 0, text: character })
    chunks.push({ type: 'block-end', index: 0, block: { type: 'reasoning', text: reasoning } })
  }
  chunks.push({ type: 'block-start', index: 1, blockType: 'text' })
  for (const character of text) chunks.push({ type: 'text-delta', index: 1, text: character })
  chunks.push({ type: 'block-end', index: 1, block: { type: 'text', text } })
  chunks.push({
    type: 'finish',
    reason: { kind: 'stop' },
    replayState: replay ?? {
      response: { kind: 'deepseek-messages', version: 1, model: 'deepseek-v4-pro' },
      blocks: reasoning.length > 0 ? [{ type: 'reasoning' }, { type: 'text' }] : [{ type: 'text' }],
    },
  })
  return chunks
}

function fakeHost(scripts, calls, fetches) {
  return {
    get: name => (name === 'web' ? {
      search: async () => ({ results: [] }),
      fetch: async request => {
        fetches.push(request)
        return { url: request.url, statusCode: 200, body: { kind: 'html', content: page } }
      },
    } : undefined),
    llm: {
      stream(options) {
        calls.push(options)
        const script = scripts.shift()
        if (script === undefined) throw new Error('unexpected extra model call')
        return (async function* generate() {
          for (const chunk of script) yield chunk
        })()
      },
    },
  }
}

async function runFirst() {
  const calls = []
  const fetches = []
  const events = []
  const notes = []
  const scripts = [
    textScript(`我先读一下这个页面。\n${fetchBlock}\n`),
    textScript('页面说这是一个原生应用项目。'),
  ]
  const ctx = fakeHost(scripts, calls, fetches)
  const outcome = await runWebTurn(ctx, {
    settings: resolveSearchSettings({}),
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
    messages: [{ role: 'user', content: [{ type: 'text', text: '读一下 https://nxnative.org/' }] }],
    system: 'You are a test.',
    send: event => events.push(event),
    report: note => notes.push(note),
  })
  const visible = events.filter(event => event.type === 'text').map(event => event.text).join('')
  assert.ok(!visible.includes('DSML'), 'no raw markup reached the client')
  assert.ok(!visible.includes('web_fetch'), 'no raw call reached the client')
  assert.ok(visible.includes('页面说这是一个原生应用项目。'), 'the answer streamed after the tool')
  assert.equal(fetches.length, 1, 'the recovered web_fetch ran once')
  assert.equal(fetches[0].url, 'https://nxnative.org/')
  assert.equal(calls.length, 2, 'the tool loop took a second model step')
  assert.ok(events.some(event => event.type === 'search-fetch' && event.url === 'https://nxnative.org/'))
  assert.equal(outcome.reason.kind, 'stop')
  assert.ok(notes.some(note => note.kind === 'dsml-repaired'), 'repair is diagnosed')

  const assistant = calls[1].messages.find(message => message.role === 'assistant')
  assert.ok(assistant, 'assistant turn is in history')
  const call = assistant.content.find(block => block.type === 'tool-call')
  assert.ok(call, 'assistant turn carries the recovered tool-call block')
  assert.equal(call.name, 'web_fetch')
  assert.deepEqual(JSON.parse(call.arguments), { url: 'https://nxnative.org/' })
  assert.equal(assistant.source.replayState.blocks.length, assistant.content.length, 'replay stays index-aligned')
  const result = calls[1].messages.find(message => message.role === 'tool')
  assert.equal(result.toolCallId, call.id)
  console.log('tool result:', JSON.stringify(result.content[0].text.slice(0, 200)))
  assert.ok(result.content[0].text.includes('The page body explains'))
  console.log('recover: ok, visible =', JSON.stringify(visible.slice(0, 160)))
}

async function runIncomplete() {
  const calls = []
  const fetches = []
  const events = []
  const notes = []
  const half = fetchBlock.slice(0, fetchBlock.indexOf('</'))
  const scripts = [textScript(half), textScript('重试后的回答。')]
  const ctx = fakeHost(scripts, calls, fetches)
  const outcome = await runWebTurn(ctx, {
    settings: resolveSearchSettings({}),
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
    messages: [{ role: 'user', content: [{ type: 'text', text: '读一下' }] }],
    send: event => events.push(event),
    report: note => notes.push(note),
  })
  const visible = events.filter(event => event.type === 'text').map(event => event.text).join('')
  assert.ok(!visible.includes('DSML'))
  assert.ok(visible.includes('重试后的回答。'), 'the fallback answer is shown')
  assert.equal(fetches.length, 0, 'an incomplete block is never executed')
  assert.equal(calls.length, 2, 'the turn retried without tools')
  assert.equal(calls[1].tools, undefined, 'the retry has no tool schemas')
  assert.ok(notes.some(note => note.kind === 'dsml-leaked'))
  assert.ok(events.some(event => event.type === 'search-error' && /tool call as text/u.test(event.message)))
  assert.equal(outcome.reason.kind, 'stop')
  console.log('incomplete: ok, visible =', JSON.stringify(visible))
}

async function runStructuredCall() {
  const calls = []
  const fetches = []
  const events = []
  const notes = []
  const scripts = [[
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '我先读页面。' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '我先读页面。' } },
    { type: 'block-start', index: 1, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 1, id: 'call-1', name: 'web_fetch', argumentsDelta: '{"url":"https://nxnative.org/"}' },
    { type: 'block-end', index: 1, block: { type: 'tool-call', id: 'call-1', name: 'web_fetch', arguments: '{"url":"https://nxnative.org/"}' } },
    {
      type: 'finish',
      reason: { kind: 'tool-calls' },
      replayState: {
        response: { kind: 'deepseek-messages', version: 1, model: 'deepseek-v4-pro' },
        blocks: [{ type: 'text' }, { type: 'tool-call' }],
      },
    },
  ], textScript('结构化调用后的回答。')]
  const ctx = fakeHost(scripts, calls, fetches)
  await runWebTurn(ctx, {
    settings: resolveSearchSettings({}),
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
    messages: [{ role: 'user', content: [{ type: 'text', text: '读一下' }] }],
    send: event => events.push(event),
    report: note => notes.push(note),
  })
  assert.equal(fetches.length, 1, 'the structured call still runs')
  assert.equal(calls.length, 2, 'the structured call still takes a second step')
  assert.ok(!notes.some(note => note.kind === 'dsml-repaired'), 'no repair was needed')
  const assistant = calls[1].messages.find(message => message.role === 'assistant')
  const call = assistant.content.find(block => block.type === 'tool-call')
  assert.equal(call.id, 'call-1')
  console.log('structured call: ok')
}

async function runReasoningLeak() {
  const calls = []
  const fetches = []
  const events = []
  const scripts = [
    textScript('', { reasoning: `读到一半，先打开页面。\n${fetchBlock}` }),
    textScript('页面标题是 Nx Native。'),
  ]
  const ctx = fakeHost(scripts, calls, fetches)
  await runWebTurn(ctx, {
    settings: resolveSearchSettings({}),
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
    messages: [{ role: 'user', content: [{ type: 'text', text: '读一下' }] }],
    send: event => events.push(event),
    report: () => {},
  })
  const reasoning = events.filter(event => event.type === 'reasoning').map(event => event.text).join('')
  const visible = events.filter(event => event.type === 'text').map(event => event.text).join('')
  assert.ok(!reasoning.includes('DSML'), 'reasoning has no markup')
  assert.ok(reasoning.includes('先打开页面。'), 'reasoning prose survives')
  assert.ok(!visible.includes('DSML'))
  assert.ok(visible.includes('页面标题是 Nx Native。'))
  assert.equal(fetches.length, 1)
  console.log('reasoning leak: ok')
}

await runFirst()
await runIncomplete()
await runStructuredCall()
await runReasoningLeak()
console.log('dsml integration tests passed')
