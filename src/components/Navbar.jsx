import { NavLink, Link } from 'react-router-dom'
import { useState } from 'react'
import { config } from '../config.js'
export default function Navbar() {
  const [open, setOpen] = useState(false)
  const L = ({ to, children }) => <NavLink to={to} onClick={() => setOpen(false)}>{children}</NavLink>
  return (<header className="nav"><div className="navin">
    <Link to="/" className="logo"><span className="logomark"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20l1-4L16.5 4.5a2 2 0 013 3L8 19z" /><path d="M14.5 6.5l3 3" /></svg></span>{config.appName}</Link>
    <button className="burger" onClick={() => setOpen(!open)} aria-label="Menu">&#9776;</button>
    <nav className={open ? 'open' : ''}>
      <L to="/">Home</L><L to="/how-it-works">How it works</L><L to="/faq">FAQ</L><L to="/about">About</L>
      <Link to="/convert" className="btn small" onClick={() => setOpen(false)}>Try it <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M8 7h9v9" /></svg></Link>
    </nav></div></header>)
}
