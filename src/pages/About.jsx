import { config } from '../config.js'
export default function About() {
  return (<section className="wrap page"><h1>About</h1>
    <p>{config.appName} is a {config.course.toLowerCase()} {config.college ? <>at <b>{config.college}</b> </> : ''}by <b>{config.student}</b>. The goal: make handwritten notes searchable, editable and shareable.</p>
    <h2>Scope</h2><ul><li>Image to text with DeepSeek AI via dl.new (Tesseract fallback)</li><li>Export to Word, Excel, PDF, TXT</li><li>Local history, no accounts</li></ul>
    <h2>Limits</h2><ul><li>Handwriting accuracy depends on neatness and photo quality</li><li>Tables are guessed from spacing, not detected visually</li></ul>
    <h2>Future work</h2><ul><li>Cloud handwriting OCR for higher accuracy</li><li>Real table detection</li><li>User accounts and cloud storage</li></ul></section>)
}
