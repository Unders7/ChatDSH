global.document = { createElement: () => ({ style: {} }), querySelector: () => null, head: { appendChild() {} }, body: { appendChild() {} } }
const OPENUI = require('../vendor.bundle.cjs')
const base = OPENUI.openuiPromptOptions
const prompt = OPENUI.openuiLibrary.prompt({
  ...base,
  inlineMode: true,
  additionalRules: [...(base.additionalRules ?? []), 'x'],
})
const headers = prompt.split('\n').filter(line => /^#{1,3} /.test(line))
console.log('sections:\n' + headers.join('\n'))
for (const term of ['$variable', '@Set', 'Query(', 'Mutation(', '@Run', '@ToAssistant', 'editMode', 'example']) {
  console.log(term, '->', prompt.includes(term))
}
console.log('prompt chars:', prompt.length)
console.log('promptOptions keys:', Object.keys(base).join(', '))
