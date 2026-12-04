import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, CalendarCheck, CalendarClock, Clock, Gift, LogOut, Minus, Phone, Plus, ShieldCheck, Ticket, Timer, Wallet, XCircle } from 'lucide-react'
import WhatsAppIcon from '../components/WhatsAppIcon.jsx'
import DatePicker from '../components/DatePicker.jsx'
import MemberCard from '../components/MemberCard.jsx'
import { Badge, METHODS, Modal, Segmented } from '../components/ui.jsx'
import { COURTS, money, waLink } from '../data/content.js'
import { balanceOf, bookingDates, findMember, ledger, reschedule, startOptions, updateBooking } from '../lib/engine.js'
import { calendarDate, fmt, rangeLabel, slotMs, whenLabel } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

const SESSION = 'padelgreens-member'

function Reschedule({ booking, onClose }) {
  const { db, run } = useStore()
  const dates = useMemo(() => bookingDates(db.settings), [db.settings])
  const [date, setDate] = useState(dates.includes(booking.date) ? booking.date : dates[0])
  const [court, setCourt] = useState(booking.courtId)
  const [start, setStart] = useState(null)
  const [error, setError] = useState('')
  const options = startOptions(db, date, court, booking.duration, { ignoreRef: booking.ref })

  const save = () => {
    const result = run((d) => reschedule(d, booking.ref, { date, courtId: court, start }))
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal title={`Reschedule ${booking.ref}`} onClose={onClose}>
      <DatePicker id="resched-date" dates={dates} value={date} onChange={(v) => { setDate(v); setStart(null) }} />
      <Segmented id="resched-court" label="Court" value={court} onChange={(v) => { setCourt(v); setStart(null) }} options={[[1, 'Court 1'], [2, 'Court 2']]} />
      <div className="times compact">
        {options.map((o) => (
          <button type="button" key={o.start} className="time" aria-pressed={start === o.start} onClick={() => setStart(o.start)}>
            <b>{rangeLabel(o.start, booking.duration)}</b>
          </button>
        ))}
        {!options.length && <p className="none">No free times on this day.</p>}
      </div>
      {error && <div className="alert">{error}</div>}
      <p className="note">The price is recalculated for the new hours.</p>
      <button className="btn btn-primary btn-block" disabled={!start} onClick={save}>Move booking</button>
    </Modal>
  )
}

export default function MyBooking() {
  const { db, run } = useStore()
  const { state } = useLocation()
  const [memberId, setMemberId] = useState(() => {
    const fromConfirmation = state && findMember(db, state.phone || '', state.code || '')
    if (fromConfirmation) sessionStorage.setItem(SESSION, fromConfirmation.id)
    return fromConfirmation?.id || sessionStorage.getItem(SESSION)
  })
  const [form, setForm] = useState({ phone: '', code: '' })
  const [error, setError] = useState('')
  const [moving, setMoving] = useState(null)
  const [cancelling, setCancelling] = useState(null)
  const member = db.customers.find((c) => c.id === memberId)

  const submit = (e) => {
    e.preventDefault()
    const found = findMember(db, form.phone, form.code)
    if (!found) return setError('No match. Check the WhatsApp number and the Rewards ID or booking reference.')
    sessionStorage.setItem(SESSION, found.id)
    setError('')
    setMemberId(found.id)
  }

  if (!member)
    return (
      <section className="lookup-page">
        <div className="lookup-photo">
          <img src="/images/net.jpg" alt="Players meeting at the net" />
          <div><h2>Your games and your points, <em>in one place.</em></h2></div>
        </div>
        <motion.div className="lookup-panel" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}>
          <span className="eyebrow">Green Rewards and My Booking</span>
          <h1>Find your <em>pass</em></h1>
          <p>Enter your WhatsApp number with your Rewards ID or a booking reference.</p>
          <form className="form" onSubmit={submit}>
            <label className="wide">WhatsApp number<span className="field"><Phone size={18} /><input type="tel" placeholder="0300 1234567" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></span></label>
            <label className="wide">Rewards ID or booking reference<span className="field"><Ticket size={18} /><input placeholder="PG-XXXXXX or PG-BK-1025" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></span></label>
            {error && <div className="alert wide" role="alert">{error}</div>}
            <button className="btn btn-primary btn-lg wide">Show my bookings <ArrowRight size={18} /></button>
          </form>
          <div className="perks">
            <div><b>1</b><small>point for every paid hour</small></div>
            <div><b>{db.settings.pointsTarget}</b><small>points make one free hour</small></div>
            <div><b>0</b><small>passwords to remember</small></div>
          </div>
          <p className="secure"><ShieldCheck size={17} /> One-time code verification will be added with the booking server.</p>
          <p>New here? <Link to="/book" className="textlink">Make your first booking</Link></p>
        </motion.div>
      </section>
    )

  const mine = db.bookings.filter((b) => b.customerId === member.id).sort((a, b) => slotMs(b.date, b.start) - slotMs(a.date, a.start))
  const upcoming = mine.filter((b) => ['pending', 'confirmed'].includes(b.status) && slotMs(b.date, b.start + b.duration) > Date.now()).reverse()
  const past = mine.filter((b) => !upcoming.includes(b))
  const points = balanceOf(db, member.id)
  const history = ledger(db, member.id)
  const target = db.settings.pointsTarget
  const played = mine.filter((b) => b.status === 'completed').reduce((sum, b) => sum + b.duration, 0)
  const freeReady = Math.floor(points / target)
  const toGo = target - points
  const initials = member.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  const STATS = [
    [Gift, points, 'Reward points'],
    [Timer, played, 'Hours played'],
    [Ticket, freeReady, 'Free hours ready'],
    [CalendarCheck, upcoming.length, 'Upcoming games'],
  ]
  const changeable = (b) => slotMs(b.date, b.start) - Date.now() >= db.settings.cutoffHours * 3600e3

  return (
    <section className="section cream account">
      <div className="wrap">
        <div className="account-head">
          <div className="profile">
            <span className="avatar">{initials}</span>
            <div>
              <span className="eyebrow">Welcome back</span>
              <h1>{member.name}</h1>
              <small>Rewards ID {member.id}</small>
            </div>
          </div>
          <button className="btn btn-outline" onClick={() => { sessionStorage.removeItem(SESSION); setMemberId(null) }}><LogOut size={17} /> Close</button>
        </div>

        <div className="stats">
          {STATS.map(([Icon, value, label], i) => (
            <motion.div key={label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
              <span><Icon size={21} strokeWidth={1.8} /></span>
              <p><b>{value}</b><small>{label}</small></p>
            </motion.div>
          ))}
        </div>

        <div className="account-grid">
          <div>
            <MemberCard name={member.name} id={member.id} points={points} target={db.settings.pointsTarget} />
            <div className={`next-reward ${freeReady ? 'ready' : ''}`}>
              <span><Gift size={22} strokeWidth={1.8} /></span>
              <div>
                <b>{freeReady ? 'Your free hour is waiting' : `${toGo} more paid ${toGo === 1 ? 'hour' : 'hours'} to go`}</b>
                <small>{freeReady ? 'Use it on any daytime or late-night slot.' : 'Your next free court hour is getting closer.'}</small>
              </div>
              <Link to={freeReady ? '/book?band=day' : '/book'} className={`btn btn-block ${freeReady ? 'btn-primary' : 'btn-outline'}`}>{freeReady ? 'Redeem your free hour' : 'Book a court'} <ArrowRight size={16} /></Link>
            </div>
            <div className="panel">
              <h3>Points history</h3>
              {history.length ? (
                <ul className="history">
                  {history.map((r) => (
                    <li key={r.id}>
                      <i className={r.delta > 0 ? 'up' : 'down'}>{r.delta > 0 ? <Plus size={15} strokeWidth={2.6} /> : <Minus size={15} strokeWidth={2.6} />}</i>
                      <div><b>{r.reason}</b><small>{r.ref} · {new Date(r.at).toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short' })}</small></div>
                      <span className={r.delta > 0 ? 'plus' : 'minus'}>{r.delta > 0 ? '+' : ''}{r.delta}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="note">Points appear after your first completed, paid game.</p>}
            </div>
          </div>

          <div>
            <h2>Upcoming</h2>
            {!upcoming.length && <div className="panel empty-panel"><span><CalendarCheck size={26} strokeWidth={1.6} /></span><p>No upcoming games. The courts are open until 3 AM.</p><Link to="/book" className="btn btn-primary">Book a court</Link></div>}
            {upcoming.map((b) => (
              <article className="game" key={b.ref}>
                <div className="game-date"><small>{fmt(calendarDate(b.date, b.start), { weekday: 'short' })}</small><b>{fmt(calendarDate(b.date, b.start), { day: 'numeric' })}</b><span>{fmt(calendarDate(b.date, b.start), { month: 'short' })}</span></div>
                <div className="game-info">
                  <h3>{COURTS[b.courtId - 1].name}, {COURTS[b.courtId - 1].title} <Badge value={b.status} /></h3>
                  <p className="chips">
                    <span><Clock size={14} /> {rangeLabel(b.start, b.duration)}</span>
                    <span><Wallet size={14} /> {money(b.total)}</span>
                  </p>
                  <small>{b.ref} · {METHODS[b.payment.method]}</small>
                </div>
                <div className="game-actions">
                  {changeable(b) ? (
                    <>
                      <button className="btn btn-outline btn-sm" onClick={() => setMoving(b)}><CalendarClock size={15} /> Reschedule</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setCancelling(b)}><XCircle size={15} /> Cancel</button>
                    </>
                  ) : (
                    <a className="btn btn-outline btn-sm" target="_blank" rel="noreferrer" href={waLink(`I need help with booking ${b.ref}.`)}><WhatsAppIcon size={16} brand /> Contact club</a>
                  )}
                </div>
              </article>
            ))}

            {past.length > 0 && (
              <>
                <h2>Past and cancelled</h2>
                <ul className="past-list">
                  {past.map((b) => (
                    <li key={b.ref}>
                      <i>{fmt(b.date, { day: 'numeric' })}<small>{fmt(b.date, { month: 'short' })}</small></i>
                      <div><b>{COURTS[b.courtId - 1].name} · {whenLabel(b.date, b.start, b.duration)}</b><small>{b.ref} · {money(b.total)}</small></div>
                      <Badge value={b.status} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </div>

      {moving && <Reschedule booking={moving} onClose={() => setMoving(null)} />}
      {cancelling && (
        <Modal title="Cancel this booking?" onClose={() => setCancelling(null)}>
          <p>{COURTS[cancelling.courtId - 1].name}, {whenLabel(cancelling.date, cancelling.start, cancelling.duration)}. The slot will be released for other players.</p>
          <button className="btn btn-danger btn-block" onClick={() => { run((d) => updateBooking(d, cancelling.ref, { status: 'cancelled' })); setCancelling(null) }}>Yes, cancel booking</button>
        </Modal>
      )}
    </section>
  )
}
