import { useRef } from 'react'
import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { businessToday, fmt } from '../lib/time.js'

export default function DatePicker({ id = 'date-pill', dates, value, onChange }) {
  const strip = useRef(null)
  const scroll = (dir) => strip.current.scrollBy({ left: dir * strip.current.clientWidth * 0.8, behavior: 'smooth' })
  const today = businessToday()

  return (
    <div className="datepicker">
      <div className="datepicker-head">
        <b>{fmt(value, { month: 'long', year: 'numeric' })}</b>
        <div>
          <button type="button" onClick={() => scroll(-1)} aria-label="Earlier dates"><ChevronLeft size={18} /></button>
          <button type="button" onClick={() => scroll(1)} aria-label="Later dates"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="dates" ref={strip}>
        {dates.map((key) => (
          <button type="button" key={key} className="date" aria-pressed={key === value} onClick={() => onChange(key)}>
            {key === value && <motion.span layoutId={id} className="date-bg" transition={{ type: 'spring', bounce: 0.15, duration: 0.45 }} />}
            <small>{key === today ? 'Today' : fmt(key, { weekday: 'short' })}</small>
            <b>{fmt(key, { day: 'numeric' })}</b>
            <small>{fmt(key, { month: 'short' })}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
