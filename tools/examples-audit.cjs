global.document = { createElement: () => ({ style: {} }), querySelector: () => null, head: { appendChild() {} }, body: { appendChild() {} } }
const OPENUI = require('../vendor.bundle.cjs')
const opts = OPENUI.openuiPromptOptions
const examples = opts.examples ?? []
console.log('example count:', examples.length)
const withImage = examples.filter(text => /Image|image|VisualCard|ImageText|OverviewCard/.test(text))
console.log('examples mentioning images/visual cards:', withImage.length)
withImage.slice(0, 2).forEach((text, i) => console.log('--- example ' + i + ' ---\n' + text.slice(0, 500)))
console.log('--- rules ---')
console.log((opts.additionalRules ?? []).join('\n'))
