// All club times are Pakistan time (UTC+5, no daylight saving), whatever the visitor's device uses
const PKT = 5 * 3600e3
const DAY = 864e5

const keyOfUtc = (ms) => new Date(ms).toISOString().slice(0, 10)
const midnight = (key) => Date.parse(`${key}T00:00:00Z`)

// The club closes at 3 AM, so 1 AM still belongs to the previous day's session
export const businessToday = () => keyOfUtc(Date.now() + PKT - 3 * 3600e3)
export const addDays = (key, n) => keyOfUtc(midnight(key) + n * DAY)
export const slotMs = (key, hour) => midnight(key) + hour * 3600e3 - PKT
export const fmt = (key, options) => new Date(midnight(key)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options })
export const shortDate = (key) => fmt(key, { weekday: 'short', day: 'numeric', month: 'short' })
export const longDate = (key) => fmt(key, { weekday: 'long', day: 'numeric', month: 'long' })
export const hourLabel = (h) => `${Math.floor(h) % 12 || 12}${h % 1 ? ':30' : ''} ${h % 24 < 12 ? 'AM' : 'PM'}`
// always with minutes, so the boxes line up: 6:00 PM, 6:30 PM
export const clockLabel = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? '30' : '00'} ${h % 24 < 12 ? 'AM' : 'PM'}`
export const durationLabel = (hours) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`
export const rangeLabel = (start, duration) => `${hourLabel(start)} – ${hourLabel(start + duration)}`

// Slots after midnight are shown with the real calendar date
export const calendarDate = (key, hour) => (hour >= 24 ? addDays(key, 1) : key)
export const whenLabel = (key, start, duration) => `${shortDate(calendarDate(key, start))}, ${rangeLabel(start, duration)}`

const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')

export function calendarFile({ ref, date, start, duration, court }) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Padel Greens//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${ref}@padelgreens`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(slotMs(date, start))}`,
    `DTEND:${stamp(slotMs(date, start + duration))}`,
    `SUMMARY:Padel at Padel Greens (${court})`,
    'LOCATION:The Green Country Club\\, Media Town\\, Islamabad',
    `DESCRIPTION:Booking reference ${ref}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }))
}
