import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Car, Clock, Lightbulb, MapPin, Plus, Armchair, DoorOpen, LandPlot, Navigation, Disc3 } from 'lucide-react'
import { CLUB, COURTS, FACILITIES, FAQ, MAP_EMBED, MAP_LINK, money, waLink } from '../data/content.js'
import { useStore } from '../lib/store.jsx'
import WhatsAppIcon from './WhatsAppIcon.jsx'
import MemberCard from './MemberCard.jsx'
import { Reveal, SectionTitle } from './ui.jsx'

export function CourtsShowcase() {
  return (
    <section className="section" id="courts">
      <div className="wrap">
        <SectionTitle eyebrow="The courts" title="Two courts," accent="open air">Both courts share the same hourly rates, so choose the one that suits your game.</SectionTitle>
        {COURTS.map((c) => (
          <article className="court" key={c.id}>
            <Reveal className="court-media">
              <img src={c.image} alt={`${c.name}, ${c.title}`} loading="lazy" />
              <span>0{c.id}</span>
            </Reveal>
            <Reveal className="court-info" delay={0.12}>
              <span className="eyebrow">{c.name}</span>
              <h3>{c.title}</h3>
              <p>{c.summary}</p>
              <dl>
                {c.specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
              <Link to={`/book?court=${c.id}`} className="btn btn-primary">Book {c.name} <ArrowRight size={17} /></Link>
            </Reveal>
          </article>
        ))}
      </div>
    </section>
  )
}

const ICONS = { surface: LandPlot, light: Lightbulb, seat: Armchair, car: Car, racket: Disc3, room: DoorOpen }

export function Facilities() {
  return (
    <section className="section mist">
      <div className="wrap">
        <SectionTitle eyebrow="At the club" title="Everything around" accent="the game" />
        <div className="facilities">
          {FACILITIES.map(([icon, title, text], i) => {
            const Icon = ICONS[icon]
            return (
              <Reveal key={title} delay={(i % 3) * 0.08} className="facility">
                <Icon size={26} strokeWidth={1.5} />
                <h3>{title}</h3>
                <p>{text}</p>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function Rates() {
  const { db } = useStore()
  return (
    <section className="section dark" id="rates">
      <div className="wrap rates">
        <div>
          <SectionTitle eyebrow="Court rates" title="Priced by the hour," accent="per court">
            Up to four players. Book at least one hour, then add half hours. Each hour is priced on its own, so 5 PM to 7 PM is one daytime hour plus one prime hour: {money(db.settings.rates[0].price + db.settings.rates[1].price)}.
          </SectionTitle>
          <Link to="/book" className="btn btn-light">Check availability <ArrowRight size={17} /></Link>
        </div>
        <Reveal className="rate-table" delay={0.1}>
          <div className="rate-row head"><span>Session</span><span>Per hour</span><span>Per player of four</span></div>
          {db.settings.rates.map((r) => (
            <Link to={`/book?band=${r.id}`} className="rate-row" key={r.id}>
              <span><b>{r.label}</b><small>{r.time}</small></span>
              <strong>{money(r.price)}</strong>
              <span>{money(r.price / 4)}</span>
            </Link>
          ))}
          <p>Both courts, every day. Times are Pakistan Standard Time.</p>
        </Reveal>
      </div>
    </section>
  )
}

const STEPS = [
  ['Book as a guest', 'Your permanent Rewards ID is created with your first confirmed booking.'],
  ['Play and pay', 'Each completed, paid court-hour adds one point, half an hour adds half.'],
  ['Take the free hour', 'Eight points unlock one hour on us, in non-prime time.'],
]

export function RewardsSection() {
  return (
    <section className="section cream">
      <div className="wrap rewards">
        <div>
          <SectionTitle eyebrow="Green Rewards" title="Play eight hours," accent="the ninth is ours" />
          <ol className="steps">
            {STEPS.map(([t, d], i) => (
              <Reveal as="li" key={t} delay={i * 0.1}>
                <span>{i + 1}</span>
                <div><h3>{t}</h3><p>{d}</p></div>
              </Reveal>
            ))}
          </ol>
          <Link to="/my-booking" className="btn btn-primary">Check my points <ArrowRight size={17} /></Link>
        </div>
        <Reveal delay={0.15} className="rewards-visual">
          <img src="/images/turf-racket.jpg" alt="Padel racket and ball on green turf" loading="lazy" />
          <MemberCard name="Sample member" id="PG-8K4M2X" points={6} />
        </Reveal>
      </div>
    </section>
  )
}

const CAFE = [
  ['matcha', 'Iced matcha latte in hand', 'Coffee and matcha', 'Hot or iced, for a lift before your first serve.'],
  ['cooler', 'Tall glass of mint cooler with crushed ice', 'Chilled coolers', 'Fresh mint drinks to cool down between games.'],
  ['sandwich', 'Club sandwich with fries', 'Fresh bites', 'Sandwiches and plates to share after the match.'],
]

export function CafeSection() {
  return (
    <section className="section" id="cafe">
      <div className="wrap">
        <div className="cafe-head">
          <SectionTitle eyebrow="Courtside café" title="Refuel between" accent="rallies" />
          <Reveal delay={0.1}>
            <p>Good coffee, chilled drinks and fresh food, just a few steps from the courts. Come early, stay late, and make an evening of it.</p>
            <span className="cafe-hours"><Clock size={16} /> Open daily, {CLUB.hours}</span>
          </Reveal>
        </div>
        <div className="cafe-cards">
          {CAFE.map(([file, alt, title, text], i) => (
            <Reveal as="article" key={file} delay={i * 0.1}>
              <figure><img src={`/images/${file}.jpg`} alt={alt} loading="lazy" /></figure>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

export function CallBand() {
  return (
    <section className="band">
      <img src="/images/night.jpg" alt="" loading="lazy" />
      <Reveal className="wrap">
        <h2>Bring your four.<br /><em>We'll keep the lights on.</em></h2>
        <Link to="/book" className="btn btn-light btn-lg">Book a court <ArrowRight size={18} /></Link>
      </Reveal>
    </section>
  )
}

export function Location() {
  return (
    <section className="section" id="location">
      <div className="wrap location">
        <div>
          <SectionTitle eyebrow="Find us" title={CLUB.venue} />
          <ul>
            <li><MapPin size={20} /><div><small>Address</small>{CLUB.area}</div></li>
            <li><Clock size={20} /><div><small>Hours</small>Every day, {CLUB.hours}</div></li>
            <li><Car size={20} /><div><small>Parking</small>Complimentary, gated</div></li>
          </ul>
          <div className="actions">
            <a className="btn btn-primary" href={MAP_LINK} target="_blank" rel="noreferrer"><Navigation size={17} /> Get directions</a>
            <a className="btn btn-outline" href={waLink()} target="_blank" rel="noreferrer"><WhatsAppIcon size={18} brand /> WhatsApp us</a>
          </div>
        </div>
        <Reveal className="map">
          <iframe title="Map of Media Town, Islamabad" src={MAP_EMBED} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        </Reveal>
      </div>
    </section>
  )
}

export function Faq({ items = FAQ }) {
  const [open, setOpen] = useState(0)
  return (
    <div className="faq">
      {items.map(([q, a], i) => (
        <div key={q} className={open === i ? 'open' : ''}>
          <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>{q}<Plus size={20} /></button>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}>
                <p>{a}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  )
}
