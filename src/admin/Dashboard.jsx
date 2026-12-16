import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Badge, METHODS } from '../components/ui.jsx'
import { COURTS, money } from '../data/content.js'
import { HOURS, SLOTS, canBook, paidAmount } from '../lib/engine.js'
import { businessToday, longDate, slotMs, whenLabel } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

export default function Dashboard({ open }) {
  const { db, act } = useStore()
  const [error, setError] = useState('')
  const markPaid = async (ref) => setError((await act(`admin/bookings/${ref}`, { payment: { status: 'paid' } })).error || '')
  const today = businessToday()
  const live = db.bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'blocked')
  const todays = live.filter((b) => b.date === today)
  const hours = todays.reduce((s, b) => s + b.duration, 0)
  const capacity = HOURS.length * COURTS.length
  const revenue = todays.reduce((s, b) => s + paidAmount(b), 0)
  const alerts = live.filter((b) => ['unpaid', 'partial', 'failed'].includes(b.payment.status) && b.status !== 'noshow')
  const upcoming = live.filter((b) => ['pending', 'confirmed'].includes(b.status) && slotMs(b.date, b.start + b.duration) > Date.now()).sort((a, b) => slotMs(a.date, a.start) - slotMs(b.date, b.start))

  const walkIn = () => {
    for (const h of SLOTS) {
      const court = COURTS.find((c) => canBook(db, today, c.id, h, 1))
      if (court) return open({ slot: { date: today, courtId: court.id, start: h } })
    }
    return setError('No free hour left today. Open the court calendar to book another day.')
  }

  const tiles = [
    ["Today's bookings", todays.length, `${hours} court-hours`],
    ["Today's revenue", money(revenue), 'collected so far'],
    ['Occupancy', `${Math.round((hours / capacity) * 100)}%`, `${hours} of ${capacity} hours`],
    ['Payment alerts', alerts.length, 'to collect or verify'],
  ]

  return (
    <>
      <div className="admin-title">
        <div><h1>Dashboard</h1><p>{longDate(today)} · 11 AM – 3 AM</p></div>
        <button className="btn btn-primary" onClick={walkIn}><Plus size={17} /> Walk-in booking</button>
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="tiles">
        {tiles.map(([label, value, sub]) => <div key={label}><span>{label}</span><b>{value}</b><small>{sub}</small></div>)}
      </div>
      <div className="admin-cols">
        <section className="card">
          <div className="card-head"><h2>Upcoming games</h2><Link to="/admin/calendar">Open calendar</Link></div>
          {upcoming.slice(0, 7).map((b) => (
            <button className="row" key={b.ref} onClick={() => open({ reference: b.ref })}>
              <div><b>{b.name}</b><small>{COURTS[b.courtId - 1].name} · {whenLabel(b.date, b.start, b.duration)}</small></div>
              <Badge value={b.status} />
            </button>
          ))}
          {!upcoming.length && <p className="none">No upcoming games.</p>}
        </section>
        <section className="card">
          <div className="card-head"><h2>Payment alerts</h2></div>
          {alerts.slice(0, 7).map((b) => (
            <div className="row" key={b.ref}>
              <button className="plain" onClick={() => open({ reference: b.ref })}><b>{b.name}</b><small>{b.ref} · {METHODS[b.payment.method]} · {money(b.total - paidAmount(b))} due</small></button>
              <button className="btn btn-outline btn-sm" onClick={() => markPaid(b.ref)}>Mark paid</button>
            </div>
          ))}
          {!alerts.length && <p className="none">Nothing outstanding.</p>}
        </section>
      </div>
    </>
  )
}
