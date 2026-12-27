/**
 * Host half of `dshbetterchat` (ChatDSH).
 *
 * Serves the two authenticated same-origin routes the Chat panel calls:
 *
 *   GET  /api/dsh-chat.catalog   provider + model catalog for the picker
 *   POST /api/dsh-chat.stream    one plain model completion, streamed as SSE
 *
 * Nothing here touches an Agent, a Session, the tool registry, the skill
 * registry, or the system-prompt registry: the request carries only the chat
 * messages (plus the row's optional `systemPrompt`), so a Chat turn costs no
 * tool, skill, or harness-context tokens.
 */

import { appendFile } from 'node:fs/promises'
import { describeError, describeFailure, resolveSearchSettings, runWebTurn } from './search.js'

/** Routes are registered under the Connection-owned `/api` channel. */
const CATALOG_PATH = '/api/dsh-chat.catalog'
const STREAM_PATH = '/api/dsh-chat.stream'
const DIAG_PATH = '/api/dsh-chat.diag'
const TITLE_PATH = '/api/dsh-chat.title'

/** Guards applied before a request reaches the model. */
const LIMITS = {
  maxBodyBytes: 4 * 1024 * 1024,
  maxMessages: 400,
  maxCharsPerMessage: 200_000,
  maxTemperature: 2,
  maxOutputTokens: 65_536,
  maxAttachments: 4,
  maxCharsPerAttachment: 200_000,
  maxTotalAttachmentChars: 800_000,
}

/** Model context window assumed when the adapter publishes none. */
const DEFAULT_CONTEXT_WINDOW = 65_536

/** `MessageId` values need only be stable strings for request serialization. */
let messageSerial = 0

/**
 * Reference unit prices per one million tokens, keyed by the model ids the
 * bundled DeepSeek adapter advertises. DSH reports uncached input, cache reads
 * and cache writes as disjoint counters, so these prices are applied to those
 * buckets directly (reasoning is already inside output). A deployment overrides
 * any of these through the row's `prices` config, which wins per key.
 */
const DEFAULT_PRICES = {
  'deepseek-flash': { input: 2, cacheRead: 0.5, output: 8 },
  'deepseek-v4-pro': { input: 4, cacheRead: 1, output: 16 },
}

/** Fallback title instruction for callers that send only the raw exchange. */
const DEFAULT_TITLE_SYSTEM = 'Summarize the conversation as one short topic phrase in the user\'s language. '
  + 'Do not copy the user\'s wording, no quotes, no trailing punctuation, at most 14 characters or 8 words. '
  + 'Reply with the title only.'

/** Model calls and the authenticated browser route carrier are hard requirements. */
export const inject = ['llm', 'connection']

/**
 * Register the Chat routes on the Connection Fetch registry.
 * @param ctx - Host context; `llm` is required, `connection` is looked up softly.
 * @param config - the row's config (`systemPrompt`, optional sampling defaults).
 */
export function apply(ctx, config = {}) {
  const configuredTemperature = Number(config.temperature)
  const configuredMaxTokens = Number(config.maxTokens)
  const settings = {
    systemPrompt: typeof config.systemPrompt === 'string' ? config.systemPrompt : '',
    temperature: Number.isFinite(configuredTemperature)
      && configuredTemperature >= 0 && configuredTemperature <= LIMITS.maxTemperature
      ? configuredTemperature
      : undefined,
    maxTokens: Number.isSafeInteger(configuredMaxTokens)
      && configuredMaxTokens >= 1 && configuredMaxTokens <= LIMITS.maxOutputTokens
      ? configuredMaxTokens
      : undefined,
    diagLog: typeof config.diagLog === 'string' ? config.diagLog : '',
    currency: typeof config.currency === 'string' && config.currency.length > 0 ? config.currency : '¥',
    prices: { ...normalizePrices(DEFAULT_PRICES), ...normalizePrices(config.prices) },
    search: resolveSearchSettings(config.search),
  }

  const connection = ctx.get('connection')
  if (connection === undefined || connection.fetch === undefined) {
    ctx.logger?.warn?.('dsh-chat: no Host Connection Fetch registry; Chat routes are not served')
    return
  }

  ctx.effect(() => connection.fetch.register({
    path: CATALOG_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: request => catalogResponse(ctx, settings, request),
  }), 'dsh-chat: catalog route')

  ctx.effect(() => connection.fetch.register({
    path: STREAM_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => streamResponse(ctx, settings, request),
  }), 'dsh-chat: stream route')

  ctx.effect(() => connection.fetch.register({
    path: DIAG_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => diagResponse(ctx, settings, request),
  }), 'dsh-chat: diagnostic route')

  ctx.effect(() => connection.fetch.register({
    path: TITLE_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => titleResponse(ctx, request),
  }), 'dsh-chat: title route')
}

/**
 * Summarize one conversation into a short title.
 * @param ctx - Host context carrying `llm`.
 * @param request - POST carrying `{ provider, model, prompt, system? }`, or the
 *   older `{ user, assistant }` pair.
 * @returns `{ title, usage? }`, or a sanitized failure status carrying any
 *   usage the failed model call still reported.
 */
async function titleResponse(ctx, request) {
  let payload
  try {
    payload = JSON.parse(await request.text())
  } catch {
    return json({ error: 'The title request body is not valid JSON' }, 400)
  }
  const provider = typeof payload?.provider === 'string' ? payload.provider : ''
  const model = typeof payload?.model === 'string' ? payload.model : ''
  const user = typeof payload?.user === 'string' ? payload.user.slice(0, 4000) : ''
  const assistant = typeof payload?.assistant === 'string' ? payload.assistant.slice(0, 4000) : ''
  // The client owns the wording so the prompt can change without a Host restart.
  const prompt = typeof payload?.prompt === 'string' && payload.prompt.trim().length > 0
    ? payload.prompt.slice(0, 8000)
    : user.trim().length === 0 ? '' : `User: ${user}\n\nAssistant: ${assistant}\n\nTitle:`
  const system = typeof payload?.system === 'string' && payload.system.trim().length > 0
    ? payload.system.slice(0, 2000)
    : DEFAULT_TITLE_SYSTEM
  if (provider === '' || model === '' || prompt === '') {
    return json({ error: 'provider, model and prompt are required' }, 400)
  }

  const abort = new AbortController()
  const abortOnClientGone = () => abort.abort(new Error('client disconnected'))
  request.signal?.addEventListener('abort', abortOnClientGone)
  if (request.signal?.aborted === true) abortOnClientGone()

  let text = ''
  let usage
  try {
    for await (const chunk of ctx.llm.stream({
      provider,
      model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      // A title is plain text: thinking would only consume the tiny budget.
      reasoningEffort: 'off',
      maxTokens: 256,
      temperature: 0.2,
      signal: abort.signal,
    })) {
      if (chunk.type === 'text-delta') text += chunk.text
      else if (chunk.type === 'usage') usage = chunk.usage
      if (chunk.type === 'finish' && chunk.reason?.kind === 'error') {
        return json({
          error: chunk.reason.failure?.message ?? 'title generation failed',
          ...(usage === undefined ? {} : { usage }),
        }, 502)
      }
    }
  } catch (error) {
    return json({
      error: messageOf(error),
      ...(usage === undefined ? {} : { usage }),
    }, 502)
  } finally {
    request.signal?.removeEventListener('abort', abortOnClientGone)
  }

  const title = normalizeTitle(text)
  if (title.length === 0) {
    return json({
      error: 'the model returned no title',
      ...(usage === undefined ? {} : { usage }),
    }, 502)
  }
  return json({ title, ...(usage === undefined ? {} : { usage }) })
}

/**
 * Reduce a model reply to one clean title line.
 * @param value - raw model text.
 * @returns the trimmed title, at most 32 characters.
 */
function normalizeTitle(value) {
  const firstLine = String(value).split('\n').map(line => line.trim()).find(line => line.length > 0) ?? ''
  const stripped = firstLine
    .replace(/^(?:title|标题)\s*[:：]\s*/i, '')
    .replace(/^["'“”‘’《「『]+|["'“”‘’》」』]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return stripped.length > 32 ? `${stripped.slice(0, 32)}` : stripped
}

/**
 * Record one client-side failure so it can be inspected outside the browser console.
 * @param ctx - Host context for logging.
 * @param settings - resolved row config; `diagLog` names an optional log file.
 * @param request - POST carrying `{ message, at }`.
 * @returns 204 with no body.
 */
async function diagResponse(ctx, settings, request) {
  let text = ''
  try {
    text = await request.text()
  } catch {
    text = '(unreadable body)'
  }
  const line = `${new Date().toISOString()}\t${String(text).slice(0, 8000).replace(/\n/g, '\\n')}\n`
  if (settings.diagLog.length > 0) {
    try {
      await appendFile(settings.diagLog, line, 'utf8')
    } catch (error) {
      ctx.logger?.warn?.('dsh-chat: diagnostic log write failed: ' + messageOf(error))
    }
  } else {
    ctx.logger?.warn?.('dsh-chat client error: ' + line.trim())
  }
  return new Response(null, { status: 204 })
}

/**
 * Append one diagnostic object to the configured log file, or the Host log when
 * no file is configured. Failures to log never affect the reply.
 * @param ctx - Host context for logging.
 * @param settings - resolved row config; `diagLog` names the optional file.
 * @param entry - JSON-serializable diagnostic fields.
 * @returns after the write settles.
 */
async function logDiag(ctx, settings, entry) {
  const line = `${new Date().toISOString()}\t${JSON.stringify(entry)}\n`
  if (settings.diagLog.length > 0) {
    try {
      await appendFile(settings.diagLog, line, 'utf8')
    } catch (error) {
      ctx.logger?.warn?.('dsh-chat: diagnostic log write failed: ' + messageOf(error))
    }
    return
  }
  ctx.logger?.warn?.('dsh-chat: ' + line.trim())
}

/** Cached `resolveModelInfo` results, keyed by provider + model. */
const modelInfoCache = new Map()

/** Model metadata is stable but not immutable: a stale entry must expire. */
const MODEL_INFO_TTL_MS = 10 * 60 * 1000

/**
 * Report the providers and models this Host can actually stream, plus the
 * model details the picker and context meter need.
 * @param ctx - Host context carrying `llm`.
 * @param request - authenticated Fetch request (`provider` optional).
 * @returns JSON catalog, or a plain error status.
 */
/**
 * Keep only the finite, non-negative price fields of the row's `prices` config.
 * @param input - configured price table, keyed by model id or `provider/model`.
 * @returns the accepted prices per one million tokens.
 */
function normalizePrices(input) {
  if (input === null || typeof input !== 'object') return {}
  const output = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === null || typeof value !== 'object') continue
    const entry = {}
    for (const field of ['input', 'cacheRead', 'cacheWrite', 'output']) {
      const number = Number(value[field])
      if (Number.isFinite(number) && number >= 0) entry[field] = number
    }
    if (Object.keys(entry).length > 0) output[key] = entry
  }
  return output
}

async function catalogResponse(ctx, settings, request) {
  // The panel lists models from the Agent's own catalog; this route only resolves
  // one selection's context window (and keeps the full listing for diagnostics).
  const url = new URL(request.url)
  const wantedProvider = url.searchParams.get('provider')
  const wantedModel = url.searchParams.get('model')
  if (wantedProvider !== null && wantedModel !== null) {
    const details = await modelDetails(ctx, wantedProvider, wantedModel)
    return json({
      providers: [{ id: wantedProvider, models: [{ id: wantedModel, details }] }],
      pricing: pricingOf(settings),
    })
  }

  const providers = []
  for (const provider of safeProviders(ctx)) {
    let models = []
    try {
      models = await ctx.llm.listModels(provider.id)
    } catch {
      models = []
    }
    const entries = models.map(model => ({
      id: model.id,
      name: model.name || model.id,
      ...(model.description === undefined ? {} : { description: model.description }),
    }))
    // Resolve in parallel: a provider with many models must not serialize its lookups.
    const resolved = await Promise.all(entries.map(entry => modelDetails(ctx, provider.id, entry.id)))
    entries.forEach((entry, position) => { entry.details = resolved[position] })
    providers.push({
      id: provider.id,
      name: provider.name || provider.id,
      models: entries,
    })
  }

  // Providers whose catalog is empty cannot serve a turn: drop them before the
  // default selection reads the first usable pair.
  const usable = providers.filter(provider => provider.models.length > 0)

  return json({
    providers: usable,
    defaultSelection: defaultSelection(ctx, usable),
    defaultContextWindow: DEFAULT_CONTEXT_WINDOW,
    pricing: pricingOf(settings),
  })
}

/**
 * Describe the configured unit prices for the panel's cost estimate.
 * @param settings - resolved row config.
 * @returns currency, the per-model table, and the unit the numbers use.
 */
function pricingOf(settings) {
  return {
    currency: settings.currency,
    prices: settings.prices,
    unit: 'per-million-tokens',
  }
}

/**
 * Resolve one model's context window and selectable reasoning efforts.
 * Failures degrade to the fallback window instead of failing the catalog.
 * @param ctx - Host context carrying `llm`.
 * @param provider - provider route id.
 * @param model - exact model id.
 * @returns `{ contextWindow, maxTokens, reasoning }`, all optional except the window.
 */
async function modelDetails(ctx, provider, model) {
  const key = `${provider}\u0000${model}`
  const cached = modelInfoCache.get(key)
  if (cached !== undefined && Date.now() - cached.at < MODEL_INFO_TTL_MS) return cached.details
  try {
    const info = await ctx.llm.resolveModelInfo(provider, model)
    const details = {
      contextWindow: Number.isFinite(info?.context?.contextWindow)
        ? info.context.contextWindow
        : DEFAULT_CONTEXT_WINDOW,
      ...(Number.isFinite(info?.defaultMaxTokens) ? { maxTokens: info.defaultMaxTokens } : {}),
      ...(info?.reasoning === undefined ? {} : {
        reasoning: {
          ...(info.reasoning.defaultEffort === undefined ? {} : { defaultEffort: info.reasoning.defaultEffort }),
          efforts: (info.reasoning.efforts ?? []).map(effort => ({
            id: effort.id,
            name: effort.name || effort.id,
          })),
        },
      }),
    }
    modelInfoCache.set(key, { details, at: Date.now() })
    return details
  } catch {
    // A failed lookup is not cached: a provider that is still signing in must be
    // able to report its real window on the next catalog read.
    return { contextWindow: DEFAULT_CONTEXT_WINDOW }
  }
}

/** Registered provider routes, tolerating an adapter registry that throws. */
function safeProviders(ctx) {
  try {
    return ctx.llm.listProviders() ?? []
  } catch {
    return []
  }
}

/**
 * Prefer the profile's configured default model, then the first usable pair.
 * @param ctx - Host context; `agentDefaultModel` is optional.
 * @param providers - catalog providers already filtered to those with models.
 * @returns `{ provider, model }` or null when nothing can stream.
 */
function defaultSelection(ctx, providers) {
  const first = providers[0]
  const firstModel = first?.models?.[0]
  const fallback = firstModel === undefined
    ? null
    : { provider: first.id, model: firstModel.id, contextWindow: firstModel.details.contextWindow }
  const service = ctx.get('agentDefaultModel')
  if (service === undefined || typeof service.currentSelection !== 'function') return fallback
  let selection
  try {
    selection = service.currentSelection()
  } catch {
    return fallback
  }
  const provider = selection?.provider
  const model = selection?.model
  if (typeof provider !== 'string' || typeof model !== 'string') return fallback
  const match = providers.find(entry => entry.id === provider)?.models.find(entry => entry.id === model)
  if (match === undefined) return fallback
  return {
    provider,
    model,
    ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: String(selection.reasoningEffort) }),
    contextWindow: match.details.contextWindow,
  }
}

/**
 * Stream one plain completion as Server-Sent Events.
 * @param ctx - Host context carrying `llm`.
 * @param settings - resolved row config.
 * @param request - authenticated POST with the chat payload.
 * @returns an SSE `Response` whose events are `text`, `reasoning`, `usage`, `error`, `finish`, `done`.
 */
async function streamResponse(ctx, settings, request) {
  let payload
  try {
    payload = await readPayload(request)
  } catch (error) {
    return json({ error: messageOf(error) }, 400)
  }

  const encoder = new TextEncoder()
  const body = new ReadableStream({
    async start(controller) {
      let closed = false
      const send = event => {
        if (closed) return
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
      }
      const finish = () => {
        if (closed) return
        closed = true
        try {
          controller.close()
        } catch {
          /* the client already went away */
        }
      }

      const abort = new AbortController()
      const abortOnClientGone = () => abort.abort(new Error('client disconnected'))
      request.signal?.addEventListener('abort', abortOnClientGone)
      if (request.signal?.aborted === true) abortOnClientGone()

      try {
        const system = payload.system ?? (settings.systemPrompt.length > 0 ? settings.systemPrompt : undefined)
        const temperature = payload.temperature ?? settings.temperature
        const maxTokens = payload.maxTokens ?? settings.maxTokens
        const report = entry => {
          void logDiag(ctx, settings, {
            kind: 'web-turn',
            provider: payload.provider,
            model: payload.model,
            ...entry,
          })
        }

        if (payload.webSearch) {
          // The model owns the search decisions; this branch only lends it the
          // web tools and runs the tool loop for this reply. The turns are the
          // request-message shape `ctx.llm.stream` accepts (text content blocks),
          // never the raw `{ role, content: string }` chat payload.
          const outcome = await runWebTurn(ctx, {
            settings: settings.search,
            provider: payload.provider,
            model: payload.model,
            messages: toRequestMessages(
              applyAttachments(payload.messages, payload.files),
              payload.provider,
              payload.model,
            ),
            system,
            temperature,
            maxTokens,
            reasoningEffort: payload.reasoningEffort,
            rich: payload.rich === true,
            signal: abort.signal,
            send,
            report,
          })
          if (outcome.reason?.kind === 'error') {
            void logDiag(ctx, settings, {
              kind: 'chat-turn-error',
              provider: payload.provider,
              model: payload.model,
              failure: describeFailure(outcome.reason.failure),
            })
          }
          if (outcome.searchFailure !== undefined) {
            send({ type: 'search-failed', message: String(outcome.searchFailure).slice(0, 300) })
          }
          if (outcome.usage !== undefined) send({ type: 'usage', usage: outcome.usage })
          send({ type: 'finish', reason: outcome.reason })
        } else {
          const options = {
            provider: payload.provider,
            model: payload.model,
            messages: toRequestMessages(
              applyAttachments(payload.messages, payload.files),
              payload.provider,
              payload.model,
            ),
            signal: abort.signal,
            ...(system === undefined ? {} : { system }),
            ...(temperature === undefined ? {} : { temperature }),
            ...(maxTokens === undefined ? {} : { maxTokens }),
            ...(payload.reasoningEffort === undefined ? {} : { reasoningEffort: payload.reasoningEffort }),
          }
          for await (const chunk of ctx.llm.stream(options)) {
            if (chunk.type === 'text-delta') send({ type: 'text', text: chunk.text })
            else if (chunk.type === 'reasoning-delta') send({ type: 'reasoning', text: chunk.text })
            else if (chunk.type === 'block-end' && chunk.block?.type === 'reasoning') send({ type: 'reasoning-end' })
            else if (chunk.type === 'usage') send({ type: 'usage', usage: chunk.usage })
            else if (chunk.type === 'finish') {
              send({ type: 'finish', reason: chunk.reason })
              if (chunk.reason?.kind === 'error') {
                void logDiag(ctx, settings, {
                  kind: 'chat-turn-error',
                  provider: payload.provider,
                  model: payload.model,
                  failure: describeFailure(chunk.reason.failure),
                })
              }
            }
          }
        }
        send({ type: 'done' })
      } catch (error) {
        const detail = describeError(error)
        void logDiag(ctx, settings, {
          kind: 'chat-stream-threw',
          provider: payload.provider,
          model: payload.model,
          webSearch: payload.webSearch,
          detail,
        })
        // A failed web turn can still have spent tokens in its model steps. The
        // search loop attaches the last complete usage total to the error it
        // rethrows, so the client can keep that consumption.
        if (payload.webSearch && error !== null && typeof error === 'object' && error.usage !== undefined) {
          send({ type: 'usage', usage: error.usage })
        }
        send({ type: 'error', message: detail.slice(0, 600) })
      } finally {
        request.signal?.removeEventListener('abort', abortOnClientGone)
        finish()
      }
    },
  })

  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-accel-buffering': 'no',
    },
  })
}

/**
 * Validate and normalize the posted chat payload.
 * @param request - the authenticated POST.
 * @returns provider, model, messages, and optional controls.
 * @throws when the body is missing, oversized, or malformed.
 */
async function readPayload(request) {
  const text = await request.text()
  if (text.length > LIMITS.maxBodyBytes) throw new Error('The chat request is too large')
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('The chat request body is not valid JSON')
  }
  if (parsed === null || typeof parsed !== 'object') throw new Error('The chat request body is not an object')
  const provider = requireString(parsed.provider, 'provider')
  const model = requireString(parsed.model, 'model')

  const rawMessages = Array.isArray(parsed.messages) ? parsed.messages : []
  if (rawMessages.length === 0) throw new Error('The chat request carries no messages')
  if (rawMessages.length > LIMITS.maxMessages) throw new Error('The chat request carries too many messages')
  const messages = rawMessages.map((entry, index) => {
    if (entry === null || typeof entry !== 'object') throw new Error(`Message ${index + 1} is not an object`)
    const role = entry.role === 'assistant' ? 'assistant' : 'user'
    const content = requireString(entry.content, `messages[${index}].content`)
    if (content.length > LIMITS.maxCharsPerMessage) throw new Error(`Message ${index + 1} is too long`)
    return { role, content }
  })

  const temperature = parsed.temperature === undefined ? undefined : Number(parsed.temperature)
  if (temperature !== undefined
    && (!Number.isFinite(temperature) || temperature < 0 || temperature > LIMITS.maxTemperature)) {
    throw new Error('temperature must be between 0 and 2')
  }
  const maxTokens = parsed.maxTokens === undefined ? undefined : Number(parsed.maxTokens)
  if (maxTokens !== undefined
    && (!Number.isSafeInteger(maxTokens) || maxTokens < 1 || maxTokens > LIMITS.maxOutputTokens)) {
    throw new Error('maxTokens is out of range')
  }

  const attachments = Array.isArray(parsed.attachments) ? parsed.attachments : []
  if (attachments.length > LIMITS.maxAttachments) throw new Error('Too many attached files')
  let attachmentChars = 0
  const files = attachments.map((entry, index) => {
    if (entry === null || typeof entry !== 'object') throw new Error(`attachments[${index}] is not an object`)
    const name = requireString(entry.name, `attachments[${index}].name`)
    const content = typeof entry.content === 'string' ? entry.content : ''
    if (content.length > LIMITS.maxCharsPerAttachment) throw new Error(`“${name}” is too large`)
    attachmentChars += content.length
    if (attachmentChars > LIMITS.maxTotalAttachmentChars) throw new Error('The attached files are too large together')
    return { name, content }
  }).filter(file => file.content.length > 0)

  return {
    provider,
    model,
    messages,
    files,
    webSearch: parsed.webSearch === true,
    rich: parsed.rich === true,
    system: typeof parsed.system === 'string' && parsed.system.length > 0 ? parsed.system : undefined,
    temperature,
    maxTokens,
    reasoningEffort: typeof parsed.reasoningEffort === 'string' && parsed.reasoningEffort.length > 0
      ? parsed.reasoningEffort
      : undefined,
  }
}

/**
 * Fold attached file text into the user turn that carried it.
 * @param messages - validated `{ role, content }` turns.
 * @param files - attached `{ name, content }` entries.
 * @returns the turns with the last user message extended by the files.
 */
function applyAttachments(messages, files) {
  if (files.length === 0) return messages
  let index = -1
  for (let position = messages.length - 1; position >= 0; position -= 1) {
    if (messages[position].role === 'user') { index = position; break }
  }
  if (index === -1) return messages
  const blocks = files.map(file => `--- attached file: ${file.name} ---\n${file.content}`)
  const extended = messages.slice()
  extended[index] = {
    role: 'user',
    content: `${messages[index].content}\n\n${blocks.join('\n\n')}`,
  }
  return extended
}

/**
 * Project chat turns onto the request messages `llm.stream` accepts.
 * @param messages - validated `{ role, content }` turns.
 * @param provider - provider route recorded as the assistant authorship.
 * @param model - model id recorded as the assistant authorship.
 * @returns user turns as input-only messages and assistant turns as identified messages.
 */
function toRequestMessages(messages, provider, model) {
  return messages.map(message => (message.role === 'user'
    ? { role: 'user', content: [{ type: 'text', text: message.content }] }
    : {
      id: `dsh-chat-${++messageSerial}`,
      role: 'assistant',
      content: [{ type: 'text', text: message.content }],
      source: { kind: 'model', provider, model },
    }))
}

/** Require one non-empty string field. */
function requireString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${field} must be a non-empty string`)
  return value
}

/** Message text of an unknown thrown value. */
function messageOf(error) {
  if (error instanceof Error) return error.message
  return String(error)
}

/** One JSON response. */
function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}
