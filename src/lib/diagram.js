// Turns a small JSON diagram spec (written by the AI, editable by the user) into clean SVG, and the
// SVG into a PNG for the Word and PDF exports. No external dependencies: every UML shape is drawn here.
//
// Spec: { type:'activity'|'flowchart'|'usecase'|'class', title, system,
//         nodes:[{id,kind,label,attributes[],methods[],side}], edges:[{from,to,label,dashed,arrow}] }
// kind: start | end | action | decision | actor | usecase | class | note
const FONT = 15, LW = 0.55, PAD = 18
const r1 = n => Math.round(n * 10) / 10
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const textW = (s, fs = FONT) => String(s).length * fs * LW
export const KINDS = ['start', 'end', 'action', 'decision', 'actor', 'usecase', 'class', 'note']
export const TYPES = ['activity', 'flowchart', 'usecase', 'class']

export function wrapText(label, maxW, fs = FONT) {
  const out = []
  for (const para of String(label ?? '').split('\n')) {
    let cur = ''
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = cur ? cur + ' ' + w : w
      if (textW(t, fs) <= maxW || !cur) { cur = t; continue }
      out.push(cur); cur = w
    }
    out.push(cur)
  }
  return out.length ? out : ['']
}

// Accepts a spec object or the raw AI reply (fenced, chatty, with a sentence before the JSON).
export function parseSpec(raw) {
  let o = raw
  if (typeof raw === 'string') {
    const s = raw.trim().replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim()
    const a = s.indexOf('{'), b = s.lastIndexOf('}')
    o = JSON.parse(a >= 0 && b > a ? s.slice(a, b + 1) : s)
  }
  if (!o || typeof o !== 'object') throw new Error('Diagram spec is not an object')
  const nodes = (Array.isArray(o.nodes) ? o.nodes : []).map((n, i) => ({
    id: String(n.id ?? 'n' + (i + 1)),
    kind: KINDS.includes(n.kind) ? n.kind : 'action',
    label: String(n.label ?? ''),
    attributes: Array.isArray(n.attributes) ? n.attributes.map(String) : [],
    methods: Array.isArray(n.methods) ? n.methods.map(String) : [],
    side: n.side === 'right' ? 'right' : 'left',
  }))
  if (!nodes.length) throw new Error('Diagram has no nodes')
  const ids = new Set(nodes.map(n => n.id))
  const edges = (Array.isArray(o.edges) ? o.edges : []).filter(e => e && ids.has(String(e.from)) && ids.has(String(e.to)))
    .map(e => ({ from: String(e.from), to: String(e.to), label: String(e.label ?? ''), dashed: !!e.dashed,
      arrow: ['arrow', 'open', 'triangle', 'diamond', 'none'].includes(e.arrow) ? e.arrow : 'arrow' }))
  const type = TYPES.includes(o.type) ? o.type : 'flowchart'
  return { type, title: String(o.title ?? ''), system: String(o.system ?? ''), nodes, edges }
}

// ---- drawing surface: collects SVG parts and tracks the bounding box
class Scene {
  constructor() { this.parts = []; this.maxx = 0; this.maxy = 0 }
  grow(x, y, w, h) { this.maxx = Math.max(this.maxx, x + w); this.maxy = Math.max(this.maxy, y + h) }
  add(s) { this.parts.push(s) }
  rect(x, y, w, h, o = {}) {
    this.grow(x, y, w, h)
    this.add(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${o.r || 0}" fill="${o.fill || '#fff'}" stroke="${o.stroke || 'none'}" stroke-width="${o.sw || 1.6}"/>`)
  }
  ellipse(cx, cy, rx, ry, o = {}) {
    this.grow(cx - rx, cy - ry, rx * 2, ry * 2)
    this.add(`<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${o.fill || '#fff'}" stroke="${o.stroke || '#222'}" stroke-width="${o.sw || 1.6}"/>`)
  }
  circle(cx, cy, r, o = {}) {
    this.grow(cx - r, cy - r, r * 2, r * 2)
    this.add(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${o.fill || '#fff'}" stroke="${o.stroke || '#222'}" stroke-width="${o.sw || 1.6}"/>`)
  }
  poly(pts, o = {}) {
    pts.forEach(([x, y]) => this.grow(x, y, 0, 0))
    this.add(`<polygon points="${pts.map(([x, y]) => r1(x) + ',' + r1(y)).join(' ')}" fill="${o.fill || '#fff'}" stroke="${o.stroke || '#222'}" stroke-width="${o.sw || 1.6}"/>`)
  }
  line(x1, y1, x2, y2, o = {}) {
    this.grow(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
    this.add(`<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${o.stroke || '#222'}" stroke-width="${o.sw || 1.5}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`)
  }
  path(d, o = {}) {
    // grow the canvas to include every point of the path, otherwise a route that goes round the
    // outside (a loop-back arrow) gets clipped at the edge of the picture
    const nums = String(d).match(/-?\d+(\.\d+)?/g) || []
    for (let i = 0; i + 1 < nums.length; i += 2) this.grow(Number(nums[i]), Number(nums[i + 1]), 0, 0)
    this.add(`<path d="${d}" fill="${o.fill || 'none'}" stroke="${o.stroke || '#222'}" stroke-width="${o.sw || 1.5}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`)
  }
  // lines of text centred on (x, y)
  text(x, y, lines, o = {}) {
    const fs = o.size || FONT, lh = fs * 1.28, n = lines.length
    lines.forEach((l, i) => {
      const ty = y - (n - 1) * lh / 2 + i * lh
      this.grow(x - textW(l, fs) / 2, ty - fs, textW(l, fs), fs * 1.6)
      this.add(`<text x="${r1(x)}" y="${r1(ty + fs * 0.35)}" font-family="Arial, Helvetica, sans-serif" font-size="${fs}" font-weight="${o.weight || 400}" fill="${o.fill || '#111'}" text-anchor="middle">${esc(l)}</text>`)
    })
  }
  // text with a white plate behind it, for edge labels that sit on a line
  label(x, y, str, o = {}) {
    const fs = o.size || 13, w = textW(str, fs) + 8, h = fs + 6
    this.rect(x - w / 2, y - h / 2, w, h, { fill: '#ffffff', r: 3 })
    this.text(x, y, [str], { size: fs, fill: o.fill || '#333' })
  }
  svg(pad = 18) {
    const w = Math.ceil(this.maxx + pad * 2), h = Math.ceil(this.maxy + pad * 2)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<rect width="${w}" height="${h}" fill="#ffffff"/><g transform="translate(${pad},${pad})">${this.parts.join('')}</g></svg>`
  }
}

// arrowheads drawn as explicit shapes so they render the same everywhere
function head(S, x, y, ang, style, fill = '#222') {
  if (!style || style === 'none') return
  const a1 = ang + Math.PI - 0.42, a2 = ang + Math.PI + 0.42, L = 11
  const p1 = [x + Math.cos(a1) * L, y + Math.sin(a1) * L], p2 = [x + Math.cos(a2) * L, y + Math.sin(a2) * L]
  if (style === 'arrow' || style === 'open') S.poly([[x, y], p1, p2], { fill: style === 'arrow' ? fill : '#fff', stroke: fill })
  else if (style === 'triangle') S.poly([[x, y], p1, p2], { fill: '#fff', stroke: fill })
  else if (style === 'diamond') { // composition: solid diamond at the far end of the line
    const ux = Math.cos(ang), uy = Math.sin(ang), D = 9, W = 5
    S.poly([[x, y], [x - ux * D - uy * W, y - uy * D + ux * W], [x - ux * D * 2, y - uy * D * 2], [x - ux * D + uy * W, y - uy * D - ux * W]], { fill: fill })
  }
}
const ang = (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1)

// ---- node geometry
function nodeBox(n) {
  if (n.kind === 'start' || n.kind === 'end') return { w: 32, h: 32, lines: [], fs: FONT }
  if (n.kind === 'decision') { const lines = wrapText(n.label, 150); return { w: Math.max(150, Math.max(...lines.map(l => textW(l))) + 46), h: Math.max(84, lines.length * 21 + 50), lines, fs: FONT } }
  if (n.kind === 'usecase') { const lines = wrapText(n.label, 170); return { w: Math.max(170, Math.max(...lines.map(l => textW(l))) + 56), h: Math.max(58, lines.length * 20 + 30), lines, fs: FONT } }
  if (n.kind === 'actor') return { w: 70, h: 96, lines: wrapText(n.label, 96), fs: FONT - 1 }
  if (n.kind === 'class') {
    const attrs = n.attributes.length ? n.attributes : [''], meth = n.methods.length ? n.methods : ['']
    const w = Math.max(textW(n.label) + 40, ...n.attributes.map(a => textW(a, 13)), ...n.methods.map(m => textW(m, 13)), 150)
    return { w, h: 30 + (attrs.length + meth.length) * 19 + 14, lines: [n.label], fs: FONT, attrs, meth }
  }
  if (n.kind === 'note') { const lines = wrapText(n.label, 190); return { w: Math.max(120, Math.max(...lines.map(l => textW(l))) + 26), h: lines.length * 20 + 22, lines, fs: FONT - 1 } }
  const lines = wrapText(n.label, 230)
  return { w: Math.max(150, Math.max(...lines.map(l => textW(l))) + PAD * 2), h: Math.max(52, lines.length * 20 + 30), lines, fs: FONT }
}

function drawNode(S, n, g, cx, cy) {
  const { w, h } = g, x = cx - w / 2, y = cy - h / 2
  if (n.kind === 'start') { S.circle(cx, cy, 14, { fill: '#1f2937' }); return }
  if (n.kind === 'end') { S.circle(cx, cy, 15); S.circle(cx, cy, 10, { fill: '#1f2937' }); return }
  if (n.kind === 'decision') { S.poly([[cx, y], [x + w, cy], [cx, y + h], [x, cy]]); S.text(cx, cy, g.lines, { size: g.fs }); return }
  if (n.kind === 'usecase') { S.ellipse(cx, cy, w / 2, h / 2); S.text(cx, cy, g.lines, { size: g.fs }); return }
  if (n.kind === 'actor') {
    const top = y + 6
    S.circle(cx, top + 11, 11)
    S.line(cx, top + 22, cx, top + 50)
    S.line(cx - 20, top + 32, cx + 20, top + 32)
    S.line(cx, top + 50, cx - 16, top + 74); S.line(cx, top + 50, cx + 16, top + 74)
    S.text(cx, y + h + 12, g.lines, { size: g.fs })
    return
  }
  if (n.kind === 'class') {
    const hName = 30, hA = g.attrs.length * 19 + 10
    S.rect(x, y, w, h, { fill: '#fff', stroke: '#222' })
    S.line(x, y + hName, x + w, y + hName)
    S.line(x, y + hName + hA, x + w, y + hName + hA)
    S.text(cx, y + hName / 2, [n.label], { size: g.fs, weight: 700 })
    g.attrs.forEach((a, i) => S.text(x + 8 + textW(a, 13) / 2, y + hName + 8 + i * 19 + 6, [a], { size: 13 }))
    g.meth.forEach((m, i) => S.text(x + 8 + textW(m, 13) / 2, y + hName + hA + 8 + i * 19 + 6, [m], { size: 13 }))
    return
  }
  if (n.kind === 'note') { S.rect(x, y, w, h, { fill: '#FFFDF3', stroke: '#B9A96B' }); S.text(cx, cy, g.lines, { size: g.fs }); return }
  S.rect(x, y, w, h, { r: Math.min(26, h / 2), fill: '#F7FAFF', stroke: '#222' })
  S.text(cx, cy, g.lines, { size: g.fs })
}

// Rank nodes top-down over the acyclic part of the graph. A DFS first marks the edges that close a
// loop; those are drawn as loops and never push a node down a rank (otherwise one dashed "go back"
// arrow reshuffles the whole page).
function layers(ns, edges) {
  const out = new Map(ns.map(n => [n.id, []]))
  edges.forEach(e => out.get(e.from).push(e))
  const state = new Map(), back = new Set()
  const walk = id => {
    state.set(id, 1)
    for (const e of out.get(id) || []) {
      const st = state.get(e.to) || 0
      if (st === 1) back.add(e)
      else if (st === 0) walk(e.to)
    }
    state.set(id, 2)
  }
  ns.forEach(n => { if (!state.get(n.id)) walk(n.id) })
  const rank = new Map(ns.map(n => [n.id, 0]))
  for (let it = 0; it < ns.length + 1; it++) {
    let ch = false
    for (const e of edges) {
      if (back.has(e)) continue
      const r = rank.get(e.from) + 1
      if (r > rank.get(e.to)) { rank.set(e.to, r); ch = true }
    }
    if (!ch) break
  }
  return { rank, back }
}

// ---- activity and flowchart: top-down ranks, diamond decisions, start/end circles
function layoutFlow(spec, S) {
  const ns = spec.nodes, idx = new Map(ns.map((n, i) => [n.id, i]))
  const { rank, back } = layers(ns, spec.edges)
  const groups = new Map()
  ns.forEach(n => { const r = rank.get(n.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(n) })
  // inside a rank keep reading order, but a "No" branch sits to the right of the "Yes" branch
  const noBranch = n => spec.edges.some(e => e.to === n.id && /^(no|false|else|n)$/i.test(e.label.trim())) ? 1 : 0
  const rows = [...groups.keys()].sort((a, b) => a - b).map(r => groups.get(r).sort((a, b) => (noBranch(a) - noBranch(b)) || (idx.get(a.id) - idx.get(b.id))))
  const geo = new Map(ns.map(n => [n.id, nodeBox(n)]))
  const GAPX = 48, GAPY = 64, titleH = spec.title ? 48 : 0
  const rowW = rows.map(r => r.reduce((s, n) => s + geo.get(n.id).w, 0) + GAPX * (r.length - 1))
  const rowH = rows.map(r => Math.max(...r.map(n => geo.get(n.id).h)))
  const W = Math.max(...rowW, spec.title ? textW(spec.title, 17) + 10 : 0)
  const pos = new Map()
  let y = titleH
  rows.forEach((row, ri) => {
    let x = (W - rowW[ri]) / 2
    for (const n of row) {
      const g = geo.get(n.id)
      pos.set(n.id, { cx: x + g.w / 2, cy: y + rowH[ri] / 2, g, n })
      x += g.w + GAPX
    }
    y += rowH[ri] + GAPY
  })
  for (const e of spec.edges) {
    const a = pos.get(e.from), b = pos.get(e.to), ra = rank.get(e.from), rb = rank.get(e.to), loop = back.has(e)
    const dash = e.dashed ? '6 5' : ''
    let tx, ty, ta
    if (rb > ra && !loop) {
      const x1 = a.cx, y1 = a.cy + a.g.h / 2, x2 = b.cx, y2 = b.cy - b.g.h / 2
      S.line(x1, y1, x2, y2, { dash }); ta = ang(x1, y1, x2, y2); head(S, x2, y2, ta, e.arrow); tx = x2; ty = y2
      if (e.label) S.label((x1 + x2) / 2 + 26, (y1 + y2) / 2, e.label)
    } else if (rb === ra) {
      const right = b.cx > a.cx
      const x1 = a.cx + (right ? a.g.w / 2 : -a.g.w / 2), y1 = a.cy, x2 = b.cx + (right ? -b.g.w / 2 : b.g.w / 2), y2 = b.cy
      const mx = (x1 + x2) / 2
      S.path(`M${r1(x1)} ${r1(y1)} L${r1(mx)} ${r1(y1)} L${r1(mx)} ${r1(y2)} L${r1(x2)} ${r1(y2)}`, { dash })
      head(S, x2, y2, right ? 0 : Math.PI, e.arrow); tx = x2; ty = y2
      if (e.label) S.label(mx, Math.min(y1, y2) - 12, e.label)
    } else { // loop back up: around the right side
      const x1 = a.cx + a.g.w / 2, y1 = a.cy, x2 = b.cx + b.g.w / 2, y2 = b.cy, xr = Math.max(x1, x2) + 34
      S.path(`M${r1(x1)} ${r1(y1)} L${r1(xr)} ${r1(y1)} L${r1(xr)} ${r1(y2)} L${r1(x2)} ${r1(y2)}`, { dash })
      head(S, x2, y2, Math.PI, e.arrow); tx = x2; ty = y2
      if (e.label) S.label(xr + 26, (y1 + y2) / 2, e.label)
    }
  }
  for (const n of ns) { const p = pos.get(n.id); drawNode(S, n, p.g, p.cx, p.cy) }
  if (spec.title) S.text(W / 2, 20, [spec.title], { size: 17, weight: 700 })
}

// ---- use case: stick-figure actors, ovals inside a system boundary
function border(p, tx, ty) {
  const { cx, cy, g, n } = p, dx = tx - cx, dy = ty - cy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d
  if (n && n.kind === 'usecase') {
    const rx = g.w / 2, ry = g.h / 2, k = 1 / Math.sqrt((ux * ux) / (rx * rx) + (uy * uy) / (ry * ry))
    return [cx + ux * k, cy + uy * k]
  }
  if (n && n.kind === 'actor') return [cx + ux * g.w / 2, cy + uy * g.h / 2]
  const k = Math.min(Math.abs((g.w / 2) / (ux || 1e-6)), Math.abs((g.h / 2) / (uy || 1e-6)))
  return [cx + ux * k, cy + uy * k]
}
function layoutUseCase(spec, S) {
  const actors = spec.nodes.filter(n => n.kind === 'actor')
  const left = actors.filter(a => a.side !== 'right'), right = actors.filter(a => a.side === 'right')
  const ucs = spec.nodes.filter(n => n.kind !== 'actor')
  const geo = new Map(spec.nodes.map(n => [n.id, nodeBox(n)]))
  const titleH = spec.title ? 48 : 0
  const leftW = left.length ? Math.max(...left.map(n => geo.get(n.id).w)) + 46 : 0
  const rightW = right.length ? Math.max(...right.map(n => geo.get(n.id).w)) + 46 : 0
  const bw = Math.max(320, ...ucs.map(n => geo.get(n.id).w + 170)) // room on both sides of the ovals for include/extend labels
  const bh = ucs.reduce((s, n) => s + geo.get(n.id).h + 36, 24)
  const pos = new Map()
  const stack = (list, x0, w) => list.forEach((n, i) => {
    const g = geo.get(n.id)
    pos.set(n.id, { cx: x0 + w / 2, cy: titleH + 24 + (bh - 24) * (i + 0.5) / list.length, g, n })
  })
  stack(left, 0, leftW); stack(right, leftW + bw, rightW)
  let y = titleH + 24
  ucs.forEach(n => { const g = geo.get(n.id); pos.set(n.id, { cx: leftW + bw / 2, cy: y + 18 + g.h / 2, g, n }); y += g.h + 36 })
  S.rect(leftW, titleH, bw, bh, { fill: '#FBFDFF', stroke: '#333', sw: 1.8 })
  S.text(leftW + bw / 2, titleH + 14, [spec.system || 'System'], { size: 15, weight: 700, fill: '#333' })
  for (const e of spec.edges) {
    const a = pos.get(e.from), b = pos.get(e.to)
    const isActor = a.n.kind === 'actor' || b.n.kind === 'actor'
    const arrow = isActor && !e.dashed ? 'none' : (e.arrow === 'arrow' ? 'open' : e.arrow)
    const gap = Math.abs(a.cy - b.cy) - (a.g.h / 2 + b.g.h / 2)
    if (!isActor && gap > 60) {
      // two use cases far apart in the column: bow the dashed arrow out to the right so it does not
      // cut straight through the ovals that sit between them
      const xr = a.cx + Math.max(a.g.w, b.g.w) / 2 + 40
      const x1 = a.cx + a.g.w / 2 - 8, x2 = b.cx + b.g.w / 2 - 8
      S.path(`M${r1(x1)} ${r1(a.cy)} C${r1(xr)} ${r1(a.cy)} ${r1(xr)} ${r1(b.cy)} ${r1(x2)} ${r1(b.cy)}`, { dash: '6 5' })
      head(S, x2, b.cy, Math.PI, arrow)
      if (e.label) S.label(xr + 30, (a.cy + b.cy) / 2, e.label, { size: 12, fill: '#444' })
      continue
    }
    const [x1, y1] = border(a, b.cx, b.cy), [x2, y2] = border(b, a.cx, a.cy)
    S.line(x1, y1, x2, y2, { dash: e.dashed || !isActor ? '6 5' : '' })
    head(S, x2, y2, ang(x1, y1, x2, y2), arrow)
    if (e.label) S.label((x1 + x2) / 2 + (isActor ? 0 : 26), (y1 + y2) / 2, e.label, { size: 12, fill: '#444' })
  }
  for (const n of spec.nodes) { const p = pos.get(n.id); drawNode(S, n, p.g, p.cx, p.cy) }
  if (spec.title) S.text((leftW + bw + rightW) / 2, 20, [spec.title], { size: 17, weight: 700 })
}

// ---- class: three-compartment boxes, association / inheritance / composition arrows
function layoutClass(spec, S) {
  const ns = spec.nodes, geo = new Map(ns.map(n => [n.id, nodeBox(n)]))
  const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(ns.length)))), rows = Math.ceil(ns.length / cols)
  const colW = [], rowH = []
  ns.forEach((n, i) => { const g = geo.get(n.id); const c = i % cols, r = Math.floor(i / cols); colW[c] = Math.max(colW[c] || 0, g.w); rowH[r] = Math.max(rowH[r] || 0, g.h) })
  const GAPX = 96, GAPY = 74, titleH = spec.title ? 48 : 0
  const pos = new Map()
  let y = titleH
  for (let r = 0; r < rows; r++) {
    let x = 0
    for (let c = 0; c < cols; c++) {
      const n = ns[r * cols + c]
      if (!n) { x += (colW[c] || 0) + GAPX; continue }
      const g = geo.get(n.id)
      pos.set(n.id, { cx: x + colW[c] / 2, cy: y + rowH[r] / 2, g, n })
      x += colW[c] + GAPX
    }
    y += rowH[r] + GAPY
  }
  const W = colW.reduce((s, w) => s + w, 0) + GAPX * (cols - 1)
  for (const e of spec.edges) {
    const a = pos.get(e.from), b = pos.get(e.to)
    const [x1, y1] = border(a, b.cx, b.cy), [x2, y2] = border(b, a.cx, a.cy)
    S.line(x1, y1, x2, y2, { dash: e.dashed ? '6 5' : '' })
    if (e.arrow === 'diamond') { head(S, x1, y1, ang(x2, y2, x1, y1), 'diamond') } else head(S, x2, y2, ang(x1, y1, x2, y2), e.arrow)
    if (e.label) S.label((x1 + x2) / 2, (y1 + y2) / 2 - 12, e.label, { size: 12, fill: '#444' })
  }
  for (const n of ns) { const p = pos.get(n.id); drawNode(S, n, p.g, p.cx, p.cy) }
  if (spec.title) S.text(W / 2, 20, [spec.title], { size: 17, weight: 700 })
}

export function renderSVG(raw) {
  const spec = typeof raw === 'string' ? parseSpec(raw) : parseSpec(JSON.parse(JSON.stringify(raw)))
  const S = new Scene()
  if (spec.type === 'usecase') layoutUseCase(spec, S)
  else if (spec.type === 'class') layoutClass(spec, S)
  else layoutFlow(spec, S)
  return S.svg()
}

// Rasterise the SVG at 2x into a white PNG (browser only). jsPDF and docx both take the PNG as is.
export function svgToPng(svg, scale = 2) {
  return new Promise((ok, bad) => {
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth || 800, h = img.naturalHeight || 600
      const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale)
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.setTransform(scale, 0, 0, scale, 0, 0)
      g.drawImage(img, 0, 0)
      ok({ dataUrl: c.toDataURL('image/png'), jpegUrl: c.toDataURL('image/jpeg', 0.95), w, h, img }) // img: the drawn SVG, for the canvas PDF path
    }
    img.onerror = () => bad(new Error('Could not render the diagram picture'))
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
}
export function dataUrlToBytes(dataUrl) {
  const b = atob(dataUrl.split(',')[1]), a = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i)
  return a
}
