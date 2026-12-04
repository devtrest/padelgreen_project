import { useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { BarChart3, CalendarDays, ExternalLink, Gift, LayoutDashboard, ListChecks, Settings, Users } from 'lucide-react'
import { emptyDb } from '../lib/engine.js'
import { sampleData } from '../lib/sample.js'
import { useStore } from '../lib/store.jsx'
import { Modal } from '../components/ui.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import Dashboard from './Dashboard.jsx'
import Calendar from './Calendar.jsx'
import { Bookings, Customers, Rewards } from './Records.jsx'
import { Reports, SettingsPage } from './Manage.jsx'
import BookingPanel from './BookingPanel.jsx'
import '../styles/admin.css'

const LINKS = [
  ['/admin', 'Dashboard', LayoutDashboard],
  ['/admin/calendar', 'Court calendar', CalendarDays],
  ['/admin/bookings', 'Bookings', ListChecks],
  ['/admin/customers', 'Customers', Users],
  ['/admin/rewards', 'Rewards', Gift],
  ['/admin/reports', 'Reports', BarChart3],
  ['/admin/settings', 'Settings', Settings],
]

export default function AdminApp() {
  const { run } = useStore()
  const [panel, setPanel] = useState(null) // { ref } or { slot: { date, courtId, start } }
  const [confirm, setConfirm] = useState(null)

  const replace = (make) => run((d) => { Object.assign(d, make(d)) })

  return (
    <div className="admin">
      <aside className="admin-side">
        <img src="/brand/logo-light.png" alt="Padel Greens" />
        <nav>
          {LINKS.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/admin'}><Icon size={18} strokeWidth={1.7} /><span>{label}</span></NavLink>
          ))}
        </nav>
        <Link to="/" className="admin-site"><ExternalLink size={16} /> View website</Link>
      </aside>

      <div className="admin-main">
        <div className="admin-notice">
          <p><b>Preview mode.</b> No staff login yet, and data is stored only in this browser.</p>
          <div>
            <button onClick={() => setConfirm(['Load sample data?', 'This replaces the bookings and customers in this browser with invented sample records.', sampleData])}>Load sample data</button>
            <button onClick={() => setConfirm(['Clear all data?', 'This removes every booking, customer and setting stored in this browser.', () => emptyDb()])}>Clear</button>
            <ThemeToggle />
          </div>
        </div>
        <div className="admin-content">
          <Routes>
            <Route index element={<Dashboard open={setPanel} />} />
            <Route path="calendar" element={<Calendar open={setPanel} />} />
            <Route path="bookings" element={<Bookings open={setPanel} />} />
            <Route path="customers" element={<Customers open={setPanel} />} />
            <Route path="rewards" element={<Rewards />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<SettingsPage />} />
          </Routes>
        </div>
      </div>

      {panel && <BookingPanel {...panel} onClose={() => setPanel(null)} />}
      {confirm && (
        <Modal title={confirm[0]} onClose={() => setConfirm(null)}>
          <p>{confirm[1]}</p>
          <button className="btn btn-primary btn-block" onClick={() => { replace(confirm[2]); setConfirm(null) }}>Continue</button>
        </Modal>
      )}
    </div>
  )
}
