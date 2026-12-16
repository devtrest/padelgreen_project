import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react'
import { ArrowRight, CalendarDays, ChevronDown, Clock } from 'lucide-react'
import PadelIcon from './PadelIcon.jsx'
import { COURTS } from '../data/content.js'
import { DURATIONS, bookingDates, startOptions } from '../lib/engine.js'
import { businessToday, durationLabel, hourLabel, shortDate } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

const SLIDES = [
  ['/images/hero-volley.webp', 'Padel player stretching for a volley at the net', '82% 35%', '79%'],
  ['/images/hero-reach.webp', 'Padel player reaching low to return the ball', '82% 40%', '82%'],
  ['/images/hero-glass.webp', 'Padel player lunging to play a ball off the glass', '82% 40%', '82%'],
  ['/images/hero-doubles.webp', 'Four players in a doubles match on a padel court', '84% 55%', '84%'],
]

export default function Hero() {
  const { db, status } = useStore()
  const navigate = useNavigate()
  const dates = useMemo(() => bookingDates(db.settings), [db.settings])
  const [slide, setSlide] = useState(0)
  const [date, setDate] = useState(() => dates.find((d) => startOptions(db, d, 'any', 1).length > 1) || dates[0])
  const [court, setCourt] = useState('any')
  const [duration, setDuration] = useState(1)
  const { scrollY } = useScroll()
  const drift = useTransform(scrollY, [0, 800], [0, 140])

  useEffect(() => {
    const timer = setTimeout(() => setSlide((s) => (s + 1) % SLIDES.length), 6500)
    return () => clearTimeout(timer)
  }, [slide])

  useEffect(() => { new Image().src = SLIDES[(slide + 1) % SLIDES.length][0] }, [slide])

  // the quick chips stay on the hour; every half hour can be picked on the booking page
  const upcoming = startOptions(db, date, court === 'any' ? 'any' : Number(court), duration).filter((o) => duration % 1 || o.start % 1 === 0).slice(0, 5)
  const go = (start) => navigate(`/book?date=${date}&court=${court}&duration=${duration}${start ? `&start=${start}` : ''}`)

  return (
    <section className="hero-block">
      <div className="hero">
        <motion.div className="hero-media" style={{ y: drift }}>
          <AnimatePresence initial={false}>
            <motion.img
              key={slide}
              src={SLIDES[slide][0]}
              alt={SLIDES[slide][1]}
              style={{ objectPosition: SLIDES[slide][2], '--phone-x': SLIDES[slide][3] }}
              initial={{ opacity: 0, scale: 1.05 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ opacity: { duration: 1.2 }, scale: { duration: 7, ease: 'linear' } }}
            />
          </AnimatePresence>
        </motion.div>
        <div className="wrap hero-content">
          <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.12 } } }}>
            {[
              <span className="eyebrow light" key="e">The Green Country Club · Islamabad</span>,
              <h1 key="h">Play Green.<br /><em>Play Better.</em></h1>,
              <p key="p"><span className="wide-only">Two outdoor padel courts under floodlights in Media Town, open every day from 11 in the morning to 3 at night.</span><span className="phone-only">Two floodlit courts in Media Town, open till 3 AM.</span></p>,
              <Link key="l" to="/courts-cafe" className="link-light">See the courts <ArrowRight size={17} /></Link>,
            ].map((child, i) => (
              <motion.div key={i} variants={{ hidden: { opacity: 0, y: 30 }, show: { opacity: 1, y: 0 } }}>{child}</motion.div>
            ))}
          </motion.div>
          <div className="hero-dots">
            {SLIDES.map((s, i) => (
              <button key={s[0]} onClick={() => setSlide(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === slide}>
                {i === slide && <motion.i key={slide} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 6.5, ease: 'linear' }} />}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="wrap">
        <motion.form className="finder" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} onSubmit={(e) => { e.preventDefault(); go() }}>
          <div className="finder-fields">
            <label>
              <i className="finder-icon"><CalendarDays size={19} /></i>
              <span>Date<ChevronDown size={12} /></span>
              <b className="finder-value">{date === businessToday() ? 'Today' : shortDate(date)}</b>
              <select value={date} onChange={(e) => setDate(e.target.value)}>
                {dates.map((d) => <option key={d} value={d}>{d === businessToday() ? `Today, ${shortDate(d)}` : shortDate(d)}</option>)}
              </select>
            </label>
            <label>
              <i className="finder-icon"><PadelIcon size={21} /></i>
              <span>Court<ChevronDown size={12} /></span>
              <b className="finder-value">{court === 'any' ? 'Any court' : `Court ${court}`}</b>
              <select value={court} onChange={(e) => setCourt(e.target.value)}>
                <option value="any">Any available court</option>
                {COURTS.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.title}</option>)}
              </select>
            </label>
            <label>
              <i className="finder-icon"><Clock size={19} /></i>
              <span>Duration<ChevronDown size={12} /></span>
              <b className="finder-value">{durationLabel(duration)}</b>
              <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                {DURATIONS.map((n) => <option key={n} value={n}>{durationLabel(n)}</option>)}
              </select>
            </label>
            <button className="btn btn-primary btn-lg">Find a time <ArrowRight size={18} /></button>
          </div>
          <div className="finder-live">
            <span><i /> Live availability</span>
            {status !== 'ready' ? (
              <em>{status === 'loading' ? 'Checking free times…' : 'Free times are not available right now.'}</em>
            ) : upcoming.length ? (
              <div>{upcoming.map((o) => <button type="button" key={o.start} onClick={() => go(o.start)}>{hourLabel(o.start)}</button>)}</div>
            ) : (
              <em>No free times for this choice. Try another date.</em>
            )}
          </div>
        </motion.form>
      </div>
    </section>
  )
}
