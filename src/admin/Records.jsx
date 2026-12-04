import { useState } from 'react'
import { Search } from 'lucide-react'
import { Badge } from '../components/ui.jsx'
import { COURTS, money } from '../data/content.js'
import { adjustPoints, balanceOf, ledger, paidAmount } from '../lib/engine.js'
import { slotMs, whenLabel } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

const SearchBox = ({ value, onChange, placeholder }) => (
  <label className="search"><Search size={17} /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>
)
const newest = (a, b) => slotMs(b.date, b.start) - slotMs(a.date, a.start)
const matches = (q, ...values) => values.join(' ').toLowerCase().includes(q.trim().toLowerCase())

function BookingTable({ rows, open }) {
  if (!rows.length) return <p className="none">No bookings to show.</p>
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Reference</th><th>Player</th><th>Court and time</th><th>Amount</th><th>Status</th><th>Payment</th></tr></thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.ref} onClick={() => open({ reference: b.ref })}>
              <td><button className="textlink">{b.ref}</button></td>
              <td>{b.name}</td>
              <td>{COURTS[b.courtId - 1].name} · {whenLabel(b.date, b.start, b.duration)}</td>
              <td>{money(b.total)}</td>
              <td><Badge value={b.status} /></td>
              <td>{b.status === 'blocked' ? '—' : <Badge value={b.payment.status} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Bookings({ open }) {
  const { db } = useStore()
  const [q, setQ] = useState('')
  const [court, setCourt] = useState('')
  const [status, setStatus] = useState('')
  const rows = db.bookings
    .filter((b) => (!court || b.courtId === Number(court)) && (!status || b.status === status) && matches(q, b.ref, b.name, b.customerId))
    .sort(newest)

  return (
    <>
      <div className="admin-title"><div><h1>Bookings</h1><p>{rows.length} records</p></div></div>
      <div className="filters">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, reference or ID" />
        <select value={court} onChange={(e) => setCourt(e.target.value)} aria-label="Court"><option value="">All courts</option>{COURTS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{['pending', 'confirmed', 'completed', 'cancelled', 'noshow', 'blocked'].map((s) => <option key={s} value={s}>{s}</option>)}</select>
      </div>
      <div className="card"><BookingTable rows={rows} open={open} /></div>
    </>
  )
}

export function Customers({ open }) {
  const { db } = useStore()
  const [q, setQ] = useState('')
  const [id, setId] = useState(null)
  const list = db.customers.filter((c) => matches(q, c.name, c.phone, c.id))
  const selected = db.customers.find((c) => c.id === id)

  return (
    <>
      <div className="admin-title"><div><h1>Customers</h1><p>{db.customers.length} profiles</p></div></div>
      <div className="filters"><SearchBox value={q} onChange={setQ} placeholder="Search name, phone or ID" /></div>
      <div className="card table-wrap">
        {list.length ? (
          <table>
            <thead><tr><th>Name</th><th>Rewards ID</th><th>WhatsApp</th><th>Email</th><th>Bookings</th><th>Spent</th><th>Points</th></tr></thead>
            <tbody>
              {list.map((c) => {
                const mine = db.bookings.filter((b) => b.customerId === c.id)
                return (
                  <tr key={c.id} onClick={() => setId(c.id)} className={id === c.id ? 'on' : ''}>
                    <td><button className="textlink">{c.name}</button></td><td>{c.id}</td><td>{c.phone}</td><td>{c.email || '—'}</td>
                    <td>{mine.length}</td><td>{money(mine.reduce((s, b) => s + paidAmount(b), 0))}</td><td>{balanceOf(db, c.id)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : <p className="none">No customers found.</p>}
      </div>
      {selected && (
        <div className="card">
          <div className="card-head"><h2>{selected.name}: booking history</h2></div>
          <BookingTable rows={db.bookings.filter((b) => b.customerId === selected.id).sort(newest)} open={open} />
        </div>
      )}
    </>
  )
}

export function Rewards() {
  const { db, run } = useStore()
  const [form, setForm] = useState({ customerId: '', delta: '', reason: '', by: '' })
  const [message, setMessage] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const rows = db.customers.flatMap((c) => ledger(db, c.id).map((r) => ({ ...r, customer: c }))).sort((a, b) => b.at - a.at)

  const save = (e) => {
    e.preventDefault()
    if (!form.customerId) return setMessage('Choose a customer.')
    const result = run((d) => adjustPoints(d, { customerId: form.customerId, delta: Number(form.delta), reason: form.reason.trim(), by: form.by.trim() }))
    setMessage(result.error || 'Adjustment recorded.')
    if (!result.error) setForm({ ...form, delta: '', reason: '' })
  }

  return (
    <>
      <div className="admin-title"><div><h1>Rewards</h1><p>{db.settings.pointsTarget} points unlock one free hour</p></div></div>
      <div className="admin-cols">
        <section className="card">
          <div className="card-head"><h2>Balances</h2></div>
          {db.customers.map((c) => <div className="row" key={c.id}><div><b>{c.name}</b><small>{c.id}</small></div><strong>{balanceOf(db, c.id)} pts</strong></div>)}
          {!db.customers.length && <p className="none">No members yet.</p>}
        </section>
        <section className="card">
          <div className="card-head"><h2>Manual adjustment</h2></div>
          <form className="form" onSubmit={save}>
            <label className="wide">Customer<select value={form.customerId} onChange={set('customerId')}><option value="">Choose…</option>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}</select></label>
            <label>Points (+ or −)<input type="number" value={form.delta} onChange={set('delta')} /></label>
            <label>Staff name<input value={form.by} onChange={set('by')} /></label>
            <label className="wide">Reason<input value={form.reason} onChange={set('reason')} /></label>
            <button className="btn btn-primary wide">Record adjustment</button>
            {message && <p className="wide">{message}</p>}
          </form>
        </section>
      </div>
      <section className="card">
        <div className="card-head"><h2>Points ledger</h2></div>
        {rows.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>When</th><th>Customer</th><th>Booking</th><th>Reason</th><th>Staff</th><th>Points</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.customer.id + r.id}><td>{new Date(r.at).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' })}</td><td>{r.customer.name}</td><td>{r.ref}</td><td>{r.reason}</td><td>{r.by}</td><td>{r.delta > 0 ? `+${r.delta}` : r.delta}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="none">No point movements yet.</p>}
      </section>
    </>
  )
}
