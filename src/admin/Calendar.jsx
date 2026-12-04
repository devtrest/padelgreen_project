import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Segmented, STATUS } from '../components/ui.jsx'
import { COURTS } from '../data/content.js'
import { MIN_DURATION, SLOTS, canBook, slotState } from '../lib/engine.js'
import { addDays, businessToday, hourLabel, longDate, shortDate } from '../lib/time.js'
import { useStore } from '../lib/store.jsx'

export default function Calendar({ open }) {
  const { db } = useStore()
  const [date, setDate] = useState(businessToday)
  const [view, setView] = useState('day')
  const step = view === 'day' ? 1 : 7

  return (
    <>
      <div className="admin-title">
        <div><h1>Court calendar</h1><p>{view === 'day' ? longDate(date) : `${shortDate(date)} to ${shortDate(addDays(date, 6))}`}</p></div>
        <div className="cal-tools">
          <Segmented id="cal-view" label="View" value={view} onChange={setView} options={[['day', 'Day'], ['week', 'Week']]} />
          <button className="icon" onClick={() => setDate(addDays(date, -step))} aria-label="Previous"><ChevronLeft size={18} /></button>
          <button className="btn btn-outline btn-sm" onClick={() => setDate(businessToday())}>Today</button>
          <button className="icon" onClick={() => setDate(addDays(date, step))} aria-label="Next"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="key">
        {['pending', 'confirmed', 'completed', 'noshow', 'blocked', 'held'].map((s) => <span key={s}><i className={`k-${s}`} />{STATUS[s]}</span>)}
      </div>

      {view === 'day' ? (
        <div className="card cal">
          <div className="cal-row cal-head"><span>Time</span>{COURTS.map((c) => <span key={c.id}>{c.name} · {c.title}</span>)}</div>
          {SLOTS.map((h) => (
            <div className="cal-row" key={h}>
              <span>{hourLabel(h)}{h === 24 && <small>{shortDate(addDays(date, 1))}</small>}</span>
              {COURTS.map((c) => {
                const { type, booking } = slotState(db, date, c.id, h, { allowPast: true })
                if (booking)
                  return (
                    <button key={c.id} className={`slot-cell k-${booking.status}`} onClick={() => open({ reference: booking.ref })}>
                      <b>{booking.name}</b><small>{STATUS[booking.status]}{booking.status !== 'blocked' ? ` · ${STATUS[booking.payment.status]}` : ''}</small>
                    </button>
                  )
                if (type === 'held') return <div key={c.id} className="slot-cell k-held"><b>Held</b><small>Customer is checking out</small></div>
                if (!canBook(db, date, c.id, h, MIN_DURATION, { allowPast: true })) return <div key={c.id} className="slot-cell gap" title="Less than one hour free" />
                return <button key={c.id} className="slot-cell free" onClick={() => open({ slot: { date, courtId: c.id, start: h } })}>+ Add</button>
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="week">
          {Array.from({ length: 7 }, (_, i) => addDays(date, i)).map((d) => (
            <button className="card" key={d} onClick={() => { setDate(d); setView('day') }}>
              <b>{shortDate(d)}</b>
              {COURTS.map((c) => (
                <div key={c.id}>
                  <small>{c.name}</small>
                  <span className="strip">{SLOTS.map((h) => <i key={h} className={`k-${slotState(db, d, c.id, h, { allowPast: true }).booking?.status || 'none'}`} />)}</span>
                </div>
              ))}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
