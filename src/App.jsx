import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import Book from './pages/Book.jsx'
import Confirmation from './pages/Confirmation.jsx'
import CourtsCafe from './pages/CourtsCafe.jsx'
import MyBooking from './pages/MyBooking.jsx'
import About from './pages/About.jsx'

const AdminApp = lazy(() => import('./admin/AdminApp.jsx'))

const TITLES = {
  '/book': 'Book a Court',
  '/courts-cafe': 'Courts & Café',
  '/my-booking': 'Green Rewards & My Booking',
  '/about': 'Contact & About',
}

export default function App() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    const title = pathname.startsWith('/admin') ? 'Admin' : TITLES[pathname]
    document.title = title ? `${title} | Padel Greens` : 'Padel Greens | The Green Country Club, Islamabad'
  }, [pathname])

  // a new page simply appears at its start (or its anchor): placed before the browser paints, so nothing is seen scrolling
  useLayoutEffect(() => {
    const target = hash && document.getElementById(hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash])

  if (pathname.startsWith('/admin'))
    return (
      <Suspense fallback={<p className="loading">Loading…</p>}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      </Suspense>
    )

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/book" element={<Book />} />
        <Route path="/booking/:ref" element={<Confirmation />} />
        <Route path="/courts-cafe" element={<CourtsCafe />} />
        <Route path="/menu" element={<Navigate to="/courts-cafe" replace />} />
        <Route path="/my-booking" element={<MyBooking />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Layout>
  )
}
