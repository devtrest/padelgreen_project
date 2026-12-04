// Business content in one place. Values marked "owner to confirm" should be checked before launch.
export const CLUB = {
  name: 'Padel Greens',
  venue: 'The Green Country Club',
  area: 'Media Town, Islamabad, Pakistan',
  hours: '11 AM – 3 AM',
  whatsapp: '923001234567', // owner to confirm
  whatsappLabel: '+92 300 1234567',
  instagram: 'padelgreen.isb',
}

const venueQuery = encodeURIComponent('The Green Country Club, Media Town, Islamabad')
// The embed shows the Media Town area until the exact club pin is provided
const areaQuery = encodeURIComponent('Media Town, Rawalpindi, Pakistan')
export const MAP_LINK = `https://www.google.com/maps/search/?api=1&query=${venueQuery}`
export const MAP_EMBED = `https://www.google.com/maps?q=${areaQuery}&z=14&output=embed`
export const waLink = (text) => `https://wa.me/${CLUB.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`

export const OPEN = 11
export const CLOSE = 27 // hours past midnight: 27 = 3 AM

export const DEFAULT_SETTINGS = {
  rates: [
    { id: 'day', label: 'Daytime', time: '11 AM – 6 PM', from: 11, to: 18, price: 3000 },
    { id: 'prime', label: 'Prime floodlit', time: '6 PM – 12 AM', from: 18, to: 24, price: 4000 },
    { id: 'late', label: 'Late night', time: '12 AM – 3 AM', from: 24, to: 27, price: 3000 },
  ],
  holdMinutes: 10,
  windowDays: 14,
  cutoffHours: 6, // free cancel / reschedule window, owner to confirm
  pointsTarget: 8,
  redeemOffPeakOnly: true, // recommended in the requirements, owner to confirm
}

export const COURTS = [
  {
    id: 1,
    name: 'Court 1',
    title: 'Center Panoramic',
    image: '/images/court-panoramic.jpg',
    summary: 'Our show court. Frameless glass on every side, so nothing gets between you and the rally.',
    specs: [
      ['Setting', 'Outdoor'],
      ['Walls', '12 mm tempered panoramic glass'],
      ['Surface', 'Pro Mondo green turf'],
      ['Lighting', 'Anti-glare LED floodlights'],
      ['Courtside', 'Lounge seating'],
    ],
  },
  {
    id: 2,
    name: 'Court 2',
    title: 'Club Match Court',
    image: '/images/court-night.jpg',
    summary: 'Built for long match nights, a few steps from the café terrace.',
    specs: [
      ['Setting', 'Outdoor'],
      ['Walls', 'Acoustic glass'],
      ['Surface', 'Cushioned WPT-spec turf'],
      ['Lighting', 'Anti-glare 400 lux LED'],
      ['Courtside', 'Shaded bench, café terrace access'],
    ],
  },
]

export const FACILITIES = [
  ['surface', 'Professional surface', 'Tournament-spec turf on both courts.'],
  ['light', 'Floodlights', 'Even, anti-glare light until 3 AM.'],
  ['seat', 'Courtside seating', 'Shaded benches and lounge seating.'],
  ['car', 'Gated parking', 'Complimentary parking inside the club.'],
  ['racket', 'Rackets and balls', 'Rental rackets and fresh balls at reception.'],
  ['room', 'Changing area', 'Space to change before and after your game.'],
]

export const FAQ = [
  ['How fast can I book a court?', 'Under a minute. Pick a date, court, start time and duration, add your name, WhatsApp number and email, and confirm. There is no account or password.'],
  ['What is the cancellation and reschedule policy?', 'You can reschedule or cancel free of charge up to 6 hours before your slot, from My Booking or by messaging our WhatsApp desk.'],
  ['Which payment methods are accepted?', 'Pay at reception or by bank transfer (IBFT / Raast). Online payment through JazzCash, Easypaisa and cards will follow once approved.'],
  ['How does Green Rewards work?', 'Every completed, paid court-hour earns one point, and half an hour earns half a point. Eight points unlock one free hour. Your points stay on your permanent Rewards ID.'],
  ['Can I hire a racket?', 'Yes. Rental rackets and fresh balls are available at reception.'],
  ['Is there parking?', 'Yes, complimentary gated parking inside The Green Country Club.'],
]

export const POLICIES = [
  ['Bookings', 'Courts are booked for at least one hour, then in half-hour steps. Half an hour costs half the hourly rate. Selected slots are held for 10 minutes while you complete checkout.'],
  ['Cancellation and rescheduling', 'Free up to 6 hours before the start time. Inside that window, please contact the club.'],
  ['Payments', 'Pay at reception or by bank transfer. The club confirms bank transfers after receiving your receipt.'],
  ['Green Rewards', 'Points are added after a completed and paid game. Cancelled, refunded, no-show and free hours earn no points. Free hours are redeemed in non-prime hours, subject to availability.'],
  ['Your details', 'Your name, WhatsApp number and email are used only to manage your bookings and rewards.'],
]

export const money = (n) => `PKR ${Math.round(n).toLocaleString('en-PK')}`
