import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Landmark, Smartphone, Store, Timer } from 'lucide-react'
import DatePicker from '../components/DatePicker.jsx'
import { COURTS, money, waLink } from '../data/content.js'
import { api, releaseHold } from '../lib/api.js'
import { DURATIONS, MIN_DURATION, SLOTS, STEP, bookingDates, canBook, freeCourt, normalizePhone, quote, slotState, startOptions } from '../lib/engine.js'
import { calendarDate, clockLabel, durationLabel, hourLabel, rangeLabel, shortDate, whenLabel } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

const STEPS = ['Court & time', 'Your details', 'Review & pay']
const MAX_DURATION = DURATIONS[DURATIONS.length - 1]

const PAYMENTS = [
  ['reception', Store, 'Pay at reception', 'Cash or card when you arrive.'],
  ['bank', Landmark, 'Bank transfer', 'IBFT or Raast. Account details are shared on WhatsApp; send the receipt there.'],
  ['online', Smartphone, 'JazzCash, Easypaisa or card', 'Opening soon, pending provider approval.', true],
]

function useCountdown(expiresAt) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!expiresAt) return undefined
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [expiresAt])
  // round up, so zero is only reached once the hold has really expired
  return expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : null
}

function SlotPicker({ db, date, selected, band, onPick, onClear }) {
  const { courtId, start, duration, holdId } = selected
  const end = start + duration
  // a free half hour is only useful if a one hour game fits around it
  const fits = (id, h) => [h, h - STEP].some((from) => canBook(db, date, id, from, MIN_DURATION, { holdId }))

  return (
    <div className="glance">
      <ul className="rate-keys">
        {db.settings.rates.map((r) => (
          <li key={r.id} className={band?.id === r.id ? 'focus' : ''}>
            <b>{r.label}</b>
            <span>{r.id === 'late' ? `After midnight, ${shortDate(calendarDate(date, 24))}` : r.time}</span>
            <strong>{money(r.price)}<small> / hr</small></strong>
          </li>
        ))}
      </ul>

      <div className={`range ${courtId ? 'set' : ''}`} aria-live="polite">
        <div className="range-end"><small>From</small><b>{courtId ? clockLabel(start) : '--:--'}</b></div>
        <ArrowRight size={18} />
        <div className="range-end"><small>To</small><b>{courtId ? clockLabel(end) : '--:--'}</b></div>
        <p>{courtId ? <><b>{durationLabel(duration)}</b> on {COURTS[courtId - 1].name}</> : 'Tap your start time. Minimum 1 hour.'}</p>
        {courtId && <button type="button" className="textlink" onClick={onClear}>Clear</button>}
      </div>

      {COURTS.map((c) => (
        <section key={c.id} className="court-slots">
          <h3>{c.name}<small>{c.title}</small></h3>
          <div className="slot-grid">
            {SLOTS.map((h) => {
              const type = slotState(db, date, c.id, h, { holdId }).type
              const on = courtId === c.id && h >= start && h < end
              const short = !on && type === 'free' && !fits(c.id, h)
              const focus = !on && !short && type === 'free' && band && h >= band.from && h < band.to
              return (
                <button type="button" key={h} data-court={c.id} data-start={h} className={`cell ${on ? 'on' : type} ${short ? 'short' : ''} ${focus ? 'focus' : ''}`} disabled={type !== 'free' || short} aria-pressed={on} onClick={() => onPick(c.id, h)} aria-label={`${c.name} ${clockLabel(h)} to ${clockLabel(h + STEP)} ${on ? 'selected' : short ? 'less than one hour free' : type}`}>
                  <b>{clockLabel(h)}</b>
                  <span>– {clockLabel(h + STEP)}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}

      <div className="legend">
        <span><i className="free" />Free</span>
        <span><i className="on" />Your selection</span>
        <span><i className="booked" />Booked or held</span>
        <span><i className="short" />Less than 1 hour free</span>
        <span className="key-past"><i className="past" />Passed</span>
      </div>
    </div>
  )
}

export default function Book() {
  const { db, status, refresh, setHoldId } = useStore()
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const dates = useMemo(() => bookingDates(db.settings), [db.settings])
  const band = db.settings.rates.find((r) => r.id === params.get('band'))
  const inBand = (h) => !band || (h >= band.from && h < band.to)
  const [note, setNote] = useState('') // why a tapped box could not be used, shown beside the boxes

  // a length chosen on the home page is used for the first tap, otherwise one hour
  const preferred = DURATIONS.includes(Number(params.get('duration'))) ? Number(params.get('duration')) : MIN_DURATION
  const [date, setDate] = useState(() => (dates.includes(params.get('date')) ? params.get('date') : dates.find((d) => startOptions(db, d, 'any', 1).some((o) => inBand(o.start))) || dates[0]))
  const [duration, setDuration] = useState(preferred)
  const [start, setStart] = useState(() => Number(params.get('start')) || null)
  const [court, setCourt] = useState(() => (start ? freeCourt(db, date, ({ 1: 1, 2: 2 })[params.get('court')] || 'any', start, preferred) : null))
  const [step, setStep] = useState(0)
  const [hold, setHold] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', phone: '', email: '', rewardsId: '' })
  const [member, setMember] = useState(null)
  const [redeem, setRedeem] = useState(false)
  const [method, setMethod] = useState('reception')
  const [accepted, setAccepted] = useState(false)
  const seconds = useCountdown(hold?.expiresAt)
  const holdRef = useRef(null)
  holdRef.current = hold

  const anyFree = startOptions(db, date, 'any', MIN_DURATION, { holdId: hold?.id }).length > 0
  const courtId = hold ? hold.courtId : start && court && canBook(db, date, court, start, duration, { holdId: hold?.id }) ? court : null
  const price = courtId ? quote(db.settings, start, duration, redeem) : null
  const balance = member ? member.balance : 0
  const canRedeem = member && balance >= db.settings.pointsTarget && courtId && quote(db.settings, start, duration, true).items.some((i) => i.free)

  // the next step shows from the top straight away
  // braces matter: newer browsers return a promise from scrollTo, which React would mistake for a cleanup
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [step])

  // give the slots back if the visitor leaves the page
  useEffect(() => () => {
    if (!holdRef.current) return
    // availability is read again only once the server has let the slot go
    releaseHold(holdRef.current.id).finally(() => setHoldId(''))
  }, [setHoldId])

  const backToTimes = (message = '') => {
    if (hold) api('holds/release', { id: hold.id }).catch(() => {}).finally(refresh)
    setHoldId('')
    setHold(null)
    setStep(0)
    setError(message)
  }

  useEffect(() => {
    if (seconds === 0 && hold && hold.expiresAt <= Date.now()) backToTimes('Your hold expired and the slots were released. Please choose again.')
  }, [seconds])

  const clear = () => { setStart(null); setCourt(null); setDuration(preferred); setRedeem(false); setError(''); setNote('') }
  const choose = (fn) => (value) => { fn(value); clear() }

  // first tap sets From (with one hour), a later tap on the same court sets To
  const pickCell = (id, h) => {
    const free = (from, to) => to - from <= MAX_DURATION && canBook(db, date, id, from, to - from)
    const take = (from, to, message = '') => { setCourt(id); setStart(from); setDuration(to - from); setRedeem(false); setError(''); setNote(message) }
    const end = start + duration
    if (courtId === id) {
      if (h === start) return clear()
      if (h > start && h < end) return take(start, Math.max(h + STEP, start + MIN_DURATION))
      if (h >= end && free(start, h + STEP)) return take(start, h + STEP)
      if (h < start && free(h, end)) return take(h, end)
    }
    const range = [[h, h + preferred], [h, h + MIN_DURATION], [h + STEP - MIN_DURATION, h + STEP]].find(([from, to]) => free(from, to))
    if (!range) return setNote(`${COURTS[id - 1].name} does not have a full hour free around ${hourLabel(h)}.`)
    take(...range, courtId === id ? `New time started here. One game can be up to ${MAX_DURATION} hours with no booked time inside it.` : '')
  }

  const toDetails = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const made = await api('holds', { date, courtId, start, duration })
      setHold({ ...made, courtId })
      setHoldId(made.id)
      setStep(1)
    } catch (e) {
      setError(e.message)
      refresh()
    }
    setBusy(false)
  }

  const verifyMember = async () => {
    if (busy) return false
    setBusy(true)
    let ok = false
    try {
      setMember(await api('rewards/verify', { phone: form.phone, rewardsId: form.rewardsId }))
      setError('')
      ok = true
    } catch (e) {
      setMember(null)
      setError(e.message)
    }
    setRedeem(false)
    setBusy(false)
    return ok
  }

  const toReview = async (e) => {
    e.preventDefault()
    if (form.name.trim().length < 2) return setError('Please enter your full name.')
    if (!normalizePhone(form.phone)) return setError('Enter a mobile number like 0300 1234567.')
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError('Please enter a valid email address.')
    if (form.rewardsId.trim() && !member && !(await verifyMember())) return
    setError('')
    setStep(2)
  }

  const confirm = async () => {
    if (busy) return
    if (!accepted) return setError('Please accept the booking and cancellation terms.')
    setBusy(true)
    setError('')
    try {
      const made = await api('bookings', { holdId: hold.id, method, redeem, rewardsId: form.rewardsId.trim(), contact: { name: form.name.trim(), phone: form.phone, email: form.email.trim() } })
      try {
        const tickets = JSON.parse(localStorage.getItem('padelgreens-tickets') || '{}')
        localStorage.setItem('padelgreens-tickets', JSON.stringify({ ...tickets, [made.ref]: made.token }))
      } catch {
        // without storage the confirmation still opens from the link state below
      }
      holdRef.current = null
      setHold(null)
      setHoldId('')
      navigate(`/booking/${made.ref}`, { replace: true, state: { token: made.token } })
    } catch (e) {
      setBusy(false)
      if (e.status === 409 || e.status === 410) return backToTimes(e.message)
      setError(e.message)
    }
  }

  const field = (key) => ({ value: form[key], onChange: (e) => { setForm({ ...form, [key]: e.target.value }); if (key === 'phone' || key === 'rewardsId') { setMember(null); setRedeem(false) } } })

  const primary = step === 0 ? ['Continue', toDetails, !courtId || busy] : step === 1 ? ['Review booking', null, busy] : [busy ? 'Booking…' : 'Confirm booking', confirm, busy]

  return (
    <div className="booking-page">
      <div className="booking-top">
        <div className="wrap">
          <div>
            <span className="eyebrow">Guest booking, no account</span>
            <h1>Book a <em>court</em></h1>
          </div>
          <ol className="stepper">
            {STEPS.map((label, i) => (
              <li key={label} className={i === step ? 'current' : i < step ? 'done' : ''}>
                <span>{i < step ? <Check size={14} strokeWidth={3} /> : i + 1}</span>{label}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="wrap booking-grid">
        <div className="booking-main">
          {hold && (
            <div className="hold" role="status">
              <Timer size={18} /> Your slots are held for <b>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</b>
            </div>
          )}
          {error && <div className="alert" role="alert">{error}</div>}

          <motion.div key={step} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
            {step === 0 && (
              <>
                <div className="block">
                  <h2>Choose a date</h2>
                  <DatePicker dates={dates} value={date} onChange={choose(setDate)} />
                </div>
                <div className="block">
                  <h2>Pick your time</h2>
                  <p className="glance-hint">Tap the box where you want to start, then the last box you want to play.</p>
                  {status === 'loading' && <p className="note">Loading live availability…</p>}
                  {status === 'offline' && <p className="alert glance-note">Online booking is not available right now. Please <a className="textlink" href={waLink('I would like to book a padel court.')} target="_blank" rel="noreferrer">book on WhatsApp</a>.</p>}
                  {status === 'ready' && (
                    <>
                      {!anyFree && <p className="alert glance-note">No free time left on this date. Try another date.</p>}
                      <SlotPicker db={db} date={date} band={band} selected={{ courtId, start, duration, holdId: hold?.id }} onPick={pickCell} onClear={clear} />
                    </>
                  )}
                  {note && <p className="alert glance-note" role="alert">{note}</p>}
                </div>
              </>
            )}

            {step === 1 && (
              <form id="details" className="block form" onSubmit={toReview} noValidate>
                <h2>Your details</h2>
                <label className="wide">Full name<input name="name" autoComplete="name" {...field('name')} /></label>
                <label>WhatsApp number<input name="phone" type="tel" autoComplete="tel" placeholder="0300 1234567" {...field('phone')} /></label>
                <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" {...field('email')} /></label>
                <label className="wide">
                  Rewards ID <small>Optional. Leave blank if you are new and we will create one.</small>
                  <span className="inline">
                    <input name="rewardsId" placeholder="PG-XXXXXX" {...field('rewardsId')} />
                    <button type="button" className="btn btn-outline" onClick={verifyMember} disabled={!form.rewardsId.trim() || busy}>Verify</button>
                  </span>
                </label>
                {member && (
                  <div className="wide verified">
                    <p><Check size={17} /> Verified. You have <b>{balance}</b> {balance === 1 ? 'point' : 'points'}.</p>
                    {canRedeem && <label className="check"><input type="checkbox" checked={redeem} onChange={(e) => setRedeem(e.target.checked)} /> Use {db.settings.pointsTarget} points for one free hour</label>}
                    {!canRedeem && balance >= db.settings.pointsTarget && <p>Free hours can only be used in non-prime time. Pick a daytime or late-night hour to redeem.</p>}
                  </div>
                )}
              </form>
            )}

            {step === 2 && price && (
              <>
                <div className="block review">
                  <h2>Review your details</h2>
                  <dl>
                    <div><dt>Name</dt><dd>{form.name}</dd></div>
                    <div><dt>WhatsApp</dt><dd>{form.phone}</dd></div>
                    <div><dt>Email</dt><dd>{form.email}</dd></div>
                  </dl>
                  <button type="button" className="textlink" onClick={() => setStep(1)}>Edit details</button>
                </div>
                <div className="block">
                  <h2>Payment method</h2>
                  <div className="pay">
                    {PAYMENTS.map(([id, Icon, title, text, disabled]) => (
                      <label key={id} className={`${method === id ? 'on' : ''} ${disabled ? 'off' : ''}`}>
                        <input type="radio" name="method" checked={method === id} disabled={disabled} onChange={() => setMethod(id)} />
                        <Icon size={22} strokeWidth={1.6} />
                        <span><b>{title}</b><small>{text}</small></span>
                      </label>
                    ))}
                  </div>
                  <label className="check terms">
                    <input type="checkbox" checked={accepted} onChange={(e) => { setAccepted(e.target.checked); setError('') }} />
                    <span>I accept the <Link to="/about#policies" target="_blank">booking and cancellation terms</Link>. Free changes up to {db.settings.cutoffHours} hours before play.</span>
                  </label>
                </div>
              </>
            )}
          </motion.div>
          {step > 0 && <button type="button" className="textlink back" onClick={() => (step === 1 ? backToTimes() : setStep(1))}><ArrowLeft size={16} /> {step === 1 ? 'Change time' : 'Back to details'}</button>}
        </div>

        <aside className="summary">
          <div className="summary-head">
            <img src={COURTS[(courtId || 1) - 1].image} alt="" />
            <div>
              <small>Your booking</small>
              <b>{courtId ? `${COURTS[courtId - 1].name}, ${COURTS[courtId - 1].title}` : 'Pick a time'}</b>
            </div>
          </div>
          <div className="summary-body">
            {price ? (
              <>
                <p className="when">{whenLabel(date, start, duration)}</p>
                <ul>
                  {price.items.map((i) => (
                    <li key={i.h}><span>{rangeLabel(i.h, i.hours)}<small>{shortDate(calendarDate(date, i.h))}</small></span><b>{i.free ? <><s>{money(i.price)}</s> Free</> : money(i.price)}</b></li>
                  ))}
                </ul>
                <div className="total"><span>Total</span><motion.b key={price.total} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>{money(price.total)}</motion.b></div>
                <p className="earn">You earn <b>{price.points}</b> reward {price.points === 1 ? 'point' : 'points'} after this game.</p>
              </>
            ) : (
              <p className="empty">Tap your start time and the price appears here.</p>
            )}
            <button key={step} className="btn btn-primary btn-lg btn-block" disabled={primary[2]} {...(step === 1 ? { type: 'submit', form: 'details' } : { type: 'button', onClick: primary[1] })}>
              {primary[0]} <ArrowRight size={18} />
            </button>
          </div>
        </aside>
      </div>

      <div className="booking-bar">
        <div><small>{price ? `${COURTS[courtId - 1].name} · ${rangeLabel(start, duration)}` : 'No time selected'}</small><b>{price ? money(price.total) : money(0)}</b></div>
        <button key={step} className="btn btn-primary" disabled={primary[2]} {...(step === 1 ? { type: 'submit', form: 'details' } : { type: 'button', onClick: primary[1] })}>{primary[0]}</button>
      </div>
    </div>
  )
}
