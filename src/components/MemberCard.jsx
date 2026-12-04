import { motion } from 'motion/react'
import { Gift } from 'lucide-react'
import PadelIcon from './PadelIcon.jsx'

export default function MemberCard({ name = 'Your name', id = 'PG-XXXXXX', points = 0, target = 8 }) {
  const done = Math.min(points, target)
  const left = target - done
  const earned = Math.floor(points / target)

  return (
    <div className="member">
      <div className="member-top">
        <div>
          <small>Green Rewards</small>
          <b>{name}</b>
          <span>{id}</span>
        </div>
        <img src="/brand/mark-light.png" alt="" className="member-logo" />
      </div>
      <ol className="member-hours" aria-label={`${done} of ${target} paid hours`}>
        {Array.from({ length: target }, (_, i) => {
          const fill = Math.max(0, Math.min(1, done - i))
          const goal = i === target - 1
          return (
            <motion.li key={i} className={`${fill === 1 ? 'on' : fill ? 'part' : ''} ${goal ? 'goal' : ''}`} style={{ '--p': `${fill * 100}%` }} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06, duration: 0.35 }}>
              {fill === 1 ? <PadelIcon size={27} /> : goal ? <Gift size={19} strokeWidth={2} /> : i + 1}
            </motion.li>
          )
        })}
      </ol>
      <div className="member-foot">
        <span><strong>{points}</strong> {left ? `/ ${target} paid hours` : 'points'}</span>
        <span className={left ? '' : 'ready'}>{left ? `${left} to your free hour` : earned > 1 ? `${earned} free hours ready` : 'Free hour ready'}</span>
      </div>
    </div>
  )
}
