import { Component } from 'react'
export default class ErrorBoundary extends Component {
  state = { err: null }
  static getDerivedStateFromError(err) { return { err } }
  componentDidCatch(err) { console.error('InkDigi crashed:', err) }
  render() {
    if (!this.state.err) return this.props.children
    return (<div style={{ maxWidth: 520, margin: '18vh auto', padding: 24, textAlign: 'center', color: '#E2E8F0', fontFamily: 'system-ui,sans-serif' }}>
      <h2 style={{ margin: '0 0 10px' }}>Something went wrong</h2>
      <p style={{ color: '#94A3B8' }}>The page hit an error. Your photos are not lost on the server, nothing is stored there. Reload to continue.</p>
      <button onClick={() => { location.hash = '#/'; location.reload() }} style={{ marginTop: 14, padding: '12px 26px', borderRadius: 999, border: 0, background: '#38BDF8', color: '#06121F', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>Reload InkDigi</button>
    </div>)
  }
}
