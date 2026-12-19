import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
// Live camera for computers (phones use the camera file input instead). Falls back with a message if the camera is blocked or missing.
export default function CameraCapture({ onShot, onClose, onUseFile }) {
  const video = useRef(), stream = useRef(), [err, setErr] = useState(''), [ready, setReady] = useState(false), [facing, setFacing] = useState('environment'), [snap, setSnap] = useState(null)
  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null }
  useEffect(() => {
    let dead = false
    if (!navigator.mediaDevices?.getUserMedia) { setErr('This browser or connection does not allow the camera here. Use "Choose photos" instead.'); return }
    setReady(false); stop()
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 } }, audio: false })
      .then(s => { if (dead) { s.getTracks().forEach(t => t.stop()); return } stream.current = s; if (video.current) { video.current.srcObject = s; video.current.play?.().catch(() => {}) } setReady(true) })
      .catch(e => setErr(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'Camera permission was blocked. Allow the camera in the browser address bar, or use "Choose photos" instead.' : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'No camera was found on this device. Use "Choose photos" instead.' : 'The camera could not start. Use "Choose photos" instead.'))
    return () => { dead = true; stop() }
  }, [facing])
  useEffect(() => { const k = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const shoot = () => {
    const v = video.current; if (!v || !v.videoWidth) return
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0)
    c.toBlob(b => { if (b) setSnap({ blob: b, url: URL.createObjectURL(b) }) }, 'image/jpeg', 0.92)
  }
  const keep = () => { onShot(new File([snap.blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' })); URL.revokeObjectURL(snap.url); setSnap(null) }
  const retake = () => { URL.revokeObjectURL(snap.url); setSnap(null) }
  return createPortal(<div className="lb" role="dialog" aria-modal="true" aria-label="Take photo" onClick={onClose}>
    <div className="cam" onClick={e => e.stopPropagation()}>
      <div className="lb-top"><span>Take photo</span><span className="lb-tools"><button type="button" className="lb-x" onClick={onClose} aria-label="Close camera">×</button></span></div>
      {err ? <div className="cam-err"><p>{err}</p><button type="button" className="btn" onClick={() => { onClose(); onUseFile() }}>Choose photos</button></div>
        : <><div className="cam-view">{snap ? <img src={snap.url} alt="Captured page" /> : <video ref={video} playsInline muted />}{!ready && !snap && <p className="cam-wait">Starting camera...</p>}</div>
          <div className="cam-bar">{snap ? <><button type="button" className="btn ghost" onClick={retake}>Retake</button><button type="button" className="btn" onClick={keep}>Use this photo</button></>
            : <><button type="button" className="btn ghost" onClick={() => setFacing(f => f === 'environment' ? 'user' : 'environment')}>Switch camera</button><button type="button" className="btn" disabled={!ready} onClick={shoot}>Capture</button></>}</div>
          <p className="hint">Hold the page flat and fill the frame. Each photo you keep is added as the next page.</p></>}
    </div></div>, document.body)
}
