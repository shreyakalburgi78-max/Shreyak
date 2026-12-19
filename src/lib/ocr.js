import Tesseract from 'tesseract.js'
// Shrink to max 1600px JPEG so uploads stay small
export function shrink(file, max = 1400) {
  return new Promise((ok, bad) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      ok(c.toDataURL('image/jpeg', 0.8).split(',')[1])
    }; img.onerror = bad; img.src = URL.createObjectURL(file)
  })
}
export class AIError extends Error { constructor(msg, code) { super(msg); this.code = code } }
export async function cleanWithAI(text) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 35000)
  try {
    const r = await fetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cleanOnly: true, rawText: text }), signal: ctl.signal })
    if (!r.ok) return null
    const j = await r.json(); return j.cleaned || null
  } catch { return null } finally { clearTimeout(timer) }
}
export async function readWithAI(file, lang) {
  const image = await shrink(file)
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 58000)
  let r
  try {
    r = await fetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image, mime: 'image/jpeg', lang }), signal: ctl.signal })
  } catch (e) {
    throw new AIError(e.name === 'AbortError' ? 'AI took too long (timeout)' : 'Could not reach /api/ocr. Open the deployed site, not a local file.', e.name === 'AbortError' ? 'timeout' : 'unreachable')
  } finally { clearTimeout(timer) }
  const ct = r.headers.get('content-type') || ''
  if (r.status === 504 || r.status === 408) throw new AIError('The AI took too long (server time limit). Try a smaller or clearer photo, or one page at a time, then Retry.', 'timeout')
  if (!ct.includes('json')) throw new AIError(r.status === 404 ? '/api/ocr not found. The API function is not deployed (deploy the whole project folder to Vercel).' : `Unexpected reply from /api/ocr (HTTP ${r.status})`, r.status === 404 ? 'not_found' : 'bad_reply')
  const j = await r.json()
  if (!r.ok) throw new AIError((j.error || 'AI error') + (j.providerStatus ? ` (provider HTTP ${j.providerStatus})` : ''), j.code || 'provider')
  return { text: j.text, cleaned: j.cleaned || null, provider: j.provider, model: j.model, backup: !!j.backup }
}
// Translation of text that was already read. The notes go to the same function one part at a time (a long set of
// pages is too much for a single answer), and the parts come back joined in the same order, line for line.
const PART = 2500 // characters per request, cut between lines so no line is ever split
function splitForTranslate(text) {
  const parts = []; let cur = ''
  for (const line of String(text).split('\n')) {
    if (cur && cur.length + line.length + 1 > PART) { parts.push(cur); cur = '' }
    cur = cur ? cur + '\n' + line : line
  }
  if (cur) parts.push(cur)
  return parts
}
async function translatePart(text, target) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 55000)
  let r
  try {
    r = await fetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ translateOnly: true, rawText: text, target }), signal: ctl.signal })
  } catch (e) {
    throw new AIError(e.name === 'AbortError' ? 'Translation took too long (timeout)' : 'Could not reach /api/ocr. Open the deployed site, not a local file.', e.name === 'AbortError' ? 'timeout' : 'unreachable')
  } finally { clearTimeout(timer) }
  const ct = r.headers.get('content-type') || ''
  if (r.status === 504 || r.status === 408) throw new AIError('The AI took too long to translate this part (server time limit). Try one page at a time.', 'timeout')
  if (!ct.includes('json')) throw new AIError(r.status === 404 ? '/api/ocr not found. The API function is not deployed (deploy the whole project folder to Vercel).' : `Unexpected reply from /api/ocr (HTTP ${r.status})`, r.status === 404 ? 'not_found' : 'bad_reply')
  const j = await r.json()
  if (!r.ok) throw new AIError((j.error || 'AI error') + (j.providerStatus ? ` (provider HTTP ${j.providerStatus})` : ''), j.code || 'provider')
  if (!j.text) throw new AIError('The AI returned an empty translation', 'empty')
  return j.text
}
// target is 'hin', 'mar' or 'eng'. onProgress(i, n) shows which part is being translated.
export async function translateWithAI(text, target, onProgress) {
  const parts = splitForTranslate(text), out = []
  for (let i = 0; i < parts.length; i++) {
    if (onProgress) onProgress(i + 1, parts.length)
    try { out.push(await translatePart(parts[i], target)) }
    catch (e) { // say which part failed, so a long set of notes is not a mystery
      throw new AIError(parts.length > 1 ? `Part ${i + 1} of ${parts.length} failed: ${e.message}` : e.message, e.code)
    }
  }
  return out.join('\n')
}
export async function readWithTesseract(file, lang, onProgress) {
  const r = await Tesseract.recognize(file, lang, { logger: m => m.status === 'recognizing text' && onProgress(m.progress) })
  return r.data.text.trim()
}

// Diagram pages get their own short request: the model returns a JSON description of the shapes, which
// the browser renders as clean SVG (see lib/diagram.js). Null when the model cannot produce one.
export async function readDiagramWithAI(file) {
  const image = await shrink(file)
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 58000)
  try {
    const r = await fetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ diagramOnly: true, image, mime: 'image/jpeg' }), signal: ctl.signal })
    if (!r.ok) return null
    const j = await r.json(); return j.diagram || null
  } catch { return null } finally { clearTimeout(timer) }
}
