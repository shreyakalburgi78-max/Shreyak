export default function HowItWorks() {
  const s = [
    ['1. Capture', 'Photograph the page in good light, from straight above, with dark ink on plain paper.'],
    ['2. Recognise (AI)', 'The photo is shrunk in your browser, sent to a small serverless function that asks an AI model (DeepSeek through dl.new) to transcribe it. If that is unavailable, Tesseract OCR runs in your browser instead.'],
    ['3. Review', 'Fix mistakes in the editor. Handwriting is harder than print, so a quick check is normal.'],
    ['4. Export', 'Word uses the docx library, Excel uses SheetJS (rows from lines, columns split on tabs, commas or wide gaps), PDF uses jsPDF.'],
  ]
  return (<section className="wrap page"><h1>How it works</h1>
    {s.map(([t, d]) => <div className="card row" key={t}><h3>{t}</h3><p>{d}</p></div>)}
    <h2>Tech stack</h2><p>React, Vite, React Router, a Vercel serverless function (api/ocr.js) calling DeepSeek through dl.new, Tesseract.js fallback, docx, SheetJS, jsPDF.</p>
    <h2>Tips for better accuracy</h2><ul><li>Use a scanner app or flat, well-lit photos</li><li>Dark pen, lined or plain paper</li><li>Choose the right language</li><li>Neat, separated letters read best</li></ul></section>)
}
