// Focused checks for the DSML recovery gate. Run: node dsml-test.mjs
import assert from 'node:assert/strict'
import { createDsmlGate, parseDsmlCalls, repairDsml } from './dsml.js'

const MARK = '\uFF5C' // fullwidth vertical bar
const block = (bars, wrapper, tool, params) => [
  `<${bars}DSML${bars}${wrapper}>`,
  `<${bars}DSML${bars} invoke name="${tool}">`,
  ...Object.entries(params).map(([key, value]) => (
    value.object === undefined
      ? `<${bars}DSML${bars} parameter name="${key}" string="true">${value.string}</${bars}DSML${bars} parameter>`
      : `<${bars}DSML${bars} parameter name="${key}" string="false">${JSON.stringify(value.object)}</${bars}DSML${bars} parameter>`
  )),
  `</${bars}DSML${bars} invoke>`,
  `</${bars}DSML${bars}${wrapper}>`,
].join('\n')

const fetchBlock = block(`${MARK}${MARK}`, ' calls', 'web_fetch', { url: { string: 'https://nxnative.org/' } })
const searchBlock = block(`${MARK}`, 'tool_calls', 'web_search', { queries: { object: ['alpha', 'beta'] } })
const asciiBlock = block('|', 'function_calls', 'web_fetch', { url: { string: 'https://example.com/a?x=1&amp;y=2' } })

// Parsing each observed marker shape.
for (const [name, markup] of [['double', fetchBlock], ['single', searchBlock], ['ascii', asciiBlock]]) {
  const calls = parseDsmlCalls(markup)
  assert.equal(calls.length, 1, `${name}: one call`)
  const args = JSON.parse(calls[0].arguments)
  console.log(name, calls[0].name, JSON.stringify(args))
}
assert.deepEqual(JSON.parse(parseDsmlCalls(fetchBlock)[0].arguments), { url: 'https://nxnative.org/' })
assert.deepEqual(JSON.parse(parseDsmlCalls(searchBlock)[0].arguments), { queries: ['alpha', 'beta'] })
assert.deepEqual(JSON.parse(parseDsmlCalls(asciiBlock)[0].arguments), { url: 'https://example.com/a?x=1&y=2' })

// The exact one-line shape users reported (spaces instead of newlines).
{
  const m = `${MARK}${MARK}`
  const oneLine = `<${m}DSML${m} calls> <${m}DSML${m} invoke name="web_fetch"> `
    + `<${m}DSML${m} parameter name="url" string="true">https://nxnative.org/</${m}DSML${m} parameter> `
    + `</${m}DSML${m} invoke> </${m}DSML${m} calls>`
  const calls = parseDsmlCalls(oneLine)
  assert.equal(calls.length, 1)
  assert.deepEqual(JSON.parse(calls[0].arguments), { url: 'https://nxnative.org/' })
  const gate = createDsmlGate()
  const visible = gate.push(oneLine)
  const tail = gate.flush()
  assert.equal(visible + tail.text, '')
  assert.equal(tail.calls.length, 1)
  console.log('one-line sample ok')
}

// Streamed one character at a time: nothing raw escapes, the call survives.
{
  const text = `先查一下。\n${fetchBlock}\n然后继续。`
  const gate = createDsmlGate()
  let visible = ''
  for (const character of text) visible += gate.push(character)
  const tail = gate.flush()
  visible += tail.text
  assert.ok(!visible.includes('DSML'), 'split block never escapes')
  assert.ok(visible.includes('先查一下。') && visible.includes('然后继续。'))
  assert.equal(tail.calls.length, 1)
  assert.equal(tail.calls[0].name, 'web_fetch')
  console.log('split stream ok:', JSON.stringify(visible))
}

// A complete block in one chunk is swallowed; prose around it is kept.
{
  const gate = createDsmlGate()
  const visible = gate.push(`before\n${fetchBlock}\nafter`)
  const tail = gate.flush()
  assert.equal((visible + tail.text).trim(), 'before\n\nafter')
  assert.equal(tail.calls.length, 1)
}

// Incomplete block: hidden, never shown, marked leaked.
{
  const gate = createDsmlGate()
  const half = fetchBlock.slice(0, fetchBlock.indexOf('</'))
  const visible = gate.push(`答案前 ${half}`)
  const tail = gate.flush()
  assert.ok(!(visible + tail.text).includes('DSML'))
  assert.equal(tail.calls.length, 0)
  assert.equal(tail.leaked, true)
}

// Ordinary `<` text and HTML tags are untouched.
{
  const gate = createDsmlGate()
  const visible = gate.push('a < b, <div>ok</div> ')
  const tail = gate.flush()
  assert.equal(visible + tail.text, 'a < b, <div>ok</div> ')
  assert.equal(tail.leaked, false)
}

// A fenced example is prose, not a tool call.
{
  const gate = createDsmlGate()
  const text = `\`\`\`\n${fetchBlock}\n\`\`\``
  const visible = gate.push(text)
  const tail = gate.flush()
  assert.ok((visible + tail.text).includes('DSML'))
  assert.equal(tail.calls.length, 0)
}

// An unknown tool name is not ours: leave the block visible.
{
  const other = block(`${MARK}${MARK}`, 'tool_calls', 'code_exec', { language: { string: 'python' } })
  const gate = createDsmlGate()
  const visible = gate.push(other)
  const tail = gate.flush()
  assert.ok((visible + tail.text).includes('code_exec'))
  assert.equal(tail.calls.length, 0)
}

// repairDsml over saved text.
{
  const result = repairDsml(`旧回答\n${fetchBlock}`)
  assert.equal(result.calls.length, 1)
  assert.ok(!result.text.includes('DSML'))
}

console.log('dsml tests passed')
