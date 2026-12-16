import { useState } from 'react'
import { Download } from 'lucide-react'
import { COURTS, money } from '../data/content.js'
import { HOURS, freeHours, paidAmount } from '../lib/engine.js'
import { addDays, businessToday, rangeLabel } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

// a leading =, +, - or @ would be run as a formula by spreadsheet apps
const csvCell = (v) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`

export function Reports() {
  const { db } = useStore()
  const [from, setFrom] = useState(() => addDays(businessToday(), -30))
  const [to, setTo] = useState(() => addDays(businessToday(), 14))
  const rows = db.bookings.filter((b) => b.date >= from && b.date <= to && b.status !== 'blocked').sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
  const active = rows.filter((b) => b.status !== 'cancelled')
  const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1)
  const booked = active.reduce((s, b) => s + b.duration, 0)
  const free = active.reduce((s, b) => s + freeHours(b.items), 0)
  const counts = active.reduce((m, b) => m.set(b.customerId, (m.get(b.customerId) || 0) + 1), new Map())

  const download = () => {
    const lines = [['Reference', 'Date', 'Time', 'Court', 'Player', 'Rewards ID', 'Hours', 'Total', 'Collected', 'Status', 'Payment'], ...rows.map((b) => [b.ref, b.date, rangeLabel(b.start, b.duration), b.courtId, b.name, b.customerId, b.duration, b.total, paidAmount(b), b.status, b.payment.status])]
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([lines.map((l) => l.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' }))
    link.download = `padel-greens-${from}-to-${to}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const tiles = [
    ['Revenue collected', money(rows.reduce((s, b) => s + paidAmount(b), 0))],
    ['Paid hours', booked - free],
    ['Free hours', free],
    ['Occupancy', `${((booked / (days * HOURS.length * COURTS.length)) * 100).toFixed(1)}%`],
    ['Repeat customers', [...counts.values()].filter((n) => n > 1).length],
  ]

  return (
    <>
      <div className="admin-title">
        <div><h1>Reports</h1><p>{days} days</p></div>
        <button className="btn btn-primary" onClick={download} disabled={!rows.length}><Download size={16} /> Export CSV</button>
      </div>
      <div className="filters">
        <label>From <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
      </div>
      <div className="tiles five">{tiles.map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}</div>
    </>
  )
}

export function SettingsPage() {
  const { db, act } = useStore()
  const [draft, setDraft] = useState(db.settings)
  const [message, setMessage] = useState('')
  const update = (patch) => { setDraft({ ...draft, ...patch }); setMessage('') }
  const typed = (e) => (e.target.value === '' ? '' : Number(e.target.value))
  const save = async (e) => {
    e.preventDefault()
    const valid = (value, min) => Number.isInteger(value) && value >= min
    if (!draft.rates.every((r) => valid(r.price, 1))) return setMessage('Enter a price for every time band.')
    if (!valid(draft.windowDays, 1) || !valid(draft.holdMinutes, 1) || !valid(draft.cutoffHours, 0)) return setMessage('Fill in every field with a whole number.')
    const result = await act('admin/settings', draft)
    if (result.data) setDraft(result.data.settings)
    setMessage(result.error || 'Saved.')
  }
  const number = (key, label, min) => <label>{label}<input type="number" min={min} value={draft[key]} onChange={(e) => update({ [key]: typed(e) })} /></label>

  return (
    <>
      <div className="admin-title"><div><h1>Pricing and settings</h1><p>Applies to new and rescheduled bookings</p></div></div>
      <form className="card form" onSubmit={save} noValidate>
        {draft.rates.map((r, i) => (
          <label key={r.id}>{r.label} ({r.time})
            <input type="number" min="0" value={r.price} onChange={(e) => update({ rates: draft.rates.map((x, j) => (j === i ? { ...x, price: typed(e) } : x)) })} />
          </label>
        ))}
        {number('windowDays', 'Advance booking window (days)', 1)}
        {number('holdMinutes', 'Checkout hold (minutes)', 1)}
        {number('cutoffHours', 'Free change window (hours before)', 0)}
        <label className="check wide"><input type="checkbox" checked={draft.redeemOffPeakOnly} onChange={(e) => update({ redeemOffPeakOnly: e.target.checked })} /> Free reward hours only in non-prime time</label>
        <button className="btn btn-primary">Save settings</button>
        {message && <p className="wide">{message}</p>}
      </form>
    </>
  )
}
