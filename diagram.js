/**
 * A small client-rendered flow/architecture diagram for rich replies.
 *
 * The model supplies a compact node/edge graph; the interface lays it out and
 * draws it as SVG. No image URL or external service is involved, so a diagram
 * works offline and follows the current light/dark theme. The component is
 * deliberately optional: a chart, table, Steps or a short prose answer should
 * be preferred whenever one of those says the same thing more simply.
 */
import React from 'react'
import { defineComponent } from '@openuidev/react-lang'
import { z } from 'zod/v4'

const h = React.createElement
const NODE_WIDTH = 188
const NODE_MIN_HEIGHT = 44
const NODE_GAP_X = 26
const NODE_GAP_Y = 36
const CANVAS_PADDING = 14
const MAX_NODES = 24
const MAX_EDGES = 48

const EDGE_COLOR = 'var(--dsw-alias-label-tertiary, #8b93a1)'
const EDGE_LABEL_FILL = 'var(--dsw-alias-bg-base, #ffffff)'
const NODE_FILL = 'var(--dsw-alias-bg-layer-1, #ffffff)'
const NODE_STROKE = 'var(--dsw-alias-border-l3, #d7dbe3)'
const NODE_TEXT = 'var(--dsw-alias-label-primary, #1f2328)'
const NODE_MUTED_TEXT = 'var(--dsw-alias-label-secondary, #5c6470)'
const ACCENT = 'var(--dsh-chat-accent, #4d6bfe)'
const ACCENT_SOFT = 'var(--dsh-chat-accent-soft, rgba(77, 107, 254, 0.1))'

/** Colours for one node tone; all values stay readable in both themes. */
function toneColors(tone) {
  if (tone === 'accent') {
    return { fill: ACCENT_SOFT, stroke: ACCENT, title: NODE_TEXT, detail: NODE_MUTED_TEXT, strokeWidth: 1.6 }
  }
  if (tone === 'muted') {
    return {
      fill: 'var(--dsw-alias-bg-base, #ffffff)',
      stroke: 'var(--dsw-alias-border-l4, #e6e8ec)',
      title: NODE_MUTED_TEXT,
      detail: 'var(--dsw-alias-label-tertiary, #8b93a1)',
      strokeWidth: 1,
    }
  }
  return { fill: NODE_FILL, stroke: NODE_STROKE, title: NODE_TEXT, detail: NODE_MUTED_TEXT, strokeWidth: 1.2 }
}

/** Approximate width of text in "Latin character" units; CJK counts wider. */
function textUnits(value) {
  let units = 0
  for (const character of String(value)) {
    const code = character.codePointAt(0) ?? 0
    if (code === 0x20) units += 0.55
    else if (code > 0x2e7f) units += 1.75
    else units += 1.05
  }
  return units
}

/** Width of the pill behind one edge label, shared by drawing and measurement. */
function edgeLabelWidth(label) {
  return Math.min(220, Math.max(28, textUnits(label) * 5.8 + 14))
}

/** Greedy wrapping that keeps Latin words intact when a space is available. */
function wrapLines(value, maxUnits, maxLines) {
  const text = String(value ?? '').replace(/\r/g, '').trim()
  if (text.length === 0) return []
  const lines = []
  let line = ''
  let units = 0
  const push = () => {
    if (line.trim().length > 0) lines.push(line.trim())
    line = ''
    units = 0
  }
  for (const character of text) {
    if (character === '\n') {
      push()
      continue
    }
    const weight = textUnits(character)
    if (units + weight > maxUnits && line.length > 0) {
      const space = line.lastIndexOf(' ')
      if (character !== ' ' && space > 0 && /[A-Za-z0-9]/.test(character)) {
        const rest = line.slice(space + 1)
        push()
        line = rest
        units = textUnits(rest)
      } else if (character === ' ') {
        push()
        continue
      } else {
        push()
      }
    }
    if (line.length === 0 && character === ' ') continue
    line += character
    units += weight
  }
  push()
  if (lines.length <= maxLines) return lines
  const clipped = lines.slice(0, maxLines)
  const last = clipped[maxLines - 1]
  clipped[maxLines - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`
  return clipped
}

/** Turn model nodes into measured, uniquely identified layout nodes. */
function prepareNodes(nodes) {
  const result = []
  const seen = new Set()
  for (const node of nodes) {
    if (result.length >= MAX_NODES) break
    const id = String(node?.props?.id ?? '').trim()
    if (id.length === 0 || seen.has(id)) continue
    const label = String(node?.props?.label ?? '').trim()
    const lines = wrapLines(label.length > 0 ? label : id, 24, 3)
    const detail = wrapLines(node?.props?.detail ?? '', 27, 2)
    const textHeight = lines.length * 16 + (detail.length > 0 ? 4 + detail.length * 14 : 0)
    result.push({
      id,
      label: lines,
      detail,
      tone: node?.props?.tone ?? 'default',
      width: NODE_WIDTH,
      height: Math.max(NODE_MIN_HEIGHT, textHeight + 20),
      x: 0,
      y: 0,
      rank: 0,
    })
    seen.add(id)
  }
  return result
}

/** Turn model edges into references between prepared nodes. */
function prepareEdges(edges, nodes) {
  const ids = new Set(nodes.map(node => node.id))
  const result = []
  for (const edge of edges) {
    if (result.length >= MAX_EDGES) break
    const from = String(edge?.props?.from ?? '').trim()
    const to = String(edge?.props?.to ?? '').trim()
    if (from === to || !ids.has(from) || !ids.has(to)) continue
    result.push({
      from,
      to,
      label: wrapLines(edge?.props?.label ?? '', 16, 1)[0] ?? '',
    })
  }
  return result
}

/** Assign each node a rank by removing cycle-closing edges and layering the DAG. */
function rankNodes(nodes, edges) {
  const adjacency = new Map(nodes.map(node => [node.id, []]))
  for (const edge of edges) adjacency.get(edge.from)?.push(edge.to)
  const state = new Map()
  const backEdges = new Set()
  const visit = id => {
    state.set(id, 1)
    for (const next of adjacency.get(id) ?? []) {
      const nextState = state.get(next) ?? 0
      if (nextState === 1) backEdges.add(`${id}\u0000${next}`)
      else if (nextState === 0) visit(next)
    }
    state.set(id, 2)
  }
  for (const node of nodes) {
    if ((state.get(node.id) ?? 0) === 0) visit(node.id)
  }
  const indegree = new Map(nodes.map(node => [node.id, 0]))
  const forward = new Map(nodes.map(node => [node.id, []]))
  for (const edge of edges) {
    if (backEdges.has(`${edge.from}\u0000${edge.to}`)) continue
    forward.get(edge.from).push(edge.to)
    indegree.set(edge.to, (indegree.get(edge.to) ?? 0) + 1)
  }
  const queue = nodes.filter(node => (indegree.get(node.id) ?? 0) === 0).map(node => node.id)
  const rank = new Map(nodes.map(node => [node.id, 0]))
  while (queue.length > 0) {
    const id = queue.shift()
    for (const next of forward.get(id) ?? []) {
      rank.set(next, Math.max(rank.get(next) ?? 0, (rank.get(id) ?? 0) + 1))
      const left = (indegree.get(next) ?? 0) - 1
      indegree.set(next, left)
      if (left === 0) queue.push(next)
    }
  }
  const byId = new Map(nodes.map(node => [node.id, node]))
  for (const [id, value] of rank) byId.get(id).rank = value
}

/** Sort a level by the average position of its predecessors in the prior level. */
function orderLevel(level, incoming, previous, order) {
  if (previous === undefined) return
  const position = new Map(previous.map((node, index) => [node.id, index]))
  const center = node => {
    const sources = (incoming.get(node.id) ?? []).filter(id => position.has(id))
    if (sources.length === 0) return Number.MAX_SAFE_INTEGER
    return sources.reduce((sum, id) => sum + position.get(id), 0) / sources.length
  }
  level.sort((left, right) => {
    const difference = center(left) - center(right)
    return difference !== 0 && Number.isFinite(difference)
      ? difference
      : order.get(left.id) - order.get(right.id)
  })
}

/** Lay out prepared nodes and edges and return everything the renderer needs. */
function layoutDiagram(props) {
  const nodes = prepareNodes(props.nodes ?? [])
  const edges = prepareEdges(props.edges ?? [], nodes)
  if (nodes.length === 0) return { nodes, edges, width: 0, height: 0 }
  rankNodes(nodes, edges)
  const byRank = new Map()
  for (const node of nodes) {
    if (!byRank.has(node.rank)) byRank.set(node.rank, [])
    byRank.get(node.rank).push(node)
  }
  const ranks = [...byRank.keys()].sort((left, right) => left - right)
  const incoming = new Map(nodes.map(node => [node.id, []]))
  for (const edge of edges) incoming.get(edge.to).push(edge.from)
  const order = new Map(nodes.map((node, index) => [node.id, index]))
  const levels = []
  for (const rank of ranks) {
    const level = byRank.get(rank)
    orderLevel(level, incoming, levels.at(-1), order)
    levels.push(level)
  }
  const direction = props.direction === 'right' ? 'right' : 'down'
  const maxLabelUnits = edges.reduce((maximum, edge) => Math.max(maximum, textUnits(edge.label)), 0)
  const gapX = Math.max(NODE_GAP_X, Math.min(maxLabelUnits * 5.8 + 24, 150))
  if (direction === 'right') {
    const columnHeights = levels.map(level => level.reduce((sum, node) => sum + node.height, 0)
      + Math.max(0, level.length - 1) * NODE_GAP_Y)
    const height = Math.max(...columnHeights, 1)
    const width = levels.length * NODE_WIDTH + Math.max(0, levels.length - 1) * gapX
    let x = CANVAS_PADDING
    levels.forEach((level, index) => {
      let y = CANVAS_PADDING + (height - columnHeights[index]) / 2
      for (const node of level) {
        node.x = x
        node.y = y
        y += node.height + NODE_GAP_Y
      }
      x += NODE_WIDTH + gapX
    })
    return { nodes, edges, direction, width: width + CANVAS_PADDING * 2, height: height + CANVAS_PADDING * 2 }
  }
  const rowHeights = levels.map(level => Math.max(...level.map(node => node.height), 1))
  const rowWidths = levels.map(level => level.length * NODE_WIDTH + Math.max(0, level.length - 1) * NODE_GAP_X)
  const width = Math.max(...rowWidths, 1)
  const height = rowHeights.reduce((sum, value) => sum + value, 0) + Math.max(0, levels.length - 1) * NODE_GAP_Y
  let y = CANVAS_PADDING
  levels.forEach((level, index) => {
    let x = CANVAS_PADDING + (width - rowWidths[index]) / 2
    for (const node of level) {
      node.x = x
      node.y = y + (rowHeights[index] - node.height) / 2
      x += NODE_WIDTH + NODE_GAP_X
    }
    y += rowHeights[index] + NODE_GAP_Y
  })
  return { nodes, edges, direction, width: width + CANVAS_PADDING * 2, height: height + CANVAS_PADDING * 2 }
}

/** The SVG path and label point for one edge, routed along the diagram direction. */
function edgeGeometry(edge, direction, nodes) {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const source = byId.get(edge.from)
  const target = byId.get(edge.to)
  if (source === undefined || target === undefined) return undefined
  const sourceMiddleX = source.x + source.width / 2
  const sourceMiddleY = source.y + source.height / 2
  const targetMiddleX = target.x + target.width / 2
  const targetMiddleY = target.y + target.height / 2
  if (direction === 'right') {
    if (target.rank > source.rank) {
      const x1 = source.x + source.width
      const x2 = target.x
      const bend = Math.max(24, Math.abs(x2 - x1) * 0.4)
      return {
        d: `M ${x1} ${sourceMiddleY} C ${x1 + bend} ${sourceMiddleY}, ${x2 - bend} ${targetMiddleY}, ${x2} ${targetMiddleY}`,
        x: (x1 + x2) / 2,
        y: (sourceMiddleY + targetMiddleY) / 2,
      }
    }
    if (target.rank < source.rank) {
      const y1 = source.y + source.height
      const y2 = target.y + target.height
      return {
        d: `M ${sourceMiddleX} ${y1} C ${sourceMiddleX} ${y1 + 34}, ${targetMiddleX} ${y2 + 34}, ${targetMiddleX} ${y2}`,
        x: (sourceMiddleX + targetMiddleX) / 2,
        y: (y1 + y2) / 2 + 17,
      }
    }
    if (source.y <= target.y) {
      return {
        d: `M ${sourceMiddleX} ${source.y + source.height} C ${sourceMiddleX} ${source.y + source.height + 28}, ${targetMiddleX} ${target.y - 28}, ${targetMiddleX} ${target.y}`,
        x: (sourceMiddleX + targetMiddleX) / 2,
        y: (source.y + source.height + target.y) / 2,
      }
    }
    return {
      d: `M ${sourceMiddleX} ${source.y} C ${sourceMiddleX} ${source.y - 28}, ${targetMiddleX} ${target.y + target.height + 28}, ${targetMiddleX} ${target.y + target.height}`,
      x: (sourceMiddleX + targetMiddleX) / 2,
      y: (source.y + target.y + target.height) / 2,
    }
  }
  if (target.rank > source.rank) {
    const y1 = source.y + source.height
    const y2 = target.y
    const bend = Math.max(24, Math.abs(y2 - y1) * 0.4)
    return {
      d: `M ${sourceMiddleX} ${y1} C ${sourceMiddleX} ${y1 + bend}, ${targetMiddleX} ${y2 - bend}, ${targetMiddleX} ${y2}`,
      x: (sourceMiddleX + targetMiddleX) / 2,
      y: (y1 + y2) / 2,
    }
  }
  if (target.rank < source.rank) {
    const x1 = source.x + source.width
    const x2 = target.x + target.width
    return {
      d: `M ${x1} ${sourceMiddleY} C ${x1 + 42} ${sourceMiddleY}, ${x2 + 42} ${targetMiddleY}, ${x2} ${targetMiddleY}`,
      x: (x1 + x2) / 2 + 21,
      y: (sourceMiddleY + targetMiddleY) / 2,
    }
  }
  if (source.x <= target.x) {
    return {
      d: `M ${source.x + source.width} ${sourceMiddleY} C ${source.x + source.width + 28} ${sourceMiddleY}, ${target.x - 28} ${targetMiddleY}, ${target.x} ${targetMiddleY}`,
      x: (source.x + source.width + target.x) / 2,
      y: (sourceMiddleY + targetMiddleY) / 2,
    }
  }
  return {
    d: `M ${source.x} ${sourceMiddleY} C ${source.x - 28} ${sourceMiddleY}, ${target.x + target.width + 28} ${targetMiddleY}, ${target.x + target.width} ${targetMiddleY}`,
    x: (source.x + target.x + target.width) / 2,
    y: (sourceMiddleY + targetMiddleY) / 2,
  }
}

/**
 * Numeric bounds of one M/C path, sampled along its curves. The diagram renderer
 * only emits absolute move and cubic curves, so this stays a small parser rather
 * than a general SVG path implementation.
 */
function pathBounds(d) {
  const tokens = String(d).match(/[MC]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  const extend = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    box.minX = Math.min(box.minX, x)
    box.minY = Math.min(box.minY, y)
    box.maxX = Math.max(box.maxX, x)
    box.maxY = Math.max(box.maxY, y)
  }
  let index = 0
  let command = ''
  let x = 0
  let y = 0
  while (index < tokens.length) {
    const token = tokens[index]
    if (token === 'M' || token === 'C') {
      command = token
      index += 1
      continue
    }
    if (command === 'M') {
      x = Number(tokens[index++])
      y = Number(tokens[index++])
      extend(x, y)
    } else if (command === 'C') {
      const x1 = Number(tokens[index++])
      const y1 = Number(tokens[index++])
      const x2 = Number(tokens[index++])
      const y2 = Number(tokens[index++])
      const x3 = Number(tokens[index++])
      const y3 = Number(tokens[index++])
      for (let step = 1; step <= 16; step += 1) {
        const t = step / 16
        const u = 1 - t
        extend(
          u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
          u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
        )
      }
      x = x3
      y = y3
    } else {
      index += 1
    }
  }
  return box
}

/**
 * The visible bounds of the laid-out diagram. Node placement alone does not
 * contain a loop that routes around the nodes or its label, so the SVG viewBox
 * has to include every edge path and label as well; otherwise those marks are
 * clipped by the viewport.
 */
function diagramBounds(layout, edges) {
  const box = { minX: 0, minY: 0, maxX: layout.width, maxY: layout.height }
  const extend = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    box.minX = Math.min(box.minX, x)
    box.minY = Math.min(box.minY, y)
    box.maxX = Math.max(box.maxX, x)
    box.maxY = Math.max(box.maxY, y)
  }
  for (const node of layout.nodes) {
    extend(node.x, node.y)
    extend(node.x + node.width, node.y + node.height)
  }
  for (const edge of edges) {
    if (edge.d === undefined) continue
    const path = pathBounds(edge.d)
    if (Number.isFinite(path.minX)) {
      extend(path.minX, path.minY)
      extend(path.maxX, path.maxY)
    }
    if (edge.label.length > 0) {
      const width = edgeLabelWidth(edge.label)
      extend(edge.x - width / 2, edge.y - 9)
      extend(edge.x + width / 2, edge.y + 9)
    }
  }
  const padding = 4
  const minX = box.minX - padding
  const minY = box.minY - padding
  return {
    minX,
    minY,
    width: box.maxX + padding - minX,
    height: box.maxY + padding - minY,
  }
}

/** Draw one node with its label and optional detail lines. */
function renderNode(node) {
  const colors = toneColors(node.tone)
  const textHeight = node.label.length * 16 + (node.detail.length > 0 ? 4 + node.detail.length * 14 : 0)
  const firstBaseline = node.y + (node.height - textHeight) / 2 + 13
  const centerX = node.x + node.width / 2
  const label = node.label.map((line, index) => h(
    'tspan',
    { key: index, x: centerX, dy: index === 0 ? 0 : 16 },
    line,
  ))
  const detail = node.detail.map((line, index) => h(
    'tspan',
    { key: index, x: centerX, dy: index === 0 ? 0 : 14 },
    line,
  ))
  return h(
    'g',
    { key: node.id, className: 'dsh-chat-diagram-node' },
    h('rect', {
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      rx: 10,
      fill: colors.fill,
      stroke: colors.stroke,
      strokeWidth: colors.strokeWidth,
    }),
    h('text', {
      x: centerX,
      y: firstBaseline,
      textAnchor: 'middle',
      fontSize: 13,
      fontWeight: 600,
      fill: colors.title,
      fontFamily: 'inherit',
    }, label),
    detail.length > 0
      ? h('text', {
        x: centerX,
        y: firstBaseline + node.label.length * 16 + 2,
        textAnchor: 'middle',
        fontSize: 11.5,
        fill: colors.detail,
        fontFamily: 'inherit',
      }, detail)
      : null,
  )
}

/** Draw one edge path and its optional label. */
function renderEdge(edge, geometry, markerId) {
  const elements = [h('path', {
    key: 'path',
    d: geometry,
    fill: 'none',
    stroke: EDGE_COLOR,
    strokeWidth: 1.3,
    strokeLinecap: 'round',
    markerEnd: `url(#${markerId})`,
  })]
  if (edge.label.length > 0) {
    const width = edgeLabelWidth(edge.label)
    elements.push(h('g', { key: 'label' },
      h('rect', {
        x: edge.x - width / 2,
        y: edge.y - 9,
        width,
        height: 17,
        rx: 8.5,
        fill: EDGE_LABEL_FILL,
        stroke: 'var(--dsw-alias-border-l4, #e6e8ec)',
      }),
      h('text', {
        x: edge.x,
        y: edge.y + 3,
        textAnchor: 'middle',
        fontSize: 10.5,
        fill: NODE_MUTED_TEXT,
        fontFamily: 'inherit',
      }, edge.label),
    ))
  }
  return h('g', { key: `${edge.from}\u0000${edge.to}\u0000${edge.label}` }, elements)
}

/** Render a Diagram node from its parsed props. */
function DiagramRenderer({ props }) {
  const markerId = `dsh-chat-diagram-${React.useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const layout = layoutDiagram(props)
  const caption = typeof props.caption === 'string' ? props.caption.trim() : ''
  if (layout.nodes.length === 0) return null
  const edges = layout.edges.map(edge => {
    const geometry = edgeGeometry(edge, layout.direction, layout.nodes)
    return {
      ...edge,
      x: geometry?.x ?? 0,
      y: geometry?.y ?? 0,
      d: geometry?.d,
    }
  })
  const bounds = diagramBounds(layout, edges)
  return h(
    'figure',
    { className: 'dsh-chat-diagram' },
    h('div', { className: 'dsh-chat-diagram-scroll' },
      h('svg', {
        className: 'dsh-chat-diagram-svg',
        viewBox: `${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`,
        // The stylesheet fills the available width; this cap keeps a compact
        // diagram at its natural size instead of scaling every node and label up.
        style: { maxWidth: `${bounds.width}px` },
        role: 'img',
        'aria-label': caption.length > 0 ? caption : 'Diagram',
      },
        h('defs', null, h('marker', {
          id: markerId,
          viewBox: '0 0 8 8',
          refX: 7,
          refY: 4,
          markerWidth: 7,
          markerHeight: 7,
          orient: 'auto',
        }, h('path', { d: 'M0,0 L8,4 L0,8 z', fill: EDGE_COLOR }))),
        edges.map(edge => edge.d === undefined ? null : renderEdge(edge, edge.d, markerId)),
        layout.nodes.map(renderNode),
      )),
    caption.length > 0 ? h('figcaption', { className: 'dsh-chat-diagram-caption' }, caption) : null,
  )
}

/** One box in a Diagram; rendered only as data by the parent component. */
export const DiagramNode = defineComponent({
  name: 'DiagramNode',
  props: z.object({
    id: z.string(),
    label: z.string(),
    detail: z.string().optional(),
    tone: z.enum(['default', 'accent', 'muted']).optional(),
  }),
  description: 'One node of a Diagram: id, label, optional detail, optional tone "default" | "accent" | "muted".',
  component: () => null,
})

/** One arrow in a Diagram; rendered only as data by the parent component. */
export const DiagramEdge = defineComponent({
  name: 'DiagramEdge',
  props: z.object({
    from: z.string(),
    to: z.string(),
    label: z.string().optional(),
  }),
  description: 'One arrow of a Diagram: from node id, to node id, optional short label.',
  component: () => null,
})

/** A compact flow/architecture diagram drawn by the interface from nodes and edges. */
export const Diagram = defineComponent({
  name: 'Diagram',
  props: z.object({
    nodes: z.array(DiagramNode.ref),
    edges: z.array(DiagramEdge.ref),
    direction: z.enum(['down', 'right']).optional(),
    caption: z.string().optional(),
  }),
  description: 'Flow or architecture diagram drawn as a small vector graphic from nodes and edges (no image URL). '
    + 'Use for a process, dependency, or relationship that reads better as boxes and arrows than as a list; keep it '
    + 'compact (about 3-10 nodes). direction: "down" (default) | "right". caption is optional.',
  component: DiagramRenderer,
})
