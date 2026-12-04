// Invented sample records so the admin panel can be previewed. Never shown unless staff load them.
import { emptyDb, quote } from './engine.js'
import { addDays, businessToday, slotMs } from './time.js'

export function sampleData(current) {
  const db = { ...emptyDb(), settings: current.settings }
  const people = ['Sample Player A', 'Sample Player B', 'Sample Player C', 'Sample Player D', 'Sample Player E']
  db.customers = people.map((name, i) => ({ id: `PG-DEMO${i + 2}`, name, phone: `0300000000${i}`, email: `player${i}@example.com` }))
  const today = businessToday()
  const rows = [
    [0, -6, 1, 17, 2], [1, -4, 2, 20, 2], [0, -3, 1, 18, 2], [2, -2, 1, 15, 1], [0, -1, 2, 19, 2],
    [1, 0, 1, 11, 2], [3, 0, 2, 14, 1], [0, 0, 1, 19, 1], [4, 0, 2, 19, 2], [2, 0, 1, 21, 1], [3, 0, 1, 24, 2],
    [1, 1, 1, 18, 2], [4, 1, 2, 20, 1], [2, 3, 2, 17, 2],
  ]
  for (const [who, offset, courtId, start, duration] of rows) {
    const date = addDays(today, offset)
    const { items, total } = quote(db.settings, start, duration)
    const over = slotMs(date, start + duration) < Date.now()
    db.seq += 1
    const method = who % 2 ? 'bank' : 'reception'
    db.bookings.push({
      ref: `PG-BK-${db.seq}`, customerId: db.customers[who].id, name: people[who], date, courtId, start, duration, items, total,
      status: over ? 'completed' : who % 3 === 1 ? 'pending' : 'confirmed',
      source: 'online', payment: { method, status: over ? 'paid' : 'unpaid' }, createdAt: slotMs(date, 11) - 864e5,
    })
  }
  db.seq += 1
  db.bookings.push({ ref: `PG-BL-${db.seq}`, customerId: null, name: 'Net repair', date: today, courtId: 2, start: 17, duration: 1, items: [], total: 0, status: 'blocked', source: 'block', payment: { method: 'reception', status: 'unpaid' }, createdAt: Date.now() })
  return db
}
