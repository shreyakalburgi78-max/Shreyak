import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
// Full-size page viewer. Close with X, Esc or a click on the dark backdrop. Left/right arrows (or swipe) change page.
// Zoom with + / - buttons, the mouse wheel, double tap/click, or a two-finger pinch. Drag to move when zoomed.
export default function Lightbox({ urls, index, onClose, onIndex }) {
  const [z, setZ] = useState(1), [pos, setPos] = useState({ x: 0, y: 0 })
  const stage = useRef(), closeBtn = useRef(), ptrs = useRef(new Map()), last = useRef({}), st = useRef({ z: 1, x: 0, y: 0 })
  const apply = (nz, np) => { nz = Math.min(6, Math.max(1, nz)); const p = nz === 1 ? { x: 0, y: 0 } : np; st.current = { z: nz, ...p }; setZ(nz); setPos(p) }
  const go = d => { const n = index + d; if (n >= 0 && n < urls.length) onIndex(n) }
  useEffect(() => { apply(1, { x: 0, y: 0 }) }, [index]) // eslint-disable-line
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; closeBtn.current?.focus()
    const key = e => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); else if (e.key === '+' || e.key === '=') apply(st.current.z + 0.5, st.current); else if (e.key === '-') apply(st.current.z - 0.5, st.current) }
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', key) }
  }) // eslint-disable-line
  useEffect(() => { // wheel needs a non-passive listener so the page behind does not scroll
    const el = stage.current; if (!el) return
    const w = e => { e.preventDefault(); apply(st.current.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), st.current) }
    el.addEventListener('wheel', w, { passive: false }); return () => el.removeEventListener('wheel', w)
  }, [])
  const down = e => { e.currentTarget.setPointerCapture?.(e.pointerId); ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); last.current = { x: e.clientX, y: e.clientY, t: Date.now(), moved: 0, d: 0 } }
  const move = e => {
    const m = ptrs.current; if (!m.has(e.pointerId)) return
    const prevPt = m.get(e.pointerId); m.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (m.size === 2) {
      const [a, b] = [...m.values()], d = Math.hypot(a.x - b.x, a.y - b.y)
      if (last.current.d) apply(st.current.z * d / last.current.d, st.current); last.current.d = d; last.current.moved = 99
    } else if (m.size === 1) {
      const dx = e.clientX - prevPt.x, dy = e.clientY - prevPt.y; last.current.moved += Math.abs(dx) + Math.abs(dy)
      if (st.current.z > 1) apply(st.current.z, { x: st.current.x + dx, y: st.current.y + dy })
    }
  }
  const up = e => {
    const m = ptrs.current; m.delete(e.pointerId); last.current.d = 0
    if (m.size) return
    const dx = e.clientX - (last.current.x ?? e.clientX), quick = Date.now() - (last.current.t || 0) < 600
    if (st.current.z === 1 && quick && Math.abs(dx) > 60 && last.current.moved > 60) go(dx < 0 ? 1 : -1) // swipe
    else if (last.current.moved < 8 && e.target.tagName === 'IMG') { // tap: double tap zooms
      const now = Date.now(); if (now - (last.current.tap || 0) < 350) apply(st.current.z > 1 ? 1 : 2.5, { x: 0, y: 0 }); last.current.tap = now
    }
  }
  if (!urls[index]) return null
  const stop = e => e.stopPropagation()
  return createPortal(<div className="lb" role="dialog" aria-modal="true" aria-label={`Page ${index + 1} of ${urls.length}`} onClick={onClose}>
    <div className="lb-top" onClick={stop}><span>Page {index + 1} of {urls.length}</span>
      <span className="lb-tools"><button type="button" onClick={() => apply(z - 0.5, st.current)} aria-label="Zoom out">−</button><button type="button" onClick={() => apply(1, { x: 0, y: 0 })} aria-label="Reset zoom">{Math.round(z * 100)}%</button><button type="button" onClick={() => apply(z + 0.5, st.current)} aria-label="Zoom in">+</button>
      <button type="button" ref={closeBtn} className="lb-x" onClick={onClose} aria-label="Close">×</button></span></div>
    {index > 0 && <button type="button" className="lb-nav l" onClick={e => { stop(e); go(-1) }} aria-label="Previous page">‹</button>}
    {index < urls.length - 1 && <button type="button" className="lb-nav r" onClick={e => { stop(e); go(1) }} aria-label="Next page">›</button>}
    <div className="lb-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <img src={urls[index]} alt={`Page ${index + 1}`} draggable="false" onClick={stop} style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${z})`, cursor: z > 1 ? 'grab' : 'zoom-in' }} />
    </div></div>, document.body)
}
