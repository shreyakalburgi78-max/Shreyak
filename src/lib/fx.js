// Small, dependency-free effects: scroll reveal, button glow, hero parallax.
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
export function setupReveal() {
  const els = [...document.querySelectorAll('.reveal')]
  if (reduce() || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return () => {} }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: 0.12 })
  els.forEach(e => io.observe(e)); return () => io.disconnect()
}
export function setupGlow() {
  const h = e => { const b = e.target.closest?.('.btn'); if (!b) return; const r = b.getBoundingClientRect(); b.style.setProperty('--x', e.clientX - r.left + 'px'); b.style.setProperty('--y', e.clientY - r.top + 'px') }
  document.addEventListener('pointerdown', h); document.addEventListener('pointermove', h)
  return () => { document.removeEventListener('pointerdown', h); document.removeEventListener('pointermove', h) }
}
export function setupParallax(el) {
  if (!el || reduce() || !window.matchMedia('(hover: hover)').matches) return () => {}
  let raf = 0
  const m = e => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    el.style.setProperty('--mx', ((e.clientX / innerWidth) - 0.5).toFixed(3)); el.style.setProperty('--my', ((e.clientY / innerHeight) - 0.5).toFixed(3)) }) }
  window.addEventListener('mousemove', m, { passive: true }); return () => { window.removeEventListener('mousemove', m); cancelAnimationFrame(raf) }
}
