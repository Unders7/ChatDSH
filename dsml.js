/**
 * Recover DeepSeek's native DSML tool-call markup from assistant text.
 *
 * DeepSeek V4 sometimes writes its tool-call grammar into the visible text
 * instead of a structured tool call — the provider's parser missed it, or the
 * marker was split across SSE chunks. The chat plugin declares the web tools
 * itself, so a leaked call would otherwise end the reply as raw markup. This
 * module turns a complete, well-formed block back into a tool call during the
 * text stream, and hides an incomplete one instead of showing it.
 *
 * The grammar follows the shapes observed in the wild (double-bar, single-bar,
 * no-leading-bar and ASCII-pipe variants):
 *
 *   <｜｜DSML｜｜tool_calls>
 *   <｜｜DSML｜｜invoke name="web_fetch">
 *   <｜｜DSML｜｜parameter name="url" string="true">https://…</｜｜DSML｜｜parameter>
 *   </｜｜DSML｜｜invoke>
 *   </｜｜DSML｜｜tool_calls>
 *
 * Only the two tools this plugin actually declares are recovered; a block that
 * names anything else is treated as prose (for example an explanation inside a
 * fenced code block) and left visible. A marker inside a fenced code block is
 * never recovered.
 */

/** Tool names the plugin can execute; anything else is not promoted. */
const KNOWN_TOOLS = new Set(['web_search', 'web_fetch'])

/** Fullwidth or ASCII vertical bar, any run length. */
const BAR = '[\uFF5C|]+'
/** `calls`, `tool_calls`, `function_calls` (and singular forms). */
const WRAPPER = '(?:tool_|function_)?calls?'
const OPEN_SOURCE = `<\\s*(?:${BAR}\\s*)?DSML\\s*(?:${BAR}\\s*)?${WRAPPER}\\s*>`
const CLOSE_SOURCE = `<\\s*\\/\\s*(?:${BAR}\\s*)?DSML\\s*(?:${BAR}\\s*)?${WRAPPER}\\s*>`

/** The open-tag shapes a split marker is matched against. */
const FORMS = [
  '<dsml||tool_calls>',
  '<dsml||tool_call>',
  '<dsml||function_calls>',
  '<dsml||function_call>',
  '<dsml||calls>',
  '<dsml||call>',
]

/**
 * Normalize the head of a possible marker so all bar variants compare equal.
 * @param value - text beginning at a `<`.
 * @returns lower-case marker text with one canonical bar form.
 */
function normalizePrefix(value) {
  return value
    .replace(/[\uFF5C|]+/gu, '|')
    .replace(/\s+/gu, '')
    .toLowerCase()
    .replace(/^<\|+/u, '<')
    .replace(/^<dsml\|+/u, '<dsml||')
}

/** Count fenced-code delimiters so an example inside ``` is not recovered. */
function fenceCount(value) {
  return (value.match(/```/gu) ?? []).length
}

/** Decode the entities a parameter value can carry. */
function decodeXmlEntities(value) {
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/giu, (match, entity) => {
    if (entity.startsWith('#')) {
      const hexadecimal = entity[1] === 'x' || entity[1] === 'X'
      const code = Number.parseInt(hexadecimal ? entity.slice(2) : entity.slice(1), hexadecimal ? 16 : 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
    return named[entity.toLowerCase()] ?? match
  })
}

/** Parse a JSON value, returning undefined when the text is not JSON. */
function parseJson(value) {
  const trimmed = value.trim()
  if (trimmed.length === 0) return undefined
  if (!/^[[{"\d-]/u.test(trimmed) && !/^(?:true|false|null)$/u.test(trimmed)) return undefined
  try {
    return JSON.parse(trimmed)
  } catch {
    return undefined
  }
}

/** Replace the DSML marker in every tag with a plain `<` or `</`. */
function normalizeMarkup(value) {
  return value
    .replace(/<\s*\/\s*(?:[\uFF5C|]+\s*)?DSML\s*(?:[\uFF5C|]+\s*)?/giu, '</')
    .replace(/<\s*(?:[\uFF5C|]+\s*)?DSML\s*(?:[\uFF5C|]+\s*)?/giu, '<')
    .replace(/<\s+/gu, '<')
    .replace(/<\/\s+/gu, '</')
}

/**
 * Parse the tool calls in one complete DSML block.
 * @param block - text from the wrapper open through the wrapper close.
 * @returns `{ name, arguments }` entries in document order; arguments are JSON.
 */
export function parseDsmlCalls(block) {
  const text = normalizeMarkup(block)
  const calls = []
  const invoke = /<invoke\s+name\s*=\s*"([^"]*)"\s*>([\s\S]*?)<\/invoke>/giu
  let match
  while ((match = invoke.exec(text)) !== null) {
    const name = decodeXmlEntities(match[1]).trim()
    if (name.length === 0) continue
    const args = {}
    let found = false
    const parameter = /<parameter\s+name\s*=\s*"([^"]*)"(?:\s+string\s*=\s*"(true|false)")?[^>]*>([\s\S]*?)<\/parameter>/giu
    let param
    while ((param = parameter.exec(match[2])) !== null) {
      const key = decodeXmlEntities(param[1]).trim()
      if (key.length === 0) continue
      const raw = decodeXmlEntities(param[3]).trim()
      const asString = (param[2] ?? 'true').toLowerCase() !== 'false'
      let value = asString ? raw : parseJson(raw)
      if (value === undefined) value = raw
      // `web_search` wants an array; models sometimes write it as a JSON
      // string even with string="true".
      if (key === 'queries' && typeof value === 'string') {
        const parsed = parseJson(value)
        if (Array.isArray(parsed)) value = parsed
      }
      args[key] = value
      found = true
    }
    if (!found) {
      const parsed = parseJson(match[2])
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.assign(args, parsed)
      }
    }
    calls.push({ name, arguments: JSON.stringify(args) })
  }
  return calls
}

/**
 * Find the next complete wrapper open tag in `buffer`.
 * @param buffer - held text.
 * @param fenceOpen - whether a fenced code block is open at `buffer[0]`.
 * @returns the candidate position, completeness, and close bounds, or null.
 */
function findMarker(buffer, fenceOpen) {
  for (let index = buffer.indexOf('<'); index !== -1; index = buffer.indexOf('<', index + 1)) {
    const fenced = (fenceOpen + fenceCount(buffer.slice(0, index))) % 2 === 1
    const head = buffer.slice(index, index + 128)
    const normalized = normalizePrefix(head)
    const form = FORMS.find(entry => normalized.startsWith(entry))
    if (form !== undefined) {
      if (fenced) continue
      const open = new RegExp(OPEN_SOURCE, 'giu')
      open.lastIndex = index
      const opened = open.exec(buffer)
      if (opened === null) continue
      const close = new RegExp(CLOSE_SOURCE, 'giu')
      close.lastIndex = opened.index + opened[0].length
      const match = close.exec(buffer)
      if (match === null) return { index, incomplete: true }
      return { index, closeEnd: match.index + match[0].length }
    }
    if (FORMS.some(entry => entry.startsWith(normalized))) {
      if (fenced) continue
      return { index, partial: true }
    }
  }
  return null
}

/**
 * Create an incremental gate for one streamed text or reasoning block.
 *
 * `push` returns the text that is safe to show now; `flush` returns the final
 * visible text plus any recovered tool calls. A complete block with a known
 * tool is swallowed and recovered; a block naming another tool is treated as
 * prose; an incomplete block is hidden rather than shown.
 */
export function createDsmlGate() {
  let buffer = ''
  let fenceOpen = false
  let leaked = false
  let calls = []

  const emitter = {
    push(value) {
      buffer += value
      let visible = ''
      let guard = 0
      while (guard++ < 64) {
        const candidate = findMarker(buffer, fenceOpen)
        if (candidate === null) {
          visible += buffer
          fenceOpen = ((fenceOpen ? 1 : 0) + fenceCount(buffer)) % 2 === 1
          buffer = ''
          break
        }
        if (candidate.index > 0) {
          const before = buffer.slice(0, candidate.index)
          visible += before
          fenceOpen = ((fenceOpen ? 1 : 0) + fenceCount(before)) % 2 === 1
          buffer = buffer.slice(candidate.index)
          continue
        }
        if (candidate.partial === true) break
        if (candidate.incomplete === true) {
          leaked = true
          break
        }
        const raw = buffer.slice(0, candidate.closeEnd)
        const recovered = parseDsmlCalls(raw).filter(call => KNOWN_TOOLS.has(call.name))
        if (recovered.length === 0) {
          visible += raw
          fenceOpen = ((fenceOpen ? 1 : 0) + fenceCount(raw)) % 2 === 1
          buffer = buffer.slice(candidate.closeEnd)
          continue
        }
        leaked = true
        calls.push(...recovered)
        buffer = buffer.slice(candidate.closeEnd)
      }
      return visible
    },
    flush() {
      let visible = ''
      if (buffer.length > 0) {
        const candidate = findMarker(buffer, fenceOpen)
        if (candidate === null) {
          visible = buffer
        } else {
          visible = buffer.slice(0, candidate.index)
          const tail = buffer.slice(candidate.index)
          const normalized = normalizePrefix(tail.slice(0, 128))
          // A bare `<` or `<d` is ordinary text; a partial DSML marker is not.
          if (candidate.partial !== true || normalized.includes('dsml')) leaked = true
          else visible += tail
        }
        buffer = ''
      }
      const result = { text: visible, calls, leaked }
      calls = []
      leaked = false
      return result
    },
  }
  return emitter
}

/**
 * Strip and recover DSML blocks from a complete string, for saved messages or
 * a post-pass over an assembled block.
 * @param value - text that may contain leaked markup.
 * @returns the visible text, the recovered calls, and whether markup was seen.
 */
export function repairDsml(value) {
  if (typeof value !== 'string' || value.length === 0) return { text: value, calls: [], leaked: false }
  const gate = createDsmlGate()
  const visible = gate.push(value)
  const tail = gate.flush()
  return { text: visible + tail.text, calls: tail.calls, leaked: tail.leaked }
}
