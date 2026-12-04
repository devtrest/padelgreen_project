import { AtSign } from 'lucide-react'
import WhatsAppIcon from '../components/WhatsAppIcon.jsx'
import { Faq, Location } from '../components/sections.jsx'
import { PageHeader, Reveal, SectionTitle } from '../components/ui.jsx'
import { CLUB, POLICIES, waLink } from '../data/content.js'

export default function About() {
  return (
    <>
      <PageHeader image="/images/partners.jpg" eyebrow="Contact and about" title="Come and" accent="play" text="Questions, group games or a booking you need to change: message us." />
      <section className="section">
        <div className="wrap story">
          <div>
            <SectionTitle eyebrow="Our club" title="Islamabad's late-night" accent="padel club" />
            <Reveal>
              <p>Inside {CLUB.venue} in Media Town, {CLUB.name} pairs two panoramic padel courts with a late-night courtside café. It is built for players who want quick booking, good light and unhurried club hospitality.</p>
              <div className="contacts">
                <a href={waLink()} target="_blank" rel="noreferrer"><WhatsAppIcon size={22} brand /><span><small>WhatsApp desk</small>{CLUB.whatsappLabel}</span></a>
                <a href={`https://instagram.com/${CLUB.instagram}`} target="_blank" rel="noreferrer"><AtSign size={22} strokeWidth={1.6} /><span><small>Instagram</small>@{CLUB.instagram}</span></a>
              </div>
            </Reveal>
          </div>
          <Reveal className="story-media" delay={0.12}>
            <img src="/images/net.jpg" alt="Players shaking hands at the net" loading="lazy" />
            <img src="/brand/logo-stacked.png" alt="Padel Greens logo" className="logo-day" />
            <img src="/brand/logo-stacked-light.png" alt="Padel Greens logo" className="logo-night" />
          </Reveal>
        </div>
      </section>
      <Location />
      <section className="section mist" id="faq">
        <div className="wrap split">
          <SectionTitle eyebrow="FAQ" title="Good to" accent="know" />
          <Faq />
        </div>
      </section>
      <section className="section" id="policies">
        <div className="wrap split">
          <SectionTitle eyebrow="Policies" title="Booking" accent="terms">Draft terms, awaiting final approval from the club.</SectionTitle>
          <div className="policies">
            {POLICIES.map(([t, d]) => <Reveal key={t}><h3>{t}</h3><p>{d}</p></Reveal>)}
          </div>
        </div>
      </section>
    </>
  )
}
