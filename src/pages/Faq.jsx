import { useState } from 'react'
const q = [
  ['Is it free?', 'There is no sign-up. The AI reading uses a DeepSeek model through the site owner\'s dl.new free plan, which has a weekly limit, and there is a built-in offline reader as backup.'],
  ['Are my notes uploaded anywhere?', 'We do not store them. The photo is sent through our server to the AI provider (DeepSeek through dl.new) to be read, so do not upload private or sensitive pages. If the AI is unavailable, the offline reader runs on your device instead.'],
  ['Why are some words wrong?', 'Very messy handwriting can still be misread. Always check the text in the editor before downloading.'],
  ['Which formats can I download?', 'Word (.docx), Excel (.xlsx), PDF and plain text.'],
  ['Does it work on a phone?', 'Yes. You can take the photo directly from the upload button.'],
  ['Can it read Hindi or Marathi?', 'It can try, but accuracy on handwriting is lower than English.'],
]
export default function Faq() {
  const [o, setO] = useState(0)
  return (<section className="wrap page"><h1>FAQ</h1>
    {q.map(([a, b], i) => <div className="card faq" key={a} onClick={() => setO(o === i ? -1 : i)}><h3>{a} <span>{o === i ? '\u2212' : '+'}</span></h3>{o === i && <p>{b}</p>}</div>)}</section>)
}
