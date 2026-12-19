import { Document, Packer, Paragraph, TextRun, PageBreak, Table, TableRow, TableCell, WidthType, BorderStyle, TableLayoutType, ImageRun } from 'docx'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { findBlocks, alignRows, diagramKind } from './grid.js'
import { renderSVG, svgToPng, dataUrlToBytes } from './diagram.js'
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
// Split flat blocks into pages at the "----- Page N -----" markers.
const PAGE_SPLIT = blocks => { const pages = [[]]; for (const b of blocks) { if (b.kind === 'pagebreak') pages.push([]); else pages[pages.length - 1].push(b) } return pages }
const pageTextOf = blocks => blocks.map(b => b.lines ? b.lines.join('\n') : b.rows.map(r => r.join(' ')).join('\n')).join('\n')
// Load each page's photo for embedding: data URL + Image for PDF, raw bytes for Word.
async function prepImages(pages) {
  if (!pages || !pages.length) return []
  return Promise.all(pages.map(async p => {
    if (!p) return null
    if (p.diagram) { // diagram page: draw it at 2x and put that in the document
      try {
        const { dataUrl, jpegUrl, w, h, img } = await svgToPng(renderSVG({ ...p.diagram, title: '' }), 2)
        return { kind: 'diagram', title: p.diagram.title || '', dataUrl, pdfUrl: jpegUrl, img, buf: dataUrlToBytes(dataUrl), w, h, fmt: 'PNG' }
      } catch { /* drawing failed: fall back to the photo below */ }
    }
    if (!p.file || !p.embedPhoto) return null // no handwritten photo in the file unless asked for
    try {
      const rawUrl = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(p.file) })
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = rawUrl })
      const buf = await p.file.arrayBuffer()
      // jsPDF cannot read the dimensions of every camera JPEG, so the PDF gets a canvas re-encode (always parseable), Word keeps the original bytes.
      const c = document.createElement('canvas'); c.width = img.naturalWidth || 1; c.height = img.naturalHeight || 1
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0)
      // PNG for the photo fallback too: docx names the media file after the type it is told, and a JPEG
      // called .png confuses Word. Everything this exporter embeds is a real PNG.
      const dataUrl = c.toDataURL('image/png')
      return { kind: 'photo', dataUrl, pdfUrl: c.toDataURL('image/jpeg', 0.92), img, buf: dataUrlToBytes(dataUrl), w: c.width, h: c.height, fmt: 'PNG' }
    } catch { return null }
  }))
}
const num = c => (/^-?\d+(\.\d+)?$/.test(c) ? Number(c) : c)

// ---- Excel: matrices and tables become real rows and columns; other lines stay in column A
export function textToRows(text) {
  const rows = []
  for (const b of findBlocks(text)) {
    if (b.kind === 'text' || b.kind === 'pagebreak') { const dm = b.lines[0].match(/^\s*\[DIAGRAM\]\s*(.*)/); rows.push([dm ? 'Diagram: ' + (dm[1].trim() || 'see the original photo') + ' (redrawn in the Word/PDF export)' : b.lines[0].trim()]) }
    else if (b.kind === 'code') b.lines.forEach(l => rows.push([l.replace(/\s+$/, '')]))  // keep indentation
    else if (b.kind === 'table') b.rows.forEach(r => rows.push(r.map(num)))
    else b.rows.forEach((r, i) => rows.push([...(b.label ? [i === 0 ? b.label + ' =' : ''] : []), ...r.map(num)])) // label in column A, entries start in B
  }
  return rows
}
export function exportXlsx(text, name = 'notes') {
  const rows = textToRows(text)
  const ws = XLSX.utils.aoa_to_sheet(rows)
  const w = []; rows.forEach(r => r.forEach((c, i) => { w[i] = Math.max(w[i] || 8, Math.min(60, String(c).length + 2)) })); ws['!cols'] = w.map(x => ({ wch: x }))
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Notes'); XLSX.writeFile(wb, name + '.xlsx')
}

// ---- Word: matrices get bracket lines, tables get a grid; other lines are paragraphs
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, line = { style: BorderStyle.SINGLE, size: 8, color: '000000' }, thin = { style: BorderStyle.SINGLE, size: 4, color: '888888' }
const cell = (t, borders, bold, w) => new TableCell({ borders, width: w ? { size: w, type: WidthType.DXA } : undefined, margins: { left: 120, right: 120 }, children: [new Paragraph({ children: [new TextRun({ text: String(t), bold })] })] })
function pushWordBlock(out, b) {
  if (b.kind === 'text') out.push(new Paragraph({ children: [new TextRun(b.lines[0])] }))
  else if (b.kind === 'code') { // monospace, shaded, indentation kept
    b.lines.forEach(l => out.push(new Paragraph({ spacing: { after: 0, line: 240 }, shading: { fill: 'F2F2F2' }, children: [new TextRun({ text: l.replace(/\t/g, '    ').replace(/\s+$/, '') || ' ', font: 'Courier New', size: 20 })] })))
    out.push(new Paragraph(''))
  }
  else if (b.kind === 'table') { // columns sized by content, text wraps inside cells, table fits the page width
    const n = Math.max(...b.rows.map(r => r.length)), TOTAL = 9000, len = c => String(c ?? '').length
    const nat = Array.from({ length: n }, (_, i) => Math.max(...b.rows.map(r => len(r[i])), 3)), mn = Array.from({ length: n }, (_, i) => Math.min(nat[i], Math.max(...b.rows.map(r => Math.max(0, ...String(r[i] ?? '').split(/\s+/).map(w => w.length))), 3)))
    // each column first gets room for its content (up to 30 characters), then the rest of the page width goes to the longest columns
    const floor = nat.map(x => Math.min(x, 30) * 115 + 240), sf = floor.reduce((x, y) => x + y, 0), extra = nat.map(x => Math.max(0, x - 30)), se = extra.reduce((x, y) => x + y, 0)
    let widths
    if (sf >= TOTAL) widths = floor.map(x => Math.floor(x * TOTAL / sf))
    else widths = floor.map((x, i) => Math.floor(x + (TOTAL - sf) * (se ? extra[i] / se : x / sf)))
    out.push(new Table({ width: { size: TOTAL, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED,
      rows: b.rows.map((r, ri) => new TableRow({ tableHeader: ri === 0, cantSplit: true, children: widths.map((cw, ci) => new TableCell({ width: { size: cw, type: WidthType.DXA }, borders: { top: thin, bottom: thin, left: thin, right: thin }, shading: ri === 0 ? { fill: 'EDEDED' } : undefined, margins: { left: 100, right: 100, top: 40, bottom: 40 }, children: [new Paragraph({ children: [new TextRun({ text: String(r[ci] ?? ''), bold: ri === 0 })] })] })) })) }), new Paragraph(''))
  }
  else { // matrix: fixed column widths sized to content (without them Word renders 5-pixel columns and the numbers vanish)
    const n = Math.max(...b.rows.map(r => r.length)), ncols = n + (b.label ? 1 : 0)
    const colLen = ci => Math.max(...b.rows.map(r => (b.label ? (ci === 0 ? (r.length ? b.label.length + 2 : 0) : String(r[ci - 1] ?? '').length) : String(r[ci] ?? '').length)), 1)
    let widths = Array.from({ length: ncols }, (_, ci) => Math.min(30, colLen(ci)) * 115 + 240)
    const sf = widths.reduce((x, y) => x + y, 0); if (sf > 9000) widths = widths.map(x => Math.floor(x * 9000 / sf))
    const rows = b.rows.map((r, ri) => {
      const cs = []
      if (b.label) cs.push(cell(ri === Math.floor(b.rows.length / 2) ? b.label + ' =' : '', { top: none, bottom: none, left: none, right: none }, false, widths[0]))
      for (let i = 0; i < n; i++) cs.push(cell(r[i] ?? '', { top: none, bottom: none, left: i === 0 ? line : none, right: i === n - 1 ? line : none }, false, widths[i + (b.label ? 1 : 0)]))
      return new TableRow({ children: cs })
    })
    out.push(new Table({ width: { size: widths.reduce((x, y) => x + y, 0), type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, rows }), new Paragraph(''))
  }
}
// A diagram page keeps its caption (and the transcribed words when the AI did not mark it), then the original photo.
function pushDiagramWord(out, dg, blocks, im) {
  const caption = (im && im.title) || dg.caption || ''
  if (im && im.kind === 'diagram') {
    out.push(new Paragraph({ spacing: { after: 140 }, children: [new TextRun({ text: 'Diagram: ' + (caption || 'redrawn from the photo'), bold: true })] }))
  } else if (im) { // opt-in: the original photo of a page that could not be redrawn
    out.push(new Paragraph({ children: [new TextRun({ text: 'Diagram: ' + (caption || 'original photo'), bold: true })] }))
    ;(dg.rest || '').split('\n').forEach(l => l.trim() && out.push(new Paragraph({ children: [new TextRun(l)] })))
  } else { // not redrawn and no photo requested: one plain line, the page stays in the editor
    if (caption) out.push(new Paragraph({ children: [new TextRun({ text: 'Diagram: ' + caption, bold: true })] }))
    out.push(new Paragraph({ children: [new TextRun({ text: '[Diagram not redrawn]', italics: true })] }))
  }
  if (im) {
    const sc = Math.min(620 / im.w, 800 / im.h, 1)
    out.push(new Paragraph({ spacing: { before: 60 }, children: [new ImageRun({ type: im.fmt === 'PNG' ? 'png' : 'jpg', data: im.buf, transformation: { width: Math.max(1, Math.round(im.w * sc)), height: Math.max(1, Math.round(im.h * sc)) } })] }))
    out.push(new Paragraph(''))
  }
}
export function wordChildren(text, images = []) {
  const out = []
  PAGE_SPLIT(findBlocks(text)).forEach((blocks, pi) => {
    if (pi) out.push(new Paragraph({ children: [new PageBreak()] }))
    const dg = diagramKind(pageTextOf(blocks))
    if (dg) pushDiagramWord(out, dg, blocks, images[pi])
    else blocks.forEach(b => pushWordBlock(out, b))
  })
  return out
}

export async function exportDocx(text, name = 'notes', pages) {
  const images = await prepImages(pages)
  const d = new Document({ sections: [{ children: wordChildren(text, images) }] })
  save(await Packer.toBlob(d), name + '.docx')
}

// ---- PDF
// Plain Latin text (plus bullets, dashes, curly quotes) is real PDF text. Greek, math symbols and Hindi/Marathi are not in the
// built-in PDF fonts, so those documents are drawn as page pictures with browser fonts. Tables are laid out in real columns:
// column widths follow the content, cell text wraps, and nothing is cut at the page edge.
const needsPicture = t => /[^\u0000-\u00FF\u2022\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u20AC\u2122]/.test(t)
function pushPdfBlock(out, b) {
  if (b.kind === 'text') out.push({ t: 'body', text: b.lines[0] })
  else if (b.kind === 'code') b.lines.forEach(l => out.push({ t: 'mono', code: true, text: l.replace(/\t/g, '    ').replace(/\s+$/, '') }))
  else if (b.kind === 'table') out.push({ t: 'table', rows: b.rows })
  else {
    const al = alignRows(b.rows, true), lab = b.label ? b.label + ' = ' : ''
    al.forEach((l, k) => out.push({ t: 'mono', text: (k === Math.floor(al.length / 2) ? lab : ' '.repeat(lab.length)) + l }))
  }
}
function pushDiagramPdf(out, dg, blocks, im) {
  const caption = (im && im.title) || dg.caption || ''
  if (im && im.kind === 'diagram') {
    out.push({ t: 'body', text: 'Diagram: ' + (caption || 'redrawn from the photo') })
  } else if (im) {
    out.push({ t: 'body', text: 'Diagram: ' + (caption || 'original photo') })
    ;(dg.rest || '').split('\n').forEach(l => l.trim() && out.push({ t: 'body', text: l }))
  } else {
    if (caption) out.push({ t: 'body', text: 'Diagram: ' + caption })
    out.push({ t: 'body', text: '[Diagram not redrawn]' })
  }
  if (im) out.push({ t: 'img', im })
}
function pdfItems(text, images = []) {
  const out = []
  PAGE_SPLIT(findBlocks(text)).forEach((blocks, pi) => {
    if (pi) out.push({ t: 'break' })
    const dg = diagramKind(pageTextOf(blocks))
    if (dg) pushDiagramPdf(out, dg, blocks, images[pi])
    else blocks.forEach(b => pushPdfBlock(out, b))
  })
  return out
}
// wrap a string to a width; very long words are cut by characters instead of overflowing
function wrap(s, maxW, m) {
  const out = []
  for (const para of String(s).split('\n')) {
    let cur = ''
    for (const tok of para.split(/(\s+)/)) {
      if (!tok) continue
      if (m(cur + tok) <= maxW) { cur += tok; continue }
      if (cur.trim()) { out.push(cur.trimEnd()); cur = ''; if (/^\s+$/.test(tok)) continue }
      let t = tok
      while (m(t) > maxW && t.length > 1) { let k = t.length - 1; while (k > 1 && m(t.slice(0, k)) > maxW) k--; out.push(t.slice(0, k)); t = t.slice(k) }
      cur = t
    }
    out.push(cur.trimEnd())
  }
  return out
}
function columnWidths(rows, W, m, pad) {
  const n = Math.max(...rows.map(r => r.length)), nat = [], mn = []
  for (let i = 0; i < n; i++) {
    const cells = rows.map(r => String(r[i] ?? ''))
    nat[i] = Math.max(...cells.map(c => Math.max(...c.split('\n').map(m)))) + 2 * pad
    mn[i] = Math.min(nat[i], Math.max(...cells.map(c => Math.max(0, ...c.split(/\s+/).map(m)))) + 2 * pad)
  }
  const sum = a => a.reduce((x, y) => x + y, 0)
  if (sum(nat) <= W) return nat
  const sm = sum(mn)
  if (sm >= W) return mn.map(x => x * W / sm)
  const ex = nat.map((x, i) => x - mn[i]), rem = W - sm
  return mn.map((x, i) => x + ex[i] * rem / sum(ex))
}
// s = a page surface: { x0, W, top, bottom, y, font(kind, scale), lh(kind), m(str), text(str, x, baselineY), rect(x, y, w, h, {fill, stroke}), newPage() }
function renderItems(items, s) {
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (it.t === 'break') { s.newPage(); continue }
    if (it.t === 'body') {
      s.font('body'); const lh = s.lh('body')
      for (const row of it.text ? wrap(it.text, s.W, s.m) : ['']) { if (s.y + lh > s.bottom) s.newPage(); s.font('body'); s.text(row, s.x0, s.y + lh * 0.75); s.y += lh }
    } else if (it.t === 'mono') { // a run of monospace lines shares one font size so grids stay aligned and fit the width
      let k = i; while (k < items.length && items[k].t === 'mono') k++
      const run = items.slice(i, k); i = k - 1
      s.font('mono', 1); const w1 = Math.max(...run.map(r => s.m(r.text))), sc = Math.max(0.55, Math.min(1, s.W / (w1 || 1)))
      s.font('mono', sc); const lh = s.lh('mono') * sc
      for (const r of run) for (const row of wrap(r.text, s.W, s.m)) {
        if (s.y + lh > s.bottom) { s.newPage(); s.font('mono', sc) }
        if (r.code) s.rect(s.x0 - 1.5, s.y, s.W + 3, lh, { fill: 242 })
        s.text(row, s.x0, s.y + lh * 0.75); s.y += lh
      }
    } else if (it.t === 'img') {
      const sc = Math.min(s.W / it.im.w, (s.bottom - s.top - 20) / it.im.h, 1), w = it.im.w * sc, h = it.im.h * sc
      if (s.y + h > s.bottom) s.newPage()
      s.image(it.im, s.x0, s.y, w, h); s.y += h + s.pad * 2
    } else if (it.t === 'table') {
      s.font('tblbold'); const pad = s.pad, lh = s.lh('tbl'), ws = columnWidths(it.rows, s.W, s.m, pad) // measured in bold so header cells never wrap by letter
      s.y += pad
      it.rows.forEach((r, ri) => {
        const head = ri === 0, kind = head ? 'tblbold' : 'tbl'; s.font(kind)
        const cells = ws.map((w, ci) => wrap(r[ci] ?? '', w - 2 * pad, s.m)), h = Math.max(...cells.map(c => c.length)) * lh + 2 * pad
        if (s.y + h > s.bottom) { s.newPage(); s.font(kind) }
        let x = s.x0
        cells.forEach((lines, ci) => {
          s.rect(x, s.y, ws[ci], h, { fill: head ? 235 : null, stroke: true })
          s.font(kind); lines.forEach((l, li) => s.text(l, x + pad, s.y + pad + lh * (li + 0.78)))
          x += ws[ci]
        })
        s.y += h
      })
      s.y += pad * 2
    }
  }
}
function pdfText(items, name) {
  const p = new jsPDF(); const S = { x0: 15, W: 180, top: 15, bottom: 282, y: 15, pad: 1.6 }
  const F = { body: ['helvetica', 'normal', 12, 7], bold: ['helvetica', 'bold', 12, 7], tbl: ['helvetica', 'normal', 10, 5], tblbold: ['helvetica', 'bold', 10, 5], mono: ['courier', 'normal', 10, 6] }
  S.font = (k, sc = 1) => { const f = F[k]; p.setFont(f[0], f[1]); p.setFontSize(f[2] * (k === 'mono' ? sc : 1)) }
  S.lh = k => F[k][3]; S.m = str => p.getTextWidth(str); S.text = (str, x, y) => p.text(str, x, y)
  S.rect = (x, y, w, h, o = {}) => { if (o.fill != null) p.setFillColor(o.fill); p.setDrawColor(120); p.setLineWidth(0.2); p.rect(x, y, w, h, o.stroke ? (o.fill != null ? 'FD' : 'S') : 'F') }
  S.image = (im, x, y, w, h) => { const u = im.pdfUrl || im.dataUrl; p.addImage(u, u.indexOf('image/png') > 0 ? 'PNG' : 'JPEG', x, y, w, h) }
  S.newPage = () => { p.addPage(); S.y = S.top }
  renderItems(items, S); p.save(name + '.pdf')
}
function pdfPicture(items, name) {
  const SC = 2, PW = 595, PH = 842, M = 40, p = new jsPDF({ unit: 'pt', format: 'a4' })
  let c, g, first = true
  const S = { x0: M, W: PW - 2 * M, top: M, bottom: PH - M, y: M, pad: 5 }
  const fresh = () => { c = document.createElement('canvas'); c.width = PW * SC; c.height = PH * SC; g = c.getContext('2d'); g.scale(SC, SC); g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); g.fillStyle = '#000'; S.y = M }
  const flush = () => { if (!first) p.addPage(); first = false; p.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, PW, PH) }
  const SANS = '"Noto Sans", "Nirmala UI", "Mangal", "DejaVu Sans", Arial, sans-serif', MONO = '"Courier New", "DejaVu Sans Mono", monospace'
  const F = { body: [`14px ${SANS}`, 20], bold: [`bold 14px ${SANS}`, 20], tbl: [`12.5px ${SANS}`, 17], tblbold: [`bold 12.5px ${SANS}`, 17], mono: [`13px ${MONO}`, 18] }
  S.font = (k, sc = 1) => { g.font = k === 'mono' ? `${13 * sc}px ${MONO}` : F[k][0] }
  S.lh = k => F[k][1]; S.m = str => g.measureText(str).width
  S.text = (str, x, y) => { g.fillStyle = '#000'; g.fillText(str, x, y) }
  S.rect = (x, y, w, h, o = {}) => { if (o.fill != null) { g.fillStyle = `rgb(${o.fill},${o.fill},${o.fill})`; g.fillRect(x, y, w, h) } if (o.stroke) { g.strokeStyle = '#777'; g.lineWidth = 0.8; g.strokeRect(x, y, w, h) } g.fillStyle = '#000' }
  S.image = (im, x, y, w, h) => g.drawImage(im.img, x, y, w, h)
  S.newPage = () => { flush(); fresh() }
  fresh(); renderItems(items, S); flush(); p.save(name + '.pdf')
}
export async function exportPdf(text, name = 'notes', pages) {
  const images = await prepImages(pages)
  const items = pdfItems(text, images)
  needsPicture(text) ? pdfPicture(items, name) : pdfText(items, name)
}
export const exportTxt = (text, name = 'notes') => save(new Blob([text], { type: 'text/plain' }), name + '.txt')
