// Booking rules as pure functions over one data object, so they can move to a server unchanged.
import { CLOSE, DEFAULT_SETTINGS, OPEN } from '../data/content.js'
import { addDays, businessToday, slotMs } from './time.js'

export const STEP = 0.5 // bookings start and grow in half hours
export const MIN_DURATION = 1
export const DURATIONS = [1, 1.5, 2, 2.5, 3, 3.5, 4]
export const HOURS = Array.from({ length: CLOSE - OPEN }, (_, i) => OPEN + i)
export const SLOTS = Array.from({ length: (CLOSE - OPEN) / STEP }, (_, i) => OPEN + i * STEP)

export const emptyDb = () => ({
  settings: DEFAULT_SETTINGS,
  bookings: [],
  customers: [],
  adjustments: [],
  holds: [],
  seq: 1024,
})

export const rateOf = (settings, h) => settings.rates.find((r) => h >= r.from && h < r.to)
export const priceOf = (settings, h) => rateOf(settings, h).price
export const bookingDates = (settings) => Array.from({ length: settings.windowDays }, (_, i) => addDays(businessToday(), i))
export const slotsOf = (start, duration) => Array.from({ length: duration / STEP }, (_, i) => start + i * STEP)
export const isOffPeak = (settings, h) => priceOf(settings, h) < Math.max(...settings.rates.map((r) => r.price))

// price lines saved before half hours existed have no `hours`, they are one hour each
const hoursIn = (items) => items.reduce((sum, i) => sum + (i.hours ?? 1), 0)
export const paidHours = (items) => hoursIn(items.filter((i) => !i.free))
export const freeHours = (items) => hoursIn(items.filter((i) => i.free))

export function quote(settings, start, duration, redeem = false) {
  const halves = slotsOf(start, duration).map((h) => ({ h, hours: STEP, rate: priceOf(settings, h), free: false }))
  const eligible = halves.filter((i) => !settings.redeemOffPeakOnly || isOffPeak(settings, i.h))
  const canRedeem = eligible.length >= 1 / STEP
  if (redeem && canRedeem) eligible.slice(0, 1 / STEP).forEach((i) => { i.free = true })

  // join half hours into lines of up to one hour, as long as the rate and free flag match
  const lines = []
  for (const half of halves) {
    const last = lines[lines.length - 1]
    if (last && last.hours < 1 && last.rate === half.rate && last.free === half.free) last.hours += half.hours
    else lines.push({ ...half })
  }
  const items = lines.map(({ h, hours, rate, free }) => ({ h, hours, price: rate * hours, free }))
  const total = items.reduce((sum, i) => sum + (i.free ? 0 : i.price), 0)
  return { items, total, canRedeem, points: paidHours(items) }
}

export function slotState(db, date, courtId, h, { holdId, ignoreRef, allowPast } = {}) {
  const booking = db.bookings.find(
    (b) => b.ref !== ignoreRef && b.status !== 'cancelled' && b.date === date && b.courtId === courtId && h >= b.start && h < b.start + b.duration,
  )
  if (booking) return { type: booking.status === 'blocked' ? 'blocked' : 'booked', booking }
  if (db.holds.some((x) => x.id !== holdId && x.expiresAt > Date.now() && x.date === date && x.courtId === courtId && x.hours.includes(h)))
    return { type: 'held' }
  if (!allowPast && slotMs(date, h) <= Date.now()) return { type: 'past' }
  return { type: 'free' }
}

export function canBook(db, date, courtId, start, duration, options) {
  if (duration < MIN_DURATION || duration % STEP || start % STEP || start < OPEN || start + duration > CLOSE) return false
  return slotsOf(start, duration).every((h) => slotState(db, date, courtId, h, options).type === 'free')
}

// courtChoice: 1, 2 or 'any'
export function freeCourt(db, date, courtChoice, start, duration, options) {
  const ids = courtChoice === 'any' ? [1, 2] : [courtChoice]
  return ids.find((id) => canBook(db, date, id, start, duration, options)) ?? null
}

// whole-hour games start on the hour; 1.5, 2.5 and 3.5 hour games can start on the half hour too
export const startsFor = (duration) => (duration % 1 ? SLOTS : HOURS)

export function startOptions(db, date, courtChoice, duration, options) {
  return startsFor(duration).filter((h) => h + duration <= CLOSE)
    .map((start) => ({ start, courtId: freeCourt(db, date, courtChoice, start, duration, options) }))
    .filter((o) => o.courtId)
}

export function normalizePhone(value) {
  const digits = String(value).replace(/\D/g, '').replace(/^0092/, '0').replace(/^92/, '0')
  return /^03\d{9}$/.test(digits) ? digits : null
}

export const findMember = (db, phone, code) => {
  const number = normalizePhone(phone)
  const id = String(code).trim().toUpperCase()
  if (!number || !id) return null
  return (
    db.customers.find((c) => c.phone === number && (c.id === id || db.bookings.some((b) => b.ref === id && b.customerId === c.id))) || null
  )
}

// The ledger is derived from bookings, so cancellations and refunds reverse points automatically
export function ledger(db, customerId) {
  const target = db.settings.pointsTarget
  const rows = []
  for (const b of db.bookings.filter((x) => x.customerId === customerId)) {
    const free = freeHours(b.items)
    const paid = paidHours(b.items)
    if (b.status === 'completed' && b.payment.status === 'paid' && paid > 0)
      rows.push({ id: `${b.ref}-earn`, ref: b.ref, delta: paid, reason: 'Completed paid game', at: slotMs(b.date, b.start + b.duration), by: 'System' })
    if (free && b.status !== 'cancelled')
      rows.push({ id: `${b.ref}-use`, ref: b.ref, delta: -target * free, reason: b.status === 'completed' ? 'Free hour redeemed' : 'Points reserved for free hour', at: b.createdAt, by: 'System' })
  }
  rows.push(...db.adjustments.filter((a) => a.customerId === customerId))
  return rows.sort((a, b) => b.at - a.at)
}

export const balanceOf = (db, customerId) => Math.max(0, ledger(db, customerId).reduce((sum, r) => sum + r.delta, 0))

export const paidAmount = (b) => (b.payment.status === 'paid' ? b.total : b.payment.status === 'partial' ? b.payment.amount || 0 : 0)

const randomCode = (n) => {
  const letters = 'ACDEFGHJKLMNPQRTUVWXY2346789'
  return Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => letters[v % letters.length]).join('')
}

// ---- actions: each one mutates a fresh copy of the data and returns a result ----

export function createHold(db, { date, courtId, start, duration }) {
  db.holds = db.holds.filter((h) => h.expiresAt > Date.now())
  if (!canBook(db, date, courtId, start, duration)) return { error: 'That time was just taken. Please choose another.' }
  const hold = { id: randomCode(10), date, courtId, hours: slotsOf(start, duration), expiresAt: Date.now() + db.settings.holdMinutes * 60e3 }
  db.holds.push(hold)
  return { hold }
}

export function releaseHold(db, id) {
  db.holds = db.holds.filter((h) => h.id !== id && h.expiresAt > Date.now())
}

export function createBooking(db, input) {
  const { date, courtId, start, duration, contact, redeem, method, holdId, source = 'online', status = 'pending' } = input
  if (source === 'online' && !db.holds.some((h) => h.id === holdId && h.expiresAt > Date.now()))
    return { error: 'Your 10 minute hold has expired. Please pick your time again.' }
  if (!canBook(db, date, courtId, start, duration, { holdId, allowPast: source === 'walkin' }))
    return { error: 'That time is no longer available.' }

  const phone = normalizePhone(contact.phone)
  let customer = db.customers.find((c) => c.phone === phone)
  if (redeem && (!customer || balanceOf(db, customer.id) < db.settings.pointsTarget)) return { error: 'Not enough points for a free hour.' }
  if (!customer) {
    let id = `PG-${randomCode(6)}`
    while (db.customers.some((c) => c.id === id)) id = `PG-${randomCode(6)}`
    customer = { id, name: contact.name, phone, email: contact.email || '' }
    db.customers.push(customer)
  }

  const { items, total } = quote(db.settings, start, duration, redeem)
  db.seq += 1
  const booking = {
    ref: `PG-BK-${db.seq}`,
    customerId: customer.id,
    name: contact.name,
    date,
    courtId,
    start,
    duration,
    items,
    total,
    status,
    source,
    payment: { method, status: total === 0 ? 'paid' : 'unpaid' },
    createdAt: Date.now(),
  }
  db.bookings.push(booking)
  if (holdId) releaseHold(db, holdId)
  return { booking, customer }
}

export function blockSlot(db, { date, courtId, start, duration, note }) {
  if (!canBook(db, date, courtId, start, duration, { allowPast: true })) return { error: 'Those hours are not free.' }
  db.seq += 1
  db.bookings.push({ ref: `PG-BL-${db.seq}`, customerId: null, name: note || 'Maintenance', date, courtId, start, duration, items: [], total: 0, status: 'blocked', source: 'block', payment: { method: 'reception', status: 'unpaid' }, createdAt: Date.now() })
  return {}
}

export function updateBooking(db, ref, patch) {
  const b = db.bookings.find((x) => x.ref === ref)
  if (!b) return { error: 'Booking not found.' }
  if (b.status === 'cancelled' && patch.status && patch.status !== 'cancelled' && !canBook(db, b.date, b.courtId, b.start, b.duration, { ignoreRef: ref, allowPast: true }))
    return { error: 'The slot has since been taken, so this booking cannot be restored.' }
  const payment = { ...b.payment, ...patch.payment }
  Object.assign(b, patch, { payment })
  return { booking: b }
}

export function reschedule(db, ref, { date, courtId, start }, { staff = false } = {}) {
  const b = db.bookings.find((x) => x.ref === ref)
  if (!b) return { error: 'Booking not found.' }
  if (!canBook(db, date, courtId, start, b.duration, { ignoreRef: ref, allowPast: staff })) return { error: 'That time is not available.' }
  if (b.status === 'blocked') {
    Object.assign(b, { date, courtId, start })
    return { booking: b }
  }
  const hadFree = b.items.some((i) => i.free)
  const next = quote(db.settings, start, b.duration, hadFree)
  if (hadFree && !next.canRedeem) return { error: 'Your free hour can only be used in non-prime hours.' }
  const alreadyPaid = paidAmount(b)
  Object.assign(b, { date, courtId, start, items: next.items, total: next.total })
  if (alreadyPaid && alreadyPaid < next.total) b.payment = { ...b.payment, status: 'partial', amount: alreadyPaid }
  return { booking: b }
}

export function adjustPoints(db, { customerId, delta, reason, by }) {
  if (!Number.isInteger(delta) || !delta) return { error: 'Enter a whole number of points.' }
  if (!reason || !by) return { error: 'Reason and staff name are required.' }
  if (balanceOf(db, customerId) + delta < 0) return { error: 'The balance cannot go below zero.' }
  db.adjustments.push({ id: randomCode(8), customerId, ref: '—', delta, reason, by, at: Date.now() })
  return {}
}
