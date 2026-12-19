import { useState, useRef, useMemo, useEffect } from 'react'
import Lightbox from '../components/Lightbox.jsx'
import CameraCapture from '../components/CameraCapture.jsx'
import { tidy } from '../lib/tidy.js'
import { hasMath, diagramKind } from '../lib/grid.js'
import { renderSVG, parseSpec } from '../lib/diagram.js'
import { readWithAI, cleanWithAI, readWithTesseract, readDiagramWithAI, translateWithAI } from '../lib/ocr.js'
import { config } from '../config.js'
import { exportDocx, exportXlsx, exportPdf, exportTxt } from '../lib/export.js'
import { getHistory, addHistory, clearHistory } from '../lib/history.js'
export default function Convert() {
  const [files, setFiles] = useState([]); const [lang, setLang] = useState('eng')
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(''); const [pct, setPct] = useState(0)
  const [hist, setHist] = useState([]); const [name, setName] = useState('notes')
  const inp = useRef(); const pgRef = useRef(null) // snapshot of {text, pages:[{file}]} from the last conversion, so Word/PDF can embed photos in page order
  useEffect(() => { setHist(getHistory()) }, [])
  const urls = useMemo(() => files.map(f => URL.createObjectURL(f)), [files])
  const [view_i, setViewI] = useState(-1), [cam, setCam] = useState(false), camInp = useRef()
  const addFiles = fl => { const a = [...fl].filter(x => x.type.startsWith('image/')); if (a.length) { setFail(null); setFiles(f => [...f, ...a]) } }
  const touch = () => window.matchMedia?.('(pointer: coarse)').matches
  const takePhoto = () => touch() ? camInp.current.click() : setCam(true) // phones open the camera app, computers open a live preview
  useEffect(() => { if (view_i >= files.length) setViewI(files.length ? files.length - 1 : -1) }, [files.length, view_i])
  const move = (i, d) => { setFail(null); setFiles(f => { const a = [...f]; [a[i], a[i + d]] = [a[i + d], a[i]]; return a }) }
  const dropFile = i => { setFail(null); setFiles(f => f.filter((_, n) => n !== i)) }
  // Gallery multi-select can hand files back in any order. Sort a fresh batch by capture time, then name (IMG_2 before IMG_10), so badges start in shooting order. The arrows still fix anything.
  const sortBatch = a => a.length < 2 ? a : [...a].sort((x, y) => (x.lastModified - y.lastModified) || String(x.name).localeCompare(String(y.name), undefined, { numeric: true }))
  const pick = fl => setFiles(sortBatch([...fl].filter(f => f.type.startsWith('image/'))))
  const [fail, setFail] = useState(null) // { reason, index } when the AI failed
  const [source, setSource] = useState('') // which reader produced the current text
  const [autoClean, setAutoClean] = useState(() => localStorage.getItem('inkdigi-clean') !== '0')
  const [raw, setRaw] = useState(''); const [cleaned, setCleaned] = useState(''); const [view, setView] = useState('clean')
  // Diagram pages: the AI's JSON description, kept per file (not per index) so the arrows can reorder
  // pages freely. diagRef mirrors the state so the export handler always reads the newest version.
  const [diags, setDiags] = useState([]); const diagRef = useRef([])
  const setDiagList = list => { diagRef.current = list; setDiags(list) }
  // Handwritten photos stay out of the Word/PDF files unless the user ticks this box.
  const [embedPhoto, setEmbedPhoto] = useState(() => localStorage.getItem('inkdigi-embed-photo') === '1')
  const toggleEmbedPhoto = v => { setEmbedPhoto(v); localStorage.setItem('inkdigi-embed-photo', v ? '1' : '0') }
  const retryDiag = async k => { // ask the AI once more for this one page
    const d = diagRef.current[k]; if (!d || d.retrying) return
    setDiagList(diagRef.current.map((x, n) => (n === k ? { ...x, retrying: true, error: '' } : x)))
    let spec = null
    try { spec = await readDiagramWithAI(d.file) } catch { spec = null }
    let good = null
    try { good = spec ? parseSpec(spec) : null } catch { good = null }
    setDiagList(diagRef.current.map((x, n) => (n === k ? { ...x, retrying: false, spec: good, code: good ? JSON.stringify(good, null, 1) : x.code,
      error: good ? '' : 'The AI still could not describe this diagram. Edit the code below, or tick the photo box above to keep the photo in the file.' } : x)))
  }
  const svgOf = spec => { try { return spec ? renderSVG(spec) : '' } catch { return '' } }
  const editDiag = (k, code) => {
    let spec = null, error = ''
    try { spec = parseSpec(code) } catch (e) { error = 'This diagram code is not valid JSON yet: ' + e.message }
    setDiagList(diagRef.current.map((d, n) => (n === k ? { ...d, code, spec, error } : d)))
  }
  const toggleClean = v => { setAutoClean(v); localStorage.setItem('inkdigi-clean', v ? '1' : '0') }
  // Translation of the text in the editor. trans keeps the text the translation was made from, so "Original
  // text" brings it back without reading the photos again. trNote shows which part is being translated.
  const [trans, setTrans] = useState(null) // { target, base, text } or null
  const [translating, setTranslating] = useState(false)
  const [trNote, setTrNote] = useState(''), [trErr, setTrErr] = useState('')
  const labelOf = code => (config.translateTo.find(l => l.code === code) || {}).label || code
  async function translateTo(code) {
    setTrErr('')
    if (!code) { if (trans) { setText(trans.base); setTrans(null) } return } // back to the original text
    if (translating) return
    if (!text.trim()) return alert('Convert or type some text first.')
    if (trans && trans.target === code) return
    // Switching language translates the original text again, not the translation. If the translated text was
    // edited by hand, those edits are what gets translated.
    const base = trans ? (text === trans.text ? trans.base : text) : text
    setTranslating(true); setTrNote('')
    try {
      const out = await translateWithAI(base, code, (i, n) => setTrNote(n > 1 ? `part ${i} of ${n}` : ''))
      setText(out); setTrans({ target: code, base, text: out })
    } catch (e) { setTrErr(e.message) }
    setTranslating(false); setTrNote('')
  }
  const showView = v => { // keep edits to the version being left
    if (view === 'clean') setCleaned(text); else setRaw(text)
    setView(v); setText(v === 'clean' ? cleaned : raw)
  }
  async function run(from = 0, mode = 'ai', prev = []) {
    // a new conversion replaces the text, so any translation goes with it
    setBusy(true); setPct(0); setFail(null); setTrans(null); setTrErr('')
    const out = [...prev]; const outClean = [...(prev._c || [])]; let src = ''; let anyClean = false
    let localDiags = [...diagRef.current.filter(d => files.includes(d.file))] // drop diagrams of removed pages
    try {
      for (let i = from; i < files.length; i++) {
        if (mode === 'ai') {
          setMsg(`Image ${i + 1}/${files.length}: AI is reading your handwriting...`)
          try { const r = await readWithAI(files[i], lang)
            if (diagramKind(r.text)) { // a drawing: ask for a JSON description so the export can redraw it
              setMsg(`Image ${i + 1}/${files.length}: reading the diagram...`)
              let spec = null
              try { spec = await readDiagramWithAI(files[i]) } catch { spec = null }
              let good = null
              try { good = spec ? parseSpec(spec) : null } catch { good = null }
              const entry = { file: files[i], spec: good, code: good ? JSON.stringify(good, null, 1) : '',
                error: good ? '' : 'This page looks like a diagram but the AI could not describe it. Retry below, or fix the code yourself. Until then the export shows a plain [Diagram not redrawn] marker.' }
              localDiags = [...localDiags.filter(d => d.file !== files[i]), entry]
              setDiagList(localDiags)
            }
            if (autoClean && !hasMath(r.text)) { setMsg(`Image ${i + 1}/${files.length}: tidying spelling and code...`); r.cleaned = await cleanWithAI(r.text) } // pages with matrices or math skip the AI proofreader; only the safe local tidy runs
            if (autoClean) { const base = r.cleaned || r.text; const t2 = tidy(base); r.cleaned = t2 !== r.text ? t2 : null } out.push(r.text); outClean.push(r.cleaned || r.text); if (r.cleaned) anyClean = true; src = `AI (${r.provider}, ${r.model})${r.backup ? ' backup, Gemini failed' : ''}` }
          catch (e) { out._c = outClean; setFail({ reason: e.message, code: e.code, index: i, out }); setMsg(''); setBusy(false); return }
        } else {
          setMsg(`Image ${i + 1}/${files.length}: basic offline reader...`)
          { const t = await readWithTesseract(files[i], lang, p => setPct(p)); out.push(t); const tc = autoClean ? tidy(t) : t; outClean.push(tc); if (tc !== t) anyClean = true } src = 'Basic offline reader (low accuracy on handwriting)'
        }
      }
      const joinPages = a => a.map((t, i) => (i && a.length > 1 ? `----- Page ${i + 1} -----\n` : '') + t).join('\n\n') // marker lines become page breaks in Word and PDF
      const rawT = joinPages(out), cleanT = joinPages(outClean)
      setRaw(rawT); setCleaned(cleanT)
      const useClean = autoClean && anyClean
      const finalT = useClean ? cleanT : rawT
      const specOf = f => (localDiags.find(d => d.file === f) || {}).spec || null
      pgRef.current = { text: finalT, pages: files.map(f => ({ file: f, diagram: specOf(f) })) }
      setView(useClean ? 'clean' : 'raw'); setText(finalT); setHist(addHistory(finalT)); setSource(src + (useClean ? ' + auto-clean' : ''))
      setMsg(mode === 'ai' ? 'Done. Review the text, then download.' : 'Done with the basic reader. Expect many mistakes on handwriting.')
    } catch (e) { setMsg('Error: ' + e.message) }
    setBusy(false)
  }
  // Photos are embedded only while the text still has the page layout from the conversion they came from.
  const need = fn => () => {
    if (!text.trim()) return alert('Convert or type some text first.')
    const snap = pgRef.current, markers = t => (t.match(/^\s*-{3,}\s*Page \d+\s*-{3,}\s*$/gm) || []).length
    const specOf = f => (diagRef.current.find(d => d.file === f) || {}).spec || null
    const withSpecs = snap ? snap.pages.map(pg => ({ ...pg, diagram: specOf(pg.file), embedPhoto })) : undefined
    const pages = snap && snap.text !== text && markers(snap.text) === markers(text) ? withSpecs : snap && snap.text === text ? withSpecs : undefined
    fn(text, name || 'notes', pages)
  }
  return (<section className="wrap page"><h1>Convert your notes</h1>
    <div className="card">
      <div className="drop" onClick={() => inp.current.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files) }}>
        Click or drop photos here (JPG, PNG)
        <input ref={inp} type="file" accept="image/*" multiple hidden onChange={e => pick(e.target.files)} /></div>
      <div className="bar"><button type="button" className="btn ghost" disabled={busy} onClick={takePhoto}>&#128247; Take photo</button><span className="hint">Opens your camera. Each photo is added as the next page.</span>
        <input ref={camInp} type="file" accept="image/*" capture="environment" hidden onChange={e => { addFiles(e.target.files); e.target.value = '' }} /></div>
      <div className="thumbs">{urls.map((u, i) => <figure key={u}><span className="pnum" aria-label={"page number " + (i + 1)}>{i + 1}</span><img src={u} alt={'page ' + (i + 1)} title="Click to view large" tabIndex={0} role="button" onClick={() => setViewI(i)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setViewI(i)} /><figcaption>Page {i + 1}
        <span className="mv"><button type="button" disabled={i === 0 || busy} onClick={() => move(i, -1)} aria-label="Move earlier">&larr;</button><button type="button" disabled={i === files.length - 1 || busy} onClick={() => move(i, 1)} aria-label="Move later">&rarr;</button><button type="button" disabled={busy} onClick={() => dropFile(i)} aria-label="Remove page">&times;</button></span></figcaption></figure>)}</div>
      {files.length > 1 && <p className="hint">Pages are read and joined in this order. Word and PDF start each page on a new sheet.</p>}
      <div className="bar"><label>Language <select value={lang} onChange={e => setLang(e.target.value)}>{config.languages.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}</select></label>
        <label className="tog"><input type="checkbox" checked={autoClean} onChange={e => toggleClean(e.target.checked)} /> Auto-clean (spelling and code formatting)</label>
        <button className="btn" disabled={!files.length || busy} onClick={() => run(0, 'ai')}>{busy ? 'Reading...' : 'Convert to text'}</button></div>
      {busy && <progress value={pct} max="1" />}
      {fail && <div className="warn"><b>AI reader failed:</b> {fail.reason}<div className="bar"><button className="btn" onClick={() => run(fail.index, 'ai', fail.out)}>Retry AI</button><button className="btn ghost" onClick={() => run(fail.index, 'basic', fail.out)}>Use basic reader anyway</button></div><small>The basic reader is not made for handwriting and is usually wrong.</small></div>}<p className="muted">{msg || (files.length ? files.length + ' image(s) ready' : 'No images yet')}</p>
    </div>
    <div className="card"><h3>Result {source && <span className={'badge ' + (source.startsWith('AI') ? 'ok' : 'low')}>Read by: {source}</span>}</h3>
      {raw && raw !== cleaned && !trans && <div className="tabs"><button className={view === 'clean' ? 'on' : ''} onClick={() => showView('clean')}>Cleaned</button><button className={view === 'raw' ? 'on' : ''} onClick={() => showView('raw')}>Raw (as read)</button></div>}
      <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Recognised text appears here. You can edit it." />
      <div className="bar"><label>Translate <select value={trans ? trans.target : ''} disabled={translating || !text.trim()} onChange={e => translateTo(e.target.value)}>
        <option value="">Original text</option>{config.translateTo.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}</select></label>
        {translating && <span className="hint">Translating{trNote ? ' ' + trNote : ''}... this takes a few seconds.</span>}
        {trans && !translating && <button type="button" className="btn ghost small" onClick={() => translateTo('')}>Back to original</button>}</div>
      {trans && !translating && <p className="hint">This is the {labelOf(trans.target)} text. Edit it freely: Word, Excel, PDF and TXT all save what you see here. Back to original restores your text without reading the photos again.</p>}
      {trErr && <div className="warn"><b>Translation failed:</b> {trErr}<br /><small>Pick the language again from the list to retry.</small></div>}
      <div className="bar"><label>File name <input value={name} onChange={e => setName(e.target.value)} /></label></div>
      {diags.length > 0 && <div className="diags"><h4>Diagrams redrawn from your photos</h4>
        <label className="tog dg-opt"><input type="checkbox" checked={embedPhoto} onChange={e => toggleEmbedPhoto(e.target.checked)} /> If a diagram cannot be redrawn, put the original photo in the Word and PDF file</label>
        {diags.map((d, k) => { const i = files.indexOf(d.file); return <div className="dg" key={k}>
          <div className="dg-prev">{d.spec ? <div dangerouslySetInnerHTML={{ __html: svgOf(d.spec) }} /> : (i >= 0 && <img src={urls[i]} alt={'page ' + (i + 1)} />)}</div>
          <div className="dg-side"><b>{i >= 0 ? 'Page ' + (i + 1) : 'Removed page'}{d.spec && d.spec.title ? ' - ' + d.spec.title : ''}</b>
            {d.error && <p className="dg-err">{d.error}</p>}
            {!d.spec && <button type="button" className="btn ghost dg-retry" disabled={d.retrying} onClick={() => retryDiag(k)}>{d.retrying ? 'Reading it again...' : 'Retry the AI'}</button>}
            <details><summary>Edit the diagram code</summary>
              <textarea value={d.code} onChange={e => editDiag(k, e.target.value)} spellCheck={false} />
              <p className="hint">Plain JSON. Change a label, add or remove a box or an arrow: the picture above and the Word and PDF files update.</p>
            </details></div></div> })}
      </div>}
      <div className="bar"><button className="btn" onClick={need(exportDocx)}>Word</button><button className="btn" onClick={need(exportXlsx)}>Excel</button>
        <button className="btn" onClick={need(exportPdf)}>PDF</button><button className="btn ghost" onClick={need(exportTxt)}>TXT</button></div></div>
    {hist.length > 0 && <div className="card"><h3>Recent <button className="link" onClick={() => { clearHistory(); setHist([]) }}>clear</button></h3>
      {hist.map(h => <div key={h.id} className="hist" onClick={() => { setText(h.text); setTrans(null); setTrErr('') }}><b>{h.date}</b> {h.text.slice(0, 80)}...</div>)}</div>}
  {view_i >= 0 && <Lightbox urls={urls} index={view_i} onClose={() => setViewI(-1)} onIndex={setViewI} />}
    {cam && <CameraCapture onShot={f => addFiles([f])} onClose={() => setCam(false)} onUseFile={() => inp.current.click()} />}
  </section>)
}
