import { Routes, Route, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import Navbar from './components/Navbar.jsx'
import Footer from './components/Footer.jsx'
import Home from './pages/Home.jsx'
import Convert from './pages/Convert.jsx'
import HowItWorks from './pages/HowItWorks.jsx'
import Faq from './pages/Faq.jsx'
import About from './pages/About.jsx'
import { setupReveal, setupGlow } from './lib/fx.js'
export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  useEffect(() => { const c = setupReveal(); return c }, [pathname])
  useEffect(() => { const c = setupGlow(); return () => c() }, [])
  return (<>
    <Navbar />
    <main>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/convert" element={<Convert />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/faq" element={<Faq />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </main>
    <Footer />
  </>)
}
