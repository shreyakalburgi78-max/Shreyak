// Finds matrices and tables in plain text. Shared by the tidy step and the Word, Excel and PDF exports.
// Matrix rows look like: "A = [1 2 3]" then "[4 5 6]", or inline "[1 2; 3 4]".
const MROW = /^\s*(?:([A-Za-z][\w']{0,3})\s*=\s*)?([\[(|‖])\s*(.+?)\s*([\])|‖])\s*$/
const MATHCH = /[∑∫√π∞≤≥≠≈±×÷∂∇θαβγδεζηλμνξρσφψωΔΩΠΣ²³⁴⁵⁶⁷⁸⁹⁰¹₀₁₂₃₄₅₆₇₈₉½⅓¼¾]|\\[a-zA-Z]+|[A-Za-z0-9)]\^[\w({-]/
const okCell = c => c.length <= 14 && !/[\[\]]/.test(c)
const splitCells = s => s.split(/\s*;\s*|\s*,\s*|\s+/).filter(Boolean)
export function matrixRow(line) {
  const m = line.match(MROW); if (!m) return null
  const inner = m[3]
  if (inner.includes(';')) { // whole matrix on one line
    const rows = inner.split(';').map(r => splitCells(r.trim())).filter(r => r.length)
    if (rows.length >= 2 && rows.every(r => r.every(okCell))) return { label: m[1] || '', inline: rows }
    return null
  }
  const cells = splitCells(inner)
  if (!cells.length || !cells.every(okCell) || cells.some(c => c.length > 8)) return null
  return { label: m[1] || '', cells }
}
const cellsOf = line => {
  const t = line.trim(); if (!t) return null
  if (/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(t) && t.includes('|')) return 'sep'
  if (line.includes('\t')) return line.split('\t').map(c => c.trim())
  if (t.includes('|')) return t.replace(/^\||\|$/g, '').split('|').map(c => c.trim())
  if (/\S\s{2,}\S/.test(t)) return t.split(/\s{2,}/).map(c => c.trim())
  return null
}
export const PAGE_RE = /^\s*-{3,}\s*Page\s+\d+\s*-{3,}\s*$/
const STRONG = /^\s*(def\s+\w+.*:|class\s+\w+.*:|import\s+\w|from\s+\S+\s+import|for\s+.+\s+in\s+.+:|for\s*\(.*\)|while\s*.+:|if\s+.+:|if\s*\(.*\)|elif\s+.+:|else\s*:|try\s*:|except.*:|return\b|print\s*\(|#include|public\s|static\s|void\s|int\s+\w+|function\s|const\s|let\s|var\s|[{}]\s*;?)/
const MEDIUM = /^\s*[\w.\[\]]+\s*=\s*\S|^\s*[\w.]+\(.*\)\s*;?\s*$/
const isStrong = l => STRONG.test(l), isMedium = l => MEDIUM.test(l) || /^\s*(#|\/\/)/.test(l)
// Group runs of code-looking text lines into {kind:'code'} blocks (3+ lines, at least one clear keyword or 3 assignments/calls)
function markCode(items) {
  const out = []
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (it.kind !== 'text') { out.push(it); continue }
    let k = i, strong = 0, med = 0, lastCode = -1
    while (k < items.length && items[k].kind === 'text') {
      const l = items[k].lines[0]
      const indented = /^( {2,}|\t)\S/.test(l) && lastCode >= 0 && k - lastCode <= 2
      if (isStrong(l)) { strong++; lastCode = k } else if (isMedium(l) || indented) { med++; lastCode = k }
      else if (!l.trim() && lastCode >= 0) { /* blank line inside code */ } else break
      k++
    }
    while (k > i && !items[k - 1].lines[0].trim()) k-- // trim trailing blank lines
    if (k - i >= 3 && (strong >= 1 || med >= 3)) { out.push({ kind: 'code', start: items[i].start, end: items[k - 1].end, lines: items.slice(i, k).map(x => x.lines[0]) }); i = k - 1 }
    else out.push(it)
  }
  return out
}
// Returns [{kind:'text'|'code'|'pagebreak',start,end,lines} | {kind:'matrix',start,end,label,rows} | {kind:'table',start,end,rows}]
export function findBlocks(text) {
  const lines = text.split('\n').map(l => l.replace(/\$/g, '')), raw = text.split('\n'), out = []
  const mr = lines.map(matrixRow), tc = lines.map(cellsOf)
  for (let i = 0; i < raw.length; i++) {
    if (mr[i]?.inline) { out.push({ kind: 'matrix', start: i, end: i, label: mr[i].label, rows: mr[i].inline }); continue }
    if (mr[i]?.cells) {
      let k = i; while (k < raw.length && mr[k]?.cells) k++
      const rows = mr.slice(i, k), labels = rows.filter(r => r.label).length
      if (k - i >= 2 && labels <= 1) { out.push({ kind: 'matrix', start: i, end: k - 1, label: rows.find(r => r.label)?.label || '', rows: rows.map(r => r.cells) }); i = k - 1; continue }
    }
    if (tc[i] && tc[i] !== 'sep') {
      let k = i; while (k < raw.length && tc[k]) k++
      const block = tc.slice(i, k).filter(x => x !== 'sep')
      if (block.length >= 2 && block.every(r => r.length >= 2)) { out.push({ kind: 'table', start: i, end: k - 1, rows: block }); i = k - 1; continue }
    }
    if (tc[i] === 'sep') continue
    out.push(PAGE_RE.test(raw[i]) ? { kind: 'pagebreak', start: i, end: i, lines: [raw[i]] } : { kind: 'text', start: i, end: i, lines: [raw[i]] })
  }
  return markCode(out)
}
// Which lines must never be touched by tidy: matrix blocks and lines with math symbols.
export function protectedLines(text) {
  const raw = text.split('\n'), p = raw.map(l => MATHCH.test(l.replace(/\$/g, '')))
  for (const b of findBlocks(text)) if (b.kind === 'matrix') for (let i = b.start; i <= b.end; i++) p[i] = true
  return p
}
export const hasMath = text => protectedLines(text).some(Boolean)
// Pad a block into aligned plain-text rows (used for PDF)
export function alignRows(rows, brackets) {
  const w = []; rows.forEach(r => r.forEach((c, i) => { w[i] = Math.max(w[i] || 0, String(c).length) }))
  return rows.map(r => { const s = r.map((c, i) => String(c).padEnd(w[i])).join('  ').trimEnd(); return brackets ? `[ ${s} ]` : s })
}

// A page is a diagram when the AI marked it with [DIAGRAM], or when the text looks like label soup:
// at most 3 lines, 8-120 words, no sentence punctuation and no math - what a flowchart or UML photo
// usually transcribes to. Exports embed the original photo for these pages instead of trusting the words.
export function diagramKind(pageText) {
  const m = pageText.match(/^\s*\[DIAGRAM\]\s*(.*)$/m)
  if (m) return { marked: true, caption: m[1].trim(), rest: pageText.replace(m[0], '').trim() }
  const lines = pageText.split('\n').map(l => l.trim()).filter(Boolean)
  const words = pageText.split(/\s+/).filter(Boolean).length
  const sentences = (pageText.match(/[.!?](\s|$)/g) || []).length
  if (lines.length > 0 && lines.length <= 3 && words >= 8 && words <= 120 && sentences === 0 && !hasMath(pageText)) return { marked: false, caption: '', rest: pageText.trim() }
  return null
}
