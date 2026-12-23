/**
 * Vendor entry for the OpenUI renderer bundled into `client.js`.
 *
 * The plugin's browser bundle is a single hand-written module loaded through
 * `window.__ModuleLoader__`, so the renderer and the component library it draws
 * cannot be separate files. `build.mjs` compiles this entry to CommonJS and
 * inlines it inside the plugin factory, where `require` is the module loader's
 * own resolver (`react` stays external and comes from the host).
 *
 * New rich replies use the official chat-optimised library (root = Card, with
 * FollowUpBlock, ListBlock and SectionBlock). Old replies stored before that
 * switch were written against the general-purpose library (root = Stack), so
 * `openuiLibrary` is kept as a legacy renderer. Both libraries have the same
 * two plugin changes:
 *   - `Accordion` uses the plugin's stateful replacement, because the stock
 *     renderer re-opens the first section whenever it renders before a click
 *     and loses a reader's fold on remount;
 *   - the plugin's `Diagram` (plus its DiagramNode/DiagramEdge data nodes) is
 *     available in the content unions.
 * The official chat prompt options are exported alongside the libraries so the
 * client can build the same system prompt as the official chat surface, then
 * append the plugin's image/Diagram rules.
 */
import React from 'react'
import {
  Accordion as AccordionRoot,
  AccordionContent,
  AccordionItem as AccordionItemRoot,
  AccordionTrigger,
} from '@openuidev/react-ui/Accordion'
import { createLibrary } from '@openuidev/react-lang'
import {
  openuiChatLibrary as officialChatLibrary,
  openuiLibrary as officialBaseLibrary,
} from '@openuidev/react-ui'
import { Diagram, DiagramEdge, DiagramNode } from './diagram.js'
// The plugin's own Markdown answers highlight code and typeset formulas.
// KaTeX is already in the bundle (the library's markdown renderer uses it);
// highlight.js is not, so only the grammars a chat answer is likely to carry
// are registered — the full set would add about a megabyte.
import hljs from 'highlight.js/lib/core'
import katex from 'katex'

import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import csharp from 'highlight.js/lib/languages/csharp'
import css from 'highlight.js/lib/languages/css'
import diff from 'highlight.js/lib/languages/diff'
import go from 'highlight.js/lib/languages/go'
import ini from 'highlight.js/lib/languages/ini'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import kotlin from 'highlight.js/lib/languages/kotlin'
import less from 'highlight.js/lib/languages/less'
import lua from 'highlight.js/lib/languages/lua'
import makefile from 'highlight.js/lib/languages/makefile'
import markdown from 'highlight.js/lib/languages/markdown'
import objectivec from 'highlight.js/lib/languages/objectivec'
import perl from 'highlight.js/lib/languages/perl'
import php from 'highlight.js/lib/languages/php'
import plaintext from 'highlight.js/lib/languages/plaintext'
import python from 'highlight.js/lib/languages/python'
import r from 'highlight.js/lib/languages/r'
import ruby from 'highlight.js/lib/languages/ruby'
import rust from 'highlight.js/lib/languages/rust'
import scss from 'highlight.js/lib/languages/scss'
import shell from 'highlight.js/lib/languages/shell'
import sql from 'highlight.js/lib/languages/sql'
import swift from 'highlight.js/lib/languages/swift'
import typescript from 'highlight.js/lib/languages/typescript'
import vbnet from 'highlight.js/lib/languages/vbnet'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

const grammars = {
  bash, c, cpp, csharp, css, diff, go, ini, java, javascript, json, kotlin, less, lua,
  makefile, markdown, objectivec, perl, php, plaintext, python, r, ruby, rust, scss, shell, sql,
  swift, typescript, vbnet, xml, yaml,
}
for (const [name, grammar] of Object.entries(grammars)) hljs.registerLanguage(name, grammar)
// The names models actually write in a fence.
const aliases = {
  javascript: ['js', 'jsx', 'mjs', 'cjs'],
  typescript: ['ts', 'tsx'],
  python: ['py'],
  xml: ['html', 'htm', 'xhtml', 'svg'],
  yaml: ['yml'],
  markdown: ['md', 'mkd'],
  cpp: ['hpp', 'cc', 'cxx', 'h++'],
  csharp: ['cs', 'dotnet'],
  go: ['golang'],
  rust: ['rs'],
  ruby: ['rb'],
  kotlin: ['kt'],
  perl: ['pl'],
  objectivec: ['objc'],
  vbnet: ['vb'],
  plaintext: ['text', 'txt'],
  shell: ['console'],
  ini: ['toml'],
  makefile: ['make', 'mk'],
}
for (const [languageName, names] of Object.entries(aliases)) hljs.registerAliases(names, { languageName })

export { Renderer } from '@openuidev/react-lang'
export {
  openuiChatPromptOptions,
  ThemeProvider,
  defaultDarkTheme,
  defaultLightTheme,
} from '@openuidev/react-ui'
export { hljs, katex }

/** At most this many section lists are remembered; oldest is dropped first. */
const REMEMBERED = 200
/** Reader's fold per section list: `values.join(SEP) -> { value, read }`. */
const remembered = new Map()
const SEP = '\u0001'

function recall(signature) {
  const saved = remembered.get(signature)
  if (saved === undefined) return undefined
  // Refresh recency so a long session keeps the sections in view.
  remembered.delete(signature)
  remembered.set(signature, saved)
  return saved
}

function remember(signature, value, read) {
  remembered.delete(signature)
  remembered.set(signature, { value, read })
  if (remembered.size <= REMEMBERED) return
  const oldest = remembered.keys().next()
  if (!oldest.done) remembered.delete(oldest.value)
}

/**
 * Draws the sections of an `Accordion` node, one open at a time.
 *
 * Rules, in order:
 * - a section list the reader has already folded keeps that fold, even if the
 *   reply is drawn again from scratch;
 * - otherwise the first section is open on arrival, so a finished reply reads
 *   the way it did while it streamed;
 * - a section that arrives later opens as it lands, until the reader clicks;
 * - after a click the reader owns the state, so a fold can never be undone by a
 *   render.
 */
function AccordionRenderer({ props, renderNode }) {
  const items = props.items ?? []
  const valueOf = (item, index) => String(item?.props?.value ?? index)
  const signature = items.map(valueOf).join(SEP)
  const saved = recall(signature)
  const [openValue, setOpenValue] = React.useState(() => {
    if (saved !== undefined) return saved.value
    return items.length > 0 ? valueOf(items[0], 0) : ''
  })
  const read = React.useRef(saved !== undefined && saved.read === true)
  const seen = React.useRef(items.length)

  React.useEffect(() => {
    if (!read.current && items.length > seen.current) {
      const newest = valueOf(items[items.length - 1], items.length - 1)
      setOpenValue(newest)
      remember(signature, newest, false)
    }
    seen.current = items.length
  }, [items.length])

  if (items.length === 0) return null
  return React.createElement(
    AccordionRoot,
    {
      type: 'single',
      collapsible: true,
      value: openValue,
      onValueChange: next => {
        const value = next ?? ''
        read.current = true
        remember(signature, value, true)
        setOpenValue(value)
      },
    },
    items.map((item, index) => {
      const value = valueOf(item, index)
      return React.createElement(
        AccordionItemRoot,
        { key: value, value },
        React.createElement(AccordionTrigger, { text: item.props.trigger }),
        React.createElement(AccordionContent, null, renderNode(item.props.content)),
      )
    }),
  )
}

/**
 * Let every content container accept the plugin's Diagram component.
 *
 * The official child unions are built at module load, so the Diagram schema has
 * to join each union before the new libraries are created. The chat library has
 * no Stack; the general-purpose library has Card, Tabs, Accordion, Carousel and
 * Modal. Each has its own unions, so both are patched separately.
 */
function allowDiagram(union) {
  if (!Array.isArray(union?.options) || union.options.includes(Diagram.ref)) return
  union.options.push(Diagram.ref)
}

const officialChat = officialChatLibrary.components
allowDiagram(officialChat.Card?.props?.shape?.children?.element)
allowDiagram(officialChat.TabItem?.props?.shape?.content?.element)
allowDiagram(officialChat.AccordionItem?.props?.shape?.content?.element)
allowDiagram(officialChat.Carousel?.props?.shape?.children?.element?.element)
allowDiagram(officialChat.SectionItem?.props?.shape?.content?.element)

const officialBase = officialBaseLibrary.components
allowDiagram(officialBase.TabItem?.props?.shape?.content?.element)
allowDiagram(officialBase.AccordionItem?.props?.shape?.content?.element)
allowDiagram(officialBase.Modal?.props?.shape?.children?.element)
allowDiagram(officialBase.Card?.props?.shape?.children?.element)
allowDiagram(officialBase.Carousel?.props?.shape?.children?.element?.element)

/** The Diagram group shared by both libraries. */
const diagramGroup = {
  name: 'Diagrams',
  components: ['Diagram', 'DiagramNode', 'DiagramEdge'],
  notes: [
    '- Diagram draws a compact flow or architecture diagram from nodes and edges; it is vector-drawn by the interface and needs no image URL.',
    '- Use it for processes, dependencies and relationships that read better as boxes and arrows than as a list. Keep it small (about 3-10 nodes); prefer a chart for numbers, Steps for a simple linear sequence, and a real image for a photo.',
  ],
}

/**
 * The official chat groups with the placeholder-image advice and the separate
 * Card sources strip removed: this host only accepts real images from a tool
 * result or the user and already renders the source list below the reply.
 */
const chatGroups = [
  ...officialChatLibrary.componentGroups.map(group => {
    if (!Array.isArray(group.notes)) return group
    const notes = group.notes.filter(note => !/picsum|publicly accessible image URLs|sources on Card|Sources strip/i.test(note))
    if (group.name === 'Layout') {
      notes.push('- Use a real image URL only from a tool result or the user; do not use placeholder image services or invent a URL. Without a real URL, use cards, icons, charts or text.')
    }
    return { ...group, notes }
  }),
  diagramGroup,
]

/** Rebuild one shipped library with the Accordion replacement and Diagram. */
function buildLibrary(source, groups) {
  const replacement = { ...source.components.Accordion, component: AccordionRenderer }
  return createLibrary({
    root: source.root,
    componentGroups: groups,
    components: [
      ...Object.values(source.components).map(component => (
        component.name === 'Accordion' ? replacement : component
      )),
      Diagram,
      DiagramNode,
      DiagramEdge,
    ],
  })
}

/** The official chat library, used by new rich replies. */
export const openuiChatLibrary = buildLibrary(officialChatLibrary, chatGroups)

/**
 * The general-purpose library, kept only to draw replies saved before the
 * switch. Built on first use: a conversation with no such reply never pays
 * for it.
 */
let legacyLibrary
export function legacyOpenuiLibrary() {
  if (legacyLibrary === undefined) {
    legacyLibrary = buildLibrary(
      officialBaseLibrary,
      [...officialBaseLibrary.componentGroups, diagramGroup],
    )
  }
  return legacyLibrary
}
