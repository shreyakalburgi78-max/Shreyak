import { Link } from 'react-router-dom'
import { config } from '../config.js'
export default function Footer() {
  return (<footer><div className="foot">
    <div><b>{config.appName}</b><p>{config.tagline}</p></div>
    <div><Link to="/convert">Convert</Link> <Link to="/how-it-works">How it works</Link> <Link to="/faq">FAQ</Link> <Link to="/about">About</Link></div>
    <small>{config.course}{config.college ? ' - ' + config.college : ''} · Built by {config.student}{config.contactEmail ? ' · ' + config.contactEmail : ''}</small>
  </div></footer>)
}
