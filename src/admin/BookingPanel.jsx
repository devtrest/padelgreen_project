import { useState } from 'react'
import WhatsAppIcon from '../components/WhatsAppIcon.jsx'
import { Badge, METHODS, Modal, STATUS } from '../components/ui.jsx'
import { CLOSE, COURTS, money } from '../data/content.js'
import { DURATIONS, SLOTS, balanceOf, normalizePhone, quote } from '../lib/engine.js'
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
  const { db, act } = useStore()
  const [busy, setBusy] = useState(false)
  const [type, setType] = useState('walkin')
  const [duration, setDuration] = useState(1)
  const [form, setForm] = useState({ name: '', phone: '', note: '', method: 'reception' })
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const total = slot.start + duration <= CLOSE ? quote(db.settings, slot.start, duration).total : 0

  const save = async (e) => {
    e.preventDefault()
    if (type === 'walkin' && (form.name.trim().length < 2 || !normalizePhone(form.phone))) return setError('Enter a name and a mobile number like 0300 1234567.')
    if (busy) return
    setBusy(true)
    const result = await act('admin/bookings', { ...slot, duration, type, ...form })
    setBusy(false)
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
        <button className="btn btn-primary wide" disabled={busy}>{type === 'block' ? 'Block court' : 'Create booking'}</button>
      </form>
    </Modal>
  )
}

function Existing({ reference, onClose }) {
  const { db, act } = useStore()
  const b = db.bookings.find((x) => x.ref === reference)
  // only what staff have touched; everything else keeps following the server
  const [edits, setEdits] = useState({})
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!b) return null
  const customer = db.customers.find((c) => c.id === b.customerId)
  const blocked = b.status === 'blocked'

  const stored = {
    status: b.status, payStatus: b.payment.status, method: b.payment.method,
    reference: b.payment.reference || '', amount: b.payment.amount ? String(b.payment.amount) : '',
    date: b.date, courtId: b.courtId, start: b.start,
  }
  const form = { ...stored, ...edits }
  const changed = (key) => form[key] !== stored[key]
  const set = (key) => (value) => {
    setEdits({ ...edits, [key]: value })
    setError('')
    setSaved(false)
  }

  const moved = ['date', 'courtId', 'start'].some(changed)
  const payment = {}
  if (changed('payStatus')) payment.status = form.payStatus
  if (changed('method')) payment.method = form.method
  if (changed('reference')) payment.reference = form.reference.trim()
  if (changed('amount')) payment.amount = Number(form.amount) || 0
  const update = {}
  if (changed('status')) update.status = form.status
  if (Object.keys(payment).length) update.payment = payment
  const updating = Object.keys(update).length > 0
  const dirty = moved || updating

  const send = async (body, path = '') => {
    const result = await act(`admin/bookings/${b.ref}${path}`, body)
    if (result.error) setError(result.error)
    return !result.error
  }

  const save = async () => {
    if (!dirty || busy) return
    if (form.payStatus === 'partial' && (changed('payStatus') || changed('amount')) && !(Number(form.amount) > 0)) return setError('Enter the amount received for a part payment.')
    setBusy(true)
    setError('')
    setSaved(false)
    const steps = []
    if (moved) steps.push(() => send({ date: form.date, courtId: form.courtId, start: form.start }, '/move'))
    if (updating) steps.push(() => send(update))
    // a cancelled booking has to be restored before it can be moved
    if (b.status === 'cancelled') steps.reverse()
    let ok = true
    for (const step of steps) {
      ok = await step()
      if (!ok) break
    }
    if (ok) {
      setEdits({})
      setSaved(true)
    }
    setBusy(false)
  }

  const cancel = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const ok = await send({ status: 'cancelled' })
    setBusy(false)
    if (ok) onClose()
  }

  const partial = form.payStatus === 'partial'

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
          <Choice label="Booking status" value={form.status} onChange={set('status')} options={['pending', 'confirmed', 'completed', 'cancelled', 'noshow'].map((s) => [s, STATUS[s]])} />
          <Choice label="Payment status" value={form.payStatus} onChange={set('payStatus')} options={['unpaid', 'partial', 'paid', 'failed', 'refunded'].map((s) => [s, STATUS[s]])} />
          <Choice label="Payment method" value={form.method} onChange={set('method')} options={Object.entries(METHODS)} />
          <label>{partial ? 'Amount received' : 'Transaction reference'}
            <input
              value={partial ? form.amount : form.reference}
              inputMode={partial ? 'numeric' : 'text'}
              placeholder={partial ? 'Amount in PKR' : 'Transaction reference'}
              onChange={(e) => set(partial ? 'amount' : 'reference')(e.target.value)}
            />
          </label>
          <p className="wide">Total <b>{money(b.total)}</b></p>
        </div>
      )}
      <h4>Reschedule</h4>
      <div className="form">
        <label>Date<input type="date" value={form.date} onChange={(e) => e.target.value && set('date')(e.target.value)} /></label>
        <Choice label="Court" value={form.courtId} onChange={(v) => set('courtId')(Number(v))} options={COURTS.map((c) => [c.id, c.name])} />
        <Choice label="Start" value={form.start} onChange={(v) => set('start')(Number(v))} options={SLOTS.filter((h) => h + b.duration <= CLOSE).map((h) => [h, hourLabel(h)])} />
      </div>
      <div className="panel-save">
        {error && <div className="alert" role="alert">{error}</div>}
        {dirty && !error && <p>You have unsaved changes.</p>}
        {saved && !dirty && <p className="done" role="status">Changes saved.</p>}
        <button type="button" className="btn btn-primary btn-block" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
      {b.status !== 'cancelled' && (
        <button type="button" className="btn btn-danger btn-block" disabled={busy} onClick={cancel}>
          {blocked ? 'Remove block' : 'Cancel booking'}
        </button>
      )}
    </Modal>
  )
}

export default function BookingPanel({ reference, slot, onClose }) {
  return slot ? <NewEntry slot={slot} onClose={onClose} /> : <Existing reference={reference} onClose={onClose} />
}
