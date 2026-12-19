import { Link } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { config } from '../config.js'
import { setupParallax } from '../lib/fx.js'
const I = (d) => <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
const feats = [
  [I(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>), 'Photo in, text out', 'Upload one or many photos or scans of handwritten pages.'],
  [I(<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>), 'Word, Excel, PDF, TXT', 'Download in the format you need, after fixing any mistakes.'],
  [I(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></>), 'No account, no storage', 'Nothing is stored on our side. Pages are sent to the AI reader only to be read, and history stays in your browser.'],
  [I(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>), 'English, Hindi, Marathi', 'Pick the language of your handwriting for better results.'],
  [I(<><path d="M4 20l4-1 11-11-3-3L5 16z" /><path d="M14 6l3 3" /></>), 'Edit before saving', 'Correct the recognised text in a simple editor first.'],
  [I(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>), 'History', 'Recent conversions are kept on your device so you can reopen them.'],
]
const Cam = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
const Play = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M10 8.5l5 3.5-5 3.5z" fill="currentColor" /></svg>
const Wave = ({ c }) => <svg className="wv" viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true"><path d="M0 50 C60 20 110 70 170 42 S270 20 300 34 V70 H0z" fill={c} opacity=".28" /><path d="M0 58 C70 36 120 74 190 52 S265 40 300 48" fill="none" stroke={c} strokeWidth="1.6" opacity=".7" /></svg>
const tone = [['#38BDF8', 'a'], ['#6366F1', 'b'], ['#A78BFA', 'c']]
export default function Home() {
  const hero = useRef()
  useEffect(() => { const c = setupParallax(hero.current); return () => { if (typeof c === "function") c() } }, [])
  return (<>
    <div className="bgwaves" aria-hidden="true">
      <svg className="w1" viewBox="0 0 400 400"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" stopOpacity=".8" /><stop offset="1" stopColor="#3B82F6" stopOpacity="0" /></linearGradient></defs><path d="M0 0 H300 C260 90 200 120 140 200 C90 270 40 290 0 300z" fill="url(#g1)" /><path d="M0 170 C80 150 150 90 230 0" fill="none" stroke="#38BDF8" strokeOpacity=".5" strokeWidth="1.5" /></svg>
      <svg className="w2" viewBox="0 0 500 400"><defs><linearGradient id="g2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#6366F1" stopOpacity="0" /><stop offset="1" stopColor="#6366F1" stopOpacity=".8" /></linearGradient></defs><path d="M500 60 C420 90 330 170 270 270 C240 320 160 380 100 400 H500z" fill="url(#g2)" /><path d="M120 400 C260 360 360 220 500 120" fill="none" stroke="#818CF8" strokeOpacity=".5" strokeWidth="1.5" /></svg>
    </div>
    <section className="hero" ref={hero}><div className="wrap herowrap">
      <h1 className="rise" style={{ '--d': '0ms' }}>Handwritten notes, <span className="grad uline">made digital.<svg viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 9 C60 3 150 2 297 8" fill="none" stroke="#60A5FA" strokeWidth="2.6" strokeLinecap="round" /></svg></span></h1>
      <p className="rise" style={{ '--d': '120ms' }}>Snap a photo of your handwritten notes and get an editable Word, Excel or PDF file in seconds. Free, no sign-up.</p>
      <div className="herobtns rise" style={{ '--d': '220ms' }}>
        <Link to="/convert" className="btn">{Cam} Convert my notes</Link>
        <Link to="/how-it-works" className="btn ghost">{Play} How it works</Link></div>
      <div className="stage" aria-hidden="true">
        <div className="fl sc"><div className="scan"><div className="scan2" /><div className="scan1"><svg viewBox="0 0 120 120" width="100%" height="100%"><g fill="none" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round"><path d="M22 40V24a2 2 0 012-2h16M80 22h16a2 2 0 012 2v16M98 80v16a2 2 0 01-2 2H80M40 98H24a2 2 0 01-2-2V80" /></g><path d="M34 74 C40 50 46 48 48 62 C50 74 54 52 62 52 C68 52 62 74 72 66 C78 60 80 56 86 50" fill="none" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg></div></div></div>
        <svg className="curve" viewBox="0 0 600 120" preserveAspectRatio="none"><defs><linearGradient id="gc" x1="0" x2="1"><stop offset="0" stopColor="#3B82F6" stopOpacity="0" /><stop offset=".5" stopColor="#38BDF8" /><stop offset="1" stopColor="#60A5FA" /></linearGradient></defs><path d="M2 30 C150 110 400 120 580 30" fill="none" stroke="url(#gc)" strokeWidth="2.4" strokeLinecap="round" /><path d="M566 22 L582 29 L570 42" fill="none" stroke="#60A5FA" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <div className="apps">
          <div className="fl ap1"><div className="app word"><b>W</b></div></div>
          <div className="fl ap2"><div className="app pdf"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"><path d="M12 4c1 4-1 8-6 11 4 0 8-1 12-1-3-3-5-6-6-10z" /></svg><small>PDF</small></div></div>
          <div className="fl ap3"><div className="app xls"><b>X</b></div></div>
        </div>
      </div>
    </div></section>
    <section className="wrap"><h2 className="reveal sect"><i />Why {config.appName}</h2>
      <div className="grid">{feats.map(([i, t, d], n) => { const [c, k] = tone[n % 3]; return <div className={'card reveal t-' + k} style={{ '--d': n * 80 + 'ms' }} key={t}><div className="ico">{i}</div><h3>{t}</h3><p>{d}</p><Wave c={c} /></div> })}</div></section>
    <section className="wrap steps"><h2 className="reveal sect"><i />Three steps</h2>
      <ol className="reveal"><li><b>Upload</b> your photos</li><li><b>Review</b> the recognised text</li><li><b>Download</b> Word, Excel or PDF</li></ol>
      <Link to="/convert" className="btn reveal">{Cam} Start now</Link></section>
  </>)
}
