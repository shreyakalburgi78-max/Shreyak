// Vercel serverless function. Keys live only in Vercel env vars, never in the browser.
// This version uses DeepSeek only. Optional DEEPSEEK_MODEL overrides the model.
let TMO = 40000 // per provider call, ms
const NAMES = { eng: 'English', hin: 'Hindi', mar: 'Marathi', 'eng+hin': 'English and Hindi' }
const DIAGRAM_PROMPT = 'You convert a photo of a diagram into a small JSON description that a renderer turns into a clean digital diagram. ' +
  'Reply with JSON only: no markdown fences, no explanation, no comments. Shape: ' +
  '{"type":"activity|usecase|class","title":"short title","system":"system name for a use case diagram","nodes":[...],"edges":[...]}. ' +
  'A node is {"id":"n1","kind":"start|end|action|decision|actor|usecase|class","label":"text in the shape","attributes":["- field: type"],"methods":["+ method()"],"side":"left|right"}. ' +
  'An edge is {"from":"n1","to":"n2","label":"Yes","dashed":false,"arrow":"arrow|open|triangle|diamond|none"}. ' +
  'RULES: activity or flowchart: a "start" node first, each activity as kind "action", each condition as kind "decision" with its two edges labelled Yes and No, a single "end" node last. ' +
  'use case: people as kind "actor" (side "right" for actors drawn on the right), each oval as kind "usecase", the system boundary name in "system", include and extend arrows dashed with arrow "open" and the label "<<include>>" or "<<extend>>". ' +
  'class: every box as kind "class" with its attributes and methods exactly as listed, using the - + # prefixes from the page; inheritance arrow "triangle", composition arrow "diamond", plain association "arrow". ' +
  'Use the labels written on the page, short and complete; never invent elements that are not in the picture; at most 18 nodes. Output JSON only.'
const jsonLoose = t => {
  try {
    const s = String(t || '').replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim()
    const a = s.indexOf('{'), b = s.lastIndexOf('}')
    const o = JSON.parse(a >= 0 && b > a ? s.slice(a, b + 1) : s)
    return o && Array.isArray(o.nodes) && o.nodes.length ? o : null
  } catch { return null }
}
// DeepSeek (through dl.new by default) is the only AI provider in this version. The key lives only in the DEEPSEEK_API_KEY Vercel env var.
const KEY_VAR = 'DEEPSEEK_API_KEY'
const MODEL = () => process.env.DEEPSEEK_MODEL || 'deepseek/deepseek-v4.1-flash-1017' // dl.new's current free DeepSeek model id (api.dl.new/v1/providers)
const BASEURL = () => (process.env.DEEPSEEK_BASE_URL || 'https://api.dl.new/v1').replace(/\/+$/, '') // set https://api.deepseek.com and DEEPSEEK_MODEL=deepseek-flash to switch
async function call(key, model, prompt, image, mime) {
  const r = await fetch(`${BASEURL()}/chat/completions`, {
    method: 'POST', signal: AbortSignal.timeout(TMO), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages: [{ role: 'user', content: image ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${mime};base64,${image}` } }] : prompt }] }),
  })
  const j = await r.json().catch(() => ({}))
  // finish is "length" when the model was cut off before it finished the answer
  return { ok: r.ok, status: r.status, err: j.error?.message, text: j.choices?.[0]?.message?.content || '', finish: j.choices?.[0]?.finish_reason || '' }
}
const p = { call }
// Translation targets. Hindi and Marathi are written in Devanagari script, never in Latin letters.
const TRANSLATE = { hin: 'Hindi', mar: 'Marathi', eng: 'English' }
const translatePrompt = (to, text) => `Translate this text into ${to}. The text comes from handwritten study notes. ` +
  'Reply with the translation only: no explanation, no notes, no markdown, no quotation marks. ' +
  'Keep the line breaks, the bullets and the numbering exactly as they are, and keep lines like "----- Page 2 -----" unchanged. ' +
  'Keep each table row on one line with a TAB between the cells. ' +
  'Do not translate code: lines of code, and things like print(x) or plt.plot(x, y), stay exactly as written. ' +
  'Keep maths and symbols as they are (x², √, π, =, +, numbers). ' +
  'Words that are already in the target language stay as they are. If the whole text is already in the target language, return it unchanged. ' +
  'For Hindi and Marathi write real Devanagari script, never Latin letters (no transliteration). ' +
  `Translate everything else so the notes keep their meaning.\n\nTEXT:\n` + text
async function cleanText(p, key, model, text) {
  const cp = 'You are a careful proofreader for text transcribed from handwriting. Return the SAME text with only these fixes: ' +
    '(1) obvious spelling slips and misread letters; (2) code formatting: remove stray spaces inside code such as "plt. plot (x)" -> "plt.plot(x)", fix spacing around operators and indentation in code lines; ' +
    '(3) remove dollar signs ($...$) wrapped around things that are not math (variable names, code, plain words), keep them for real math. ' +
    'Lines that contain a matrix, an equation or math symbols must be copied EXACTLY, unchanged. Keep the author\'s wording, order, line breaks, bullets and language. Do not add, remove, summarise, explain or translate anything. Example: "$x = [1,2,3]$" becomes "x = [1,2,3]"; "plt.plot $(x, y)$" becomes "plt.plot(x, y)"; "$E=mc^2$" stays as is. Do not use markdown. Output only the corrected text.\n\nTEXT:\n' + text
  const cr = await p.call(key, model, cp, null, null)
  const ct = (cr.ok ? cr.text : '').trim(); const ratio = ct.length / text.length
  if (ct && ratio > 0.7 && ratio < 1.3) return ct
  console.error('Clean-up skipped', cr.status, cr.err, ratio); return null
}
const fail = (res, status, code, error, providerStatus) => res.status(status).json({ error, code, providerStatus })
export default async function handler(req, res) {
  if (req.method === 'GET') { // health check, never returns the key itself
    return res.status(200).json({ ok: !!process.env[KEY_VAR], provider: 'deepseek', baseUrl: BASEURL(), model: MODEL(), keySet: !!process.env[KEY_VAR] })
  }
  if (req.method !== 'POST') return fail(res, 405, 'method', 'POST only')
  const name = 'deepseek'
  const key = process.env[KEY_VAR]
  if (!key) return fail(res, 500, 'no_key', `${KEY_VAR} is not set on the server`)
  const model = MODEL()
  const { image, mime = 'image/jpeg', lang = 'eng', clean = false, cleanOnly = false, diagramOnly = false, translateOnly = false, target = '', rawText = '' } = req.body || {}
  const t0 = Date.now()
  // Error codes and the messages the browser shows. Every request shape below uses this same table.
  const MSG = { busy: 'Rate limit or the weekly dl.new allowance is reached (dl.new resets it Monday 00:00 UTC). Wait and retry', model: 'Model not found for this key (check DEEPSEEK_MODEL and DEEPSEEK_BASE_URL)', billing: 'The dl.new allowance or plan is used up. Wait for the weekly reset or upgrade, then retry', rejected: 'The AI service rejected the key or the request. Check DEEPSEEK_API_KEY, and note that dl.new says its DeepSeek cannot read images', provider: 'AI provider error', timeout: 'The AI took too long to read this page', network: 'Could not reach the AI service (check DEEPSEEK_BASE_URL)', empty: 'The AI returned no text (image unreadable or blocked)', bad_target: 'Unknown translation language (use hin, mar or eng)', long: 'This part of the text was too long for one translation. Translate fewer pages at a time' }
  if (cleanOnly) { // separate short request: proofreads text already read, own time budget
    if (typeof rawText !== 'string' || !rawText.trim() || rawText.length > 30000) return fail(res, 400, 'bad_text', 'Missing or too long text')
    TMO = 25000
    try {
      const ct = await cleanText(p, key, model, rawText.trim())
      return res.status(200).json({ cleaned: ct, provider: name, model })
    } catch (e) { console.error('Clean-up failed', e); return res.status(200).json({ cleaned: null, provider: name, model }) }
  }
  if (translateOnly) { // translate text that was already read: same shape as cleanOnly, its own time budget
    if (typeof rawText !== 'string' || !rawText.trim() || rawText.length > 6000) return fail(res, 400, 'bad_text', 'Missing or too long text')
    if (!TRANSLATE[target]) return fail(res, 400, 'bad_target', MSG.bad_target)
    TMO = 35000
    try {
      const tr = await call(key, model, translatePrompt(TRANSLATE[target], rawText.trim()), null, null)
      if (!tr.ok) { // same code mapping as the reading shapes, so the browser shows the same wording
        console.error('Translate provider error', tr.status, tr.err)
        const code = tr.status === 429 ? 'busy' : tr.status === 404 ? 'model' : tr.status === 402 ? 'billing' : (tr.status === 400 || tr.status === 401 || tr.status === 403) ? 'rejected' : 'provider'
        return fail(res, code === 'busy' ? 429 : 502, code, MSG[code], tr.status)
      }
      if (tr.finish === 'length') return fail(res, 502, 'long', MSG.long) // the answer was cut off: half a translation is worse than an error
      const tt = tr.text.trim()
      if (!tt) return fail(res, 502, 'empty', MSG.empty)
      return res.status(200).json({ text: tt, provider: name, model })
    } catch (e) {
      console.error('Translate call failed', e)
      if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return fail(res, 504, 'timeout', 'The AI took too long to translate this part')
      return fail(res, 502, 'network', MSG.network)
    }
  }
  if (!image || typeof image !== 'string' || image.length > 6_000_000) return fail(res, 400, 'bad_image', 'Missing or too large image')
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return fail(res, 400, 'bad_image', 'Unsupported image type')
  const prompt = `Transcribe all handwritten text in this image exactly as written. Language: ${NAMES[lang] || 'English'}. ` +
    'Keep line breaks, bullet points and numbering. Keep table rows on one line with cells separated by a TAB. ' +
    'Do not add commentary or markdown. If a word is unreadable write [?]. ' +
    'CODE: if the page is program code, keep every line on its own line and keep the indentation exactly, using 4 spaces per level (no tabs), and keep # comments. '+
    'MATH: write each matrix row by row, one line per row, each row inside square brackets with entries separated by single spaces and entries kept in their columns, ' +
    'for example the first row "A = [1 2 3]" and the next rows "    [4 5 6]". Never put a matrix on one line or write it as a sentence. ' +
    'Write math in plain Unicode, not LaTeX and without dollar signs: powers as x² or x^n, subscripts as x₁ or x_i, fractions as a/b or ½, and use √, π, θ, α, β, ∑, ∫, ≤, ≥, ≠, ×, ÷ where written. ' +
    'DIAGRAMS: if the page is mostly a diagram or drawing (flowchart, UML, use case, ER, circuit, chart), do not transcribe its labels as sentences. ' +
    'Output one line: [DIAGRAM] followed by the type and title, then up to 6 short lines listing the main steps or labels, each starting with "- ". ' +
    'Keep every equation in the order and layout written. Output only the transcription.'
  if (diagramOnly) { // the page is a diagram: ask for a JSON description the browser renders as clean SVG
    TMO = 45000
    try {
      const dr = await call(key, model, DIAGRAM_PROMPT, image, mime)
      if (!dr.ok) {
        const code = dr.status === 429 ? 'busy' : dr.status === 404 ? 'model' : dr.status === 402 ? 'billing' : (dr.status === 400 || dr.status === 401 || dr.status === 403) ? 'rejected' : 'provider'
        return fail(res, code === 'busy' ? 429 : 502, code, MSG[code], dr.status)
      }
      const dg = jsonLoose(dr.text)
      if (!dg) return fail(res, 502, 'bad_diagram', 'The AI did not return usable diagram JSON')
      return res.status(200).json({ diagram: dg, provider: name, model })
    } catch (e) {
      const t = e?.name === 'TimeoutError' || e?.name === 'AbortError'
      return fail(res, t ? 504 : 502, t ? 'timeout' : 'network', t ? MSG.timeout : MSG.network)
    }
  }
  TMO = 40000
  try {
    const r = await call(key, model, prompt, image, mime)
    if (!r.ok) {
      console.error('DeepSeek provider error', r.status, r.err)
      const code = r.status === 429 ? 'busy' : r.status === 404 ? 'model' : r.status === 402 ? 'billing' : (r.status === 400 || r.status === 401 || r.status === 403) ? 'rejected' : 'provider'
      const why = (code === 'rejected' || code === 'provider') && r.err ? `: "${String(r.err).replace(/\s+/g, ' ').slice(0, 160)}"` : ''
      return fail(res, code === 'busy' ? 429 : 502, code, MSG[code] + why, r.status)
    }
    const text = r.text.trim()
    if (!text) return fail(res, 502, 'empty', MSG.empty)
    return res.status(200).json({ text, cleaned: null, provider: name, model, backup: false })
  } catch (e) {
    console.error('DeepSeek call failed', e)
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return fail(res, 504, 'timeout', MSG.timeout)
    return fail(res, 502, 'network', MSG.network)
  }
}
