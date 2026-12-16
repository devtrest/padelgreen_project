// Staff accounts, activity history, booking emails and the signed-in user's own account.
import { useEffect, useState } from 'react'
import { Download, Plus } from 'lucide-react'
import { Modal } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { useStore } from '../lib/store.jsx'

const when = (ms) => new Date(Number(ms)).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' })
const ROLE_LABELS = { owner: 'Owner (everything)', manager: 'Manager (no staff accounts)', reception: 'Reception (bookings and payments)' }

function useLoad(path) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api(path).then(setData).catch((e) => setError(e.message))
  }, [path])
  return [data, setData, error]
}

function StaffForm({ person, onSaved, onClose }) {
  const [form, setForm] = useState({ username: '', name: '', role: 'reception', active: true, ...person, password: '' })
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async (e) => {
    e.preventDefault()
    setError('')
    try {
      onSaved(await api('admin/staff', form))
      onClose()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Modal title={person.id ? person.name : 'Add a staff member'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <label className="wide">Name<input value={form.name} onChange={set('name')} /></label>
        {!person.id && <label className="wide">Username<input value={form.username} onChange={set('username')} autoCapitalize="none" autoComplete="off" /></label>}
        <label className="wide">Role<select value={form.role} onChange={set('role')}>{Object.entries(ROLE_LABELS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label className="wide">{person.id ? 'New password (leave empty to keep the current one)' : 'Password (10 characters or more)'}<input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" /></label>
        {person.id && <label className="check wide"><input type="checkbox" checked={form.active} onChange={set('active')} /> Can sign in</label>}
        {error && <div className="alert wide">{error}</div>}
        <button className="btn btn-primary wide">Save</button>
      </form>
    </Modal>
  )
}

export function Staff() {
  const [data, setData, error] = useLoad('admin/staff')
  const [editing, setEditing] = useState(null)
  return (
    <>
      <div className="admin-title">
        <div><h1>Staff</h1><p>Give each person their own login</p></div>
        <button className="btn btn-primary" onClick={() => setEditing({})}><Plus size={17} /> Add staff</button>
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="card table-wrap">
        {data ? (
          <table>
            <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Access</th></tr></thead>
            <tbody>
              {data.staff.map((s) => (
                <tr key={s.id} onClick={() => setEditing(s)}>
                  <td><button className="textlink">{s.name}</button></td><td>{s.username}</td><td>{s.role}</td><td>{s.active ? 'Active' : 'Disabled'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="none">Loading…</p>}
      </div>
      {editing && <StaffForm person={editing} onSaved={setData} onClose={() => setEditing(null)} />}
    </>
  )
}

export function Activity() {
  const [data, , error] = useLoad('admin/activity')
  return (
    <>
      <div className="admin-title"><div><h1>Activity</h1><p>Who changed what, newest first</p></div></div>
      {error && <div className="alert">{error}</div>}
      <div className="card table-wrap">
        {!data ? <p className="none">Loading…</p> : data.rows.length ? (
          <table>
            <thead><tr><th>When</th><th>Staff</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>{data.rows.map((r) => <tr key={r.id}><td>{when(r.at)}</td><td>{r.staff}</td><td>{r.action}</td><td>{r.details}</td></tr>)}</tbody>
          </table>
        ) : <p className="none">Nothing recorded yet.</p>}
      </div>
    </>
  )
}

function MailSettings({ settings, onSaved }) {
  const [form, setForm] = useState({ ...settings, password: '' })
  const [message, setMessage] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async (e) => {
    e.preventDefault()
    setMessage('Saving…')
    try {
      const data = await api('admin/mail', form)
      setForm({ ...data.settings, password: '' })
      onSaved(data)
      setMessage('Saved.')
    } catch (err) {
      setMessage(err.message)
    }
  }

  const test = async () => {
    setMessage('Sending a test email…')
    try {
      setMessage(`Test email sent to ${(await api('admin/mail/test', {})).sentTo}.`)
    } catch (err) {
      setMessage(err.message)
    }
  }

  return (
    <form className="card form" onSubmit={save}>
      <label className="check wide"><input type="checkbox" checked={form.enabled} onChange={set('enabled')} /> Send booking emails to players</label>
      <label>Mailbox address<input type="email" value={form.user} onChange={set('user')} placeholder="bookings@padelgreens.pk" autoComplete="off" /></label>
      <label>Mailbox password<input type="password" value={form.password} onChange={set('password')} placeholder={form.hasPassword ? 'Saved, leave empty to keep it' : ''} autoComplete="new-password" /></label>
      <label>Mail server<input value={form.host} onChange={set('host')} /></label>
      <label>Port<select value={form.port} onChange={set('port')}><option value={465}>465 (SSL)</option><option value={587}>587 (STARTTLS)</option></select></label>
      <label className="wide">Send new booking alerts to<input type="email" value={form.alertTo} onChange={set('alertTo')} placeholder="Where the club wants to hear about new bookings" /></label>
      <div className="wide admin-actions">
        <button className="btn btn-primary">Save email settings</button>
        <button type="button" className="btn btn-outline" onClick={test} disabled={!form.hasPassword}>Send test email</button>
      </div>
      {message && <p className="wide">{message}</p>}
    </form>
  )
}

export function Emails() {
  const [data, setData, error] = useLoad('admin/mail')
  const [problem, setProblem] = useState('')
  const retry = async (id) => {
    setProblem('')
    try {
      setData(await api(`admin/mail/${id}/retry`, {}))
    } catch (err) {
      setProblem(err.message)
    }
  }
  return (
    <>
      <div className="admin-title"><div><h1>Emails</h1><p>Booking received, confirmed, moved, cancelled and paid</p></div></div>
      {(error || problem) && <div className="alert">{error || problem}</div>}
      {data?.settings && <MailSettings settings={data.settings} onSaved={setData} />}
      <div className="card table-wrap">
        {!data ? <p className="none">Loading…</p> : data.rows.length ? (
          <table>
            <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td>{when(r.at)}</td><td>{r.to}</td><td>{r.subject}</td><td title={r.error}>{r.status}{r.error ? `: ${r.error}` : ''}</td>
                  <td>{r.status !== 'sent' && <button className="btn btn-outline btn-sm" onClick={() => retry(r.id)}>Retry</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="none">No emails yet.</p>}
      </div>
    </>
  )
}

export function Account() {
  const { staff } = useStore()
  const [form, setForm] = useState({ current: '', next: '' })
  const [message, setMessage] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    setMessage('')
    try {
      await api('admin/password', form)
      setForm({ current: '', next: '' })
      setMessage('Password changed.')
    } catch (err) {
      setMessage(err.message)
    }
  }

  const backup = async () => {
    setMessage('')
    try {
      const data = await api('admin/backup')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      link.download = `padel-greens-backup-${data.createdAt.slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(link.href)
    } catch (err) {
      setMessage(err.message)
    }
  }

  return (
    <>
      <div className="admin-title"><div><h1>My account</h1><p>{staff.username}</p></div></div>
      <form className="card form" onSubmit={save}>
        <label className="wide">Current password<input type="password" value={form.current} onChange={set('current')} autoComplete="current-password" /></label>
        <label className="wide">New password (10 characters or more)<input type="password" value={form.next} onChange={set('next')} autoComplete="new-password" /></label>
        <div className="wide admin-actions">
          <button className="btn btn-primary">Change password</button>
          {staff.role === 'owner' && <button type="button" className="btn btn-outline" onClick={backup}><Download size={16} /> Download a backup</button>}
        </div>
        {message && <p className="wide">{message}</p>}
      </form>
    </>
  )
}
