import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { api } from '../lib/api.js'
import { motion } from 'motion/react'
import { CalendarPlus, Check, Navigation, Share2 } from 'lucide-react'
import WhatsAppIcon from '../components/WhatsAppIcon.jsx'
import { Badge, METHODS } from '../components/ui.jsx'
import { CLUB, COURTS, MAP_LINK, money, waLink } from '../data/content.js'
import { calendarFile, whenLabel } from '../lib/time.js'
import { paidHours } from '../lib/engine.js'

export default function Confirmation() {
  const { ref } = useParams()
  const { state } = useLocation()
  const [booking, setBooking] = useState(null)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let token = state?.token
    try {
      token ||= JSON.parse(localStorage.getItem('padelgreens-tickets') || '{}')[ref]
    } catch {
      // no saved tickets on this device
    }
    if (!token) return setProblem('We could not find that reference on this device.')
    api('bookings/view', { ref, token })
      .then((data) => setBooking(data.booking))
      .catch((e) => setProblem(e.status === 404 ? 'We could not find that booking.' : e.message))
  }, [ref, state])
  const ics = useMemo(
    () => booking && calendarFile({ ...booking, court: COURTS[booking.courtId - 1].name }),
    [booking?.ref, booking?.date, booking?.start],
  )

  if (!booking && !problem) return <section className="section"><p className="wrap narrow center note">Loading your booking…</p></section>

  if (!booking)
    return (
      <section className="section">
        <div className="wrap narrow center">
          <h1 className="plain">Booking not found</h1>
          <p>{problem}</p>
          <Link to="/book" className="btn btn-primary">Book a court</Link>
        </div>
      </section>
    )

  const court = COURTS[booking.courtId - 1]
  const when = whenLabel(booking.date, booking.start, booking.duration)
  const message = `Padel Greens booking\nReference: ${booking.ref}${booking.customerId ? `\nRewards ID: ${booking.customerId}` : ''}\nName: ${booking.name}\n${court.name} | ${when} | ${money(booking.total)}\nPayment: ${METHODS[booking.payment.method]}\nPlease confirm my booking.`
  const share = async () => {
    const text = `Padel at Padel Greens: ${court.name}, ${when}. ${CLUB.venue}, Media Town.`
    if (navigator.share) await navigator.share({ text }).catch(() => {})
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }

  return (
    <section className="section cream confirm">
      <div className="wrap narrow">
        <motion.div className="confirm-head" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.2 }}><Check size={34} strokeWidth={3} /></motion.span>
          <h1>Your game is <em>reserved</em></h1>
          <p>Send the details to our WhatsApp desk so the club can confirm your booking.</p>
        </motion.div>

        <motion.div className="ticket" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <div className="ticket-top">
            <img src="/brand/logo.png" alt="Padel Greens" className="logo-day" />
            <img src="/brand/logo-light.png" alt="Padel Greens" className="logo-night" />
            <Badge value={booking.status} />
          </div>
          <div className="ticket-codes">
            <div><small>Booking reference</small><b>{booking.ref}</b></div>
            <div><small>Your permanent Rewards ID</small><b>{booking.customerId || 'Already linked to your number'}</b></div>
          </div>
          <dl>
            <div><dt>Court</dt><dd>{court.name}, {court.title}</dd></div>
            <div><dt>Date and time</dt><dd>{when}</dd></div>
            <div><dt>Player</dt><dd>{booking.name}</dd></div>
            <div><dt>Amount</dt><dd>{money(booking.total)}</dd></div>
            <div><dt>Payment</dt><dd><Badge value={booking.payment.status} /> {METHODS[booking.payment.method]}</dd></div>
          </dl>
          <p>You earn {paidHours(booking.items)} reward point(s) after completing this paid game. Keep your Rewards ID safe.</p>
        </motion.div>

        <div className="confirm-actions">
          <a className="btn btn-primary btn-lg" href={waLink(message)} target="_blank" rel="noreferrer"><WhatsAppIcon size={19} /> Confirm on WhatsApp</a>
          <a className="btn btn-outline" href={ics} download={`${booking.ref}.ics`}><CalendarPlus size={17} /> Add to calendar</a>
          <button className="btn btn-outline" onClick={share}><Share2 size={17} /> Share</button>
          <a className="btn btn-outline" href={MAP_LINK} target="_blank" rel="noreferrer"><Navigation size={17} /> Directions</a>
        </div>
        <p className="confirm-links">
          <Link to="/my-booking" state={{ code: booking.customerId || '' }}>View my booking</Link>
          <Link to="/">Return home</Link>
        </p>
      </div>
    </section>
  )
}
