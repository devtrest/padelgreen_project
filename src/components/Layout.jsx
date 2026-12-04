import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, AtSign, Clock, MapPin, Menu, X } from 'lucide-react'
import { CLUB, MAP_LINK, waLink } from '../data/content.js'
import WhatsAppIcon from './WhatsAppIcon.jsx'
import ThemeToggle from './ThemeToggle.jsx'

const NAV = [
  ['/', 'Home'],
  ['/courts-cafe', 'Courts & Café'],
  ['/my-booking', 'Green Rewards'],
  ['/about', 'Contact'],
]

function Header() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      <div className="topbar">
        <div className="wrap">
          <span><MapPin size={14} /> {CLUB.venue}, Media Town</span>
          <span><Clock size={14} /> Open daily {CLUB.hours}</span>
          <a href={waLink()} target="_blank" rel="noreferrer"><WhatsAppIcon size={15} brand /> {CLUB.whatsappLabel}</a>
        </div>
      </div>
      <header className={`header ${scrolled ? 'scrolled' : ''}`}>
        <div className="wrap header-inner">
          <Link to="/" className="brand" aria-label="Padel Greens home">
            <img src="/brand/logo.png" alt="Padel Greens, The Green Country Club" className="logo-day" />
            <img src="/brand/logo-light.png" alt="Padel Greens, The Green Country Club" className="logo-night" />
          </Link>
          <nav className="nav" aria-label="Primary">
            {NAV.map(([to, label]) => (
              <NavLink key={to} to={to} end>
                {({ isActive }) => (
                  <>
                    {label}
                    {isActive && <motion.i layoutId="nav-line" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="header-actions">
            <ThemeToggle />
            <Link to="/book" className="btn btn-primary">Book a court</Link>
            <button className="burger" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <motion.nav className="drawer" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.25 }}>
              {NAV.map(([to, label]) => (
                <NavLink key={to} to={to} end onClick={() => setOpen(false)}>{label}</NavLink>
              ))}
              <Link to="/book" className="btn btn-primary btn-block" onClick={() => setOpen(false)}>Book a court</Link>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
    </>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
          <img src="/brand/logo-light.png" alt="Padel Greens" className="footer-logo" />
          <p>Two outdoor padel courts and a courtside café at {CLUB.venue}, Media Town, Islamabad.</p>
        </div>
        <div>
          <h4>Play</h4>
          <Link to="/book">Book a court</Link>
          <Link to="/courts-cafe">Courts and facilities</Link>
        </div>
        <div>
          <h4>Members</h4>
          <Link to="/my-booking">My booking</Link>
          <Link to="/my-booking">Green Rewards</Link>
          <Link to="/about#policies">Booking policies</Link>
        </div>
        <div>
          <h4>Visit</h4>
          <a href={MAP_LINK} target="_blank" rel="noreferrer"><MapPin size={17} /> Directions</a>
          <a href={waLink()} target="_blank" rel="noreferrer"><WhatsAppIcon size={17} brand /> WhatsApp</a>
          <a href={`https://instagram.com/${CLUB.instagram}`} target="_blank" rel="noreferrer"><AtSign size={17} /> {CLUB.instagram}</a>
        </div>
      </div>
      <div className="wrap footer-base">
        <span>© {new Date().getFullYear()} {CLUB.name}</span>
        <span>Open daily {CLUB.hours}, Pakistan time</span>
      </div>
    </footer>
  )
}

export default function Layout({ children }) {
  const { pathname } = useLocation()
  const [past, setPast] = useState(false)

  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > 520)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [pathname])

  // on the home page the booking search is already on screen, so the dock waits until it scrolls away
  const dock = pathname !== '/book' && !pathname.startsWith('/booking/') && (pathname !== '/' || past)

  return (
    <>
      <Header />
      <motion.main key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
        {children}
      </motion.main>
      <Footer />
      {dock && (
        <div className="dock">
          <Link to="/book" className="btn btn-primary">Book now <ArrowUpRight size={18} /></Link>
          <a href={waLink()} target="_blank" rel="noreferrer" className="btn btn-outline" aria-label="WhatsApp"><WhatsAppIcon size={23} brand /></a>
        </div>
      )}
    </>
  )
}
