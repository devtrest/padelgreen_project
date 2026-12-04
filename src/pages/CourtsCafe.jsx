import { CafeSection, CallBand, CourtsShowcase, Facilities, Rates } from '../components/sections.jsx'
import { PageHeader, Reveal, SectionTitle } from '../components/ui.jsx'

const SHOTS = [
  ['partners', 'Players touching rackets on a green court', 'wide'],
  ['turf-racket', 'Racket and ball on turf', 'tall'],
  ['smash', 'Player jumping for a smash', 'tall'],
  ['net', 'Players meeting at the net', 'wide'],
]

export default function CourtsCafe() {
  return (
    <>
      <PageHeader image="/images/ready.jpg" eyebrow="The Green Country Club" title="Courts" accent="& café" text="Two outdoor courts, floodlit until 3 AM, with the café a few steps away." />
      <CourtsShowcase />
      <Facilities />
      <Rates />
      <CafeSection />
      <section className="section mist">
        <div className="wrap">
          <SectionTitle eyebrow="Gallery" title="On and" accent="off court" />
          <div className="gallery">
            {SHOTS.map(([file, alt, size], i) => (
              <Reveal as="figure" key={file} className={size} delay={i * 0.08}>
                <img src={`/images/${file}.jpg`} alt={alt} loading="lazy" />
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <CallBand />
    </>
  )
}
