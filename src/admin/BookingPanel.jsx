import { useState } from 'react'
import WhatsAppIcon from '../components/WhatsAppIcon.jsx'
import { Badge, METHODS, Modal, STATUS } from '../components/ui.jsx'
import { CLOSE, COURTS, money } from '../data/content.js'
import { DURATIONS, SLOTS, balanceOf, blockSlot, createBooking, normalizePhone, quote, reschedule, updateBooking } from '../lib/engine.js'
import { durationLabel, hourLabel, whenLabel } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

const Choice = ({ label, value, options, onChange }) => (
  <label>{label}
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  </label>
)

function NewEntry({ slot, onClose }) {
  const { db, run } = useStore()
  const [type, setType] = useState('walkin')
  const [duration, setDuration] = useState(1)
  const [form, setForm] = useState({ name: '', phone: '', note: '', method: 'reception' })
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const total = slot.start + duration <= CLOSE ? quote(db.settings, slot.start, duration).total : 0

  const save = (e) => {
    e.preventDefault()
    if (type === 'walkin' && (form.name.trim().length < 2 || !normalizePhone(form.phone))) return setError('Enter a name and a mobile number like 0300 1234567.')
    const result = run((d) =>
      type === 'block'
        ? blockSlot(d, { ...slot, duration, note: form.note.trim() })
        : createBooking(d, { ...slot, duration, source: 'walkin', status: 'confirmed', method: form.method, contact: { name: form.name.trim(), phone: form.phone } }),
    )
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal title={`${COURTS[slot.courtId - 1].name} · ${whenLabel(slot.date, slot.start, duration)}`} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Choice label="Type" value={type} onChange={setType} options={[['walkin', 'Walk-in booking'], ['block', 'Maintenance block']]} />
        <Choice label="Duration" value={duration} onChange={(v) => setDuration(Number(v))} options={DURATIONS.map((n) => [n, durationLabel(n)])} />
        {type === 'walkin' ? (
          <>
            <label>Name<input value={form.name} onChange={set('name')} /></label>
            <label>WhatsApp<input value={form.phone} onChange={set('phone')} placeholder="0300 1234567" /></label>
            <label className="wide">Payment method
              <select value={form.method} onChange={set('method')}>{Object.entries(METHODS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </label>
            <p className="wide">Total <b>{money(total)}</b></p>
          </>
        ) : (
          <label className="wide">Reason<input value={form.note} onChange={set('note')} placeholder="Net repair" /></label>
        )}
        {error && <div className="alert wide">{error}</div>}
        <button className="btn btn-primary wide">{type === 'block' ? 'Block court' : 'Create booking'}</button>
      </form>
    </Modal>
  )
}

function Existing({ reference, onClose }) {
  const { db, run } = useStore()
  const b = db.bookings.find((x) => x.ref === reference)
  const [move, setMove] = useState(() => b && { date: b.date, courtId: b.courtId, start: b.start })
  const [error, setError] = useState('')
  if (!b) return null
  const customer = db.customers.find((c) => c.id === b.customerId)
  const apply = (action) => setError(run(action).error || '')
  const blocked = b.status === 'blocked'

  return (
    <Modal title={`${b.ref} · ${b.name}`} onClose={onClose}>
      <p><b>{COURTS[b.courtId - 1].name}</b>, {whenLabel(b.date, b.start, b.duration)} <Badge value={b.status} /></p>
      {customer && (
        <p className="who">
          {customer.id} · {customer.phone} · {customer.email || 'no email'} · {balanceOf(db, customer.id)} points
          <a href={`https://wa.me/92${customer.phone.slice(1)}`} target="_blank" rel="noreferrer"><WhatsAppIcon size={16} brand /> Message</a>
        </p>
      )}
      {!blocked && (
        <div className="form">
          <Choice label="Booking status" value={b.status} onChange={(status) => apply((d) => updateBooking(d, b.ref, { status }))} options={['pending', 'confirmed', 'completed', 'cancelled', 'noshow'].map((s) => [s, STATUS[s]])} />
          <Choice label="Payment status" value={b.payment.status} onChange={(status) => apply((d) => updateBooking(d, b.ref, { payment: { status } }))} options={['unpaid', 'partial', 'paid', 'failed', 'refunded'].map((s) => [s, STATUS[s]])} />
          <Choice label="Payment method" value={b.payment.method} onChange={(method) => apply((d) => updateBooking(d, b.ref, { payment: { method } }))} options={Object.entries(METHODS)} />
          <label>Reference / amount received
            <input
              key={`${b.ref}-${b.payment.status}`}
              defaultValue={b.payment.status === 'partial' ? b.payment.amount || '' : b.payment.reference || ''}
              placeholder={b.payment.status === 'partial' ? 'Amount in PKR' : 'Transaction reference'}
              onBlur={(e) => apply((d) => updateBooking(d, b.ref, { payment: b.payment.status === 'partial' ? { amount: Number(e.target.value) || 0 } : { reference: e.target.value } }))}
            />
          </label>
          <p className="wide">Total <b>{money(b.total)}</b></p>
        </div>
      )}
      <h4>Reschedule</h4>
      <div className="form">
        <label>Date<input type="date" value={move.date} onChange={(e) => e.target.value && setMove({ ...move, date: e.target.value })} /></label>
        <Choice label="Court" value={move.courtId} onChange={(v) => setMove({ ...move, courtId: Number(v) })} options={COURTS.map((c) => [c.id, c.name])} />
        <Choice label="Start" value={move.start} onChange={(v) => setMove({ ...move, start: Number(v) })} options={SLOTS.filter((h) => h + b.duration <= CLOSE).map((h) => [h, hourLabel(h)])} />
        <button type="button" className="btn btn-outline" onClick={() => apply((d) => reschedule(d, b.ref, move, { staff: true }))}>Move</button>
      </div>
      {error && <div className="alert">{error}</div>}
      {b.status !== 'cancelled' && (
        <button className="btn btn-danger btn-block" onClick={() => { apply((d) => updateBooking(d, b.ref, { status: 'cancelled' })); onClose() }}>
          {blocked ? 'Remove block' : 'Cancel booking'}
        </button>
      )}
    </Modal>
  )
}

export default function BookingPanel({ reference, slot, onClose }) {
  return slot ? <NewEntry slot={slot} onClose={onClose} /> : <Existing reference={reference} onClose={onClose} />
}
