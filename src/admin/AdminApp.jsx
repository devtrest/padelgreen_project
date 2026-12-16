import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { BarChart3, CalendarDays, ExternalLink, Gift, History, LayoutDashboard, ListChecks, LogOut, Mail, Settings, UserCog, Users } from 'lucide-react'
import { api } from '../lib/api.js'
import { emptyDb } from '../lib/engine.js'
import { StoreContext } from '../lib/store.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import Dashboard from './Dashboard.jsx'
import Calendar from './Calendar.jsx'
import { Bookings, Customers, Rewards } from './Records.jsx'
import { Reports, SettingsPage } from './Manage.jsx'
import { Account, Activity, Emails, Staff } from './Team.jsx'
import BookingPanel from './BookingPanel.jsx'
import '../styles/admin.css'

const ALL = ['owner', 'manager', 'reception']
const LEADS = ['owner', 'manager']
const PAGES = [
  ['', 'Dashboard', LayoutDashboard, ALL],
  ['calendar', 'Court calendar', CalendarDays, ALL],
  ['bookings', 'Bookings', ListChecks, ALL],
  ['customers', 'Customers', Users, ALL],
  ['rewards', 'Rewards', Gift, ALL],
  ['reports', 'Reports', BarChart3, LEADS],
  ['settings', 'Pricing and settings', Settings, LEADS],
  ['emails', 'Emails', Mail, LEADS],
  ['activity', 'Activity', History, LEADS],
  ['staff', 'Staff', UserCog, ['owner']],
  ['account', 'My account', Settings, ALL],
]

function Login({ onLogin }) {
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onLogin((await api('admin/login', form)).staff)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="admin-login">
      <form className="card form" onSubmit={submit}>
        <img src="/brand/logo-light.png" alt="Padel Greens" />
        <h1 className="wide">Staff sign in</h1>
        <label className="wide">Username<input value={form.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" autoFocus required /></label>
        <label className="wide">Password<input type="password" value={form.password} onChange={set('password')} autoComplete="current-password" required /></label>
        {error && <div className="alert wide">{error}</div>}
        <button className="btn btn-primary wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <Link to="/" className="wide admin-login-back">Back to the website</Link>
      </form>
    </div>
  )
}

export default function AdminApp() {
  const [staff, setStaff] = useState(undefined) // undefined while checking, null when signed out
  const [db, setDb] = useState(null)
  const [problem, setProblem] = useState('')
  const [panel, setPanel] = useState(null) // { reference } or { slot: { date, courtId, start } }

  useEffect(() => {
    api('admin/me')
      .then((data) => setStaff(data.staff))
      .catch((e) => {
        if (e.status !== 401) setProblem(e.message)
        setStaff(null)
      })
  }, [])

  const reload = useCallback(async () => {
    try {
      const data = await api('admin/data')
      setDb({ ...emptyDb(), ...data })
      setProblem('')
    } catch (e) {
      if (e.status === 401) setStaff(null)
      else setProblem(e.message)
    }
  }, [])

  const signedIn = Boolean(staff)
  useEffect(() => {
    if (!signedIn) return undefined
    reload()
    const tick = setInterval(reload, 30000)
    window.addEventListener('focus', reload)
    return () => {
      clearInterval(tick)
      window.removeEventListener('focus', reload)
    }
  }, [signedIn, reload])

  // sends one change to the server, then shows what the server now has
  const act = useCallback(async (path, body) => {
    let result
    try {
      result = { data: await api(path, body) }
    } catch (e) {
      if (e.status === 401) setStaff(null)
      result = { error: e.message }
    }
    await reload()
    return result
  }, [reload])

  const store = useMemo(() => ({ db, staff, act, reload }), [db, staff, act, reload])

  const signOut = async () => {
    await api('admin/logout', {}).catch(() => {})
    setPanel(null)
    setDb(null)
    setStaff(null)
  }

  if (staff === undefined) return <div className="admin-login"><p>Loading…</p></div>
  if (!staff) return <Login onLogin={(s) => { setProblem(''); setStaff(s) }} />
  if (!db) return <div className="admin-login"><p>{problem || 'Loading…'}</p></div>

  const pages = PAGES.filter(([, , , roles]) => roles.includes(staff.role))
  const views = {
    '': <Dashboard open={setPanel} />,
    calendar: <Calendar open={setPanel} />,
    bookings: <Bookings open={setPanel} />,
    customers: <Customers open={setPanel} />,
    rewards: <Rewards />,
    reports: <Reports />,
    settings: <SettingsPage />,
    emails: <Emails />,
    activity: <Activity />,
    staff: <Staff />,
    account: <Account />,
  }

  return (
    <StoreContext.Provider value={store}>
      <div className="admin">
        <aside className="admin-side">
          <img src="/brand/logo-light.png" alt="Padel Greens" />
          <nav>
            {pages.map(([path, label, Icon]) => (
              <NavLink key={path} to={`/admin/${path}`} end={path === ''}><Icon size={18} strokeWidth={1.7} /><span>{label}</span></NavLink>
            ))}
          </nav>
          <Link to="/" className="admin-site"><ExternalLink size={16} /> View website</Link>
        </aside>

        <div className="admin-main">
          <div className="admin-bar">
            <p><b>{staff.name}</b> · {staff.role}</p>
            <div>
              <ThemeToggle />
              <button onClick={signOut}><LogOut size={15} /> Sign out</button>
            </div>
          </div>
          {problem && <div className="admin-problem alert">{problem}</div>}
          <div className="admin-content">
            <Routes>
              {pages.map(([path]) => (path === '' ? <Route key="index" index element={views['']} /> : <Route key={path} path={path} element={views[path]} />))}
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </div>
        </div>

        {panel && <BookingPanel {...panel} onClose={() => setPanel(null)} />}
      </div>
    </StoreContext.Provider>
  )
}
