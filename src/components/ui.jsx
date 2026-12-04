import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { X } from 'lucide-react'

export function Reveal({ children, delay = 0, className = '', as = 'div' }) {
  const Tag = motion[as]
  return (
    <Tag className={className} initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ delay, duration: 0.7 }}>
      {children}
    </Tag>
  )
}

export function SectionTitle({ eyebrow, title, accent, children, center }) {
  return (
    <Reveal className={`title ${center ? 'center' : ''}`}>
      <span className="eyebrow">{eyebrow}</span>
      <h2>{title} {accent && <em>{accent}</em>}</h2>
      {children && <p>{children}</p>}
    </Reveal>
  )
}

export function PageHeader({ image, eyebrow, title, accent, text }) {
  return (
    <section className="page-header">
      <motion.img src={image} alt="" initial={{ scale: 1.12 }} animate={{ scale: 1 }} transition={{ duration: 1.8 }} />
      <div className="wrap">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
          <span className="eyebrow light">{eyebrow}</span>
          <h1>{title} <em>{accent}</em></h1>
          <p>{text}</p>
        </motion.div>
      </div>
    </section>
  )
}

export function Segmented({ id, value, options, onChange, label }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={value === v} onClick={() => onChange(v)}>
          {value === v && <motion.span layoutId={id} className="segmented-bg" transition={{ type: 'spring', bounce: 0.15, duration: 0.45 }} />}
          <b>{text}</b>
        </button>
      ))}
    </div>
  )
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal()
  }, [])
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="modal-head">
        <h3>{title}</h3>
        <button type="button" onClick={() => ref.current.close()} aria-label="Close"><X size={20} /></button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  )
}

export const STATUS = {
  pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', noshow: 'No-show', blocked: 'Maintenance', held: 'Held',
  unpaid: 'Unpaid', partial: 'Part paid', paid: 'Paid', failed: 'Failed', refunded: 'Refunded',
}
export const METHODS = { reception: 'Pay at reception', bank: 'Bank transfer', online: 'Online payment' }

export const Badge = ({ value }) => <span className={`badge badge-${value}`}>{STATUS[value]}</span>
