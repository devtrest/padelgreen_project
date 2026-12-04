import Hero from '../components/Hero.jsx'
import { CafeSection, CallBand, CourtsShowcase, Facilities, Location, Rates, RewardsSection } from '../components/sections.jsx'
import { Reveal } from '../components/ui.jsx'

const FACTS = [
  ['2', 'outdoor courts'],
  ['16', 'playing hours a day'],
  ['3 AM', 'last games finish'],
  ['No', 'sign-up needed'],
]

export default function Home() {
  return (
    <>
      <Hero />
      <div className="wrap">
        <Reveal className="facts">
          {FACTS.map(([n, label]) => <div key={label}><b>{n}</b><span>{label}</span></div>)}
        </Reveal>
      </div>
      <CourtsShowcase />
      <Rates />
      <RewardsSection />
      <CafeSection />
      <Facilities />
      <Location />
      <CallBand />
    </>
  )
}
