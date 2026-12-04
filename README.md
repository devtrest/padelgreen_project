# Padel Greens, The Green Country Club

Website, guest booking and staff panel for two padel courts and a café in Media Town, Islamabad.
Built with React, Vite, React Router, Motion and Lucide icons.

## Run

```bash
npm install
npm run dev      # local preview
npm run build    # production build in dist/
```

If Windows PowerShell says that running scripts is disabled, use `npm.cmd run dev`.

## Pages

| Route | Page |
|---|---|
| `/` | Home |
| `/book` | Guest booking: court and time, details, review and payment method |
| `/booking/:ref` | Confirmation with WhatsApp, calendar file, share and directions |
| `/courts-cafe` | Courts, facilities, rates, café and gallery |
| `/my-booking` | Green Rewards, points history, reschedule and cancel |
| `/about` | Contact, map, FAQ and policies |
| `/admin` | Staff panel: dashboard, court calendar, bookings, customers, rewards, reports, settings |

## Where to edit

| What | File |
|---|---|
| Contact details, courts, rates, FAQ, policies | `src/data/content.js` |
| Booking and rewards rules | `src/lib/engine.js` |
| Pakistan time handling | `src/lib/time.js` |
| Colours, fonts and layout | `src/styles/site.css`, `src/styles/admin.css` |
| Logo files | `public/brand/` |
| Photos (credits in `CREDITS.md`) | `public/images/` |

## This is a preview build

All data is stored in the visitor's own browser. A booking made on one phone is not visible on another
device or to staff, and `/admin` has no login. Do not take real bookings until a server is added.

### Still to build

- Shared database with atomic slot reservations and server-side pricing (for example Supabase)
- Staff login, roles and activity history
- One-time code or signed link before showing a customer's records
- WhatsApp Business and email notifications, reminders, delivery logs and retry
- Online payment provider with verified webhooks
- Special-date pricing and photo upload
- Rate limiting, backups and monitoring

### To confirm with the owner

- Real WhatsApp number, Instagram handle and exact map pin
- Cancellation and refund policy (6 hours is a draft)
- Free-hour eligibility (non-prime only is set) and points expiry
- Advance booking window (14 days is set)
- Payment provider and deposit rules
- Court specifications, prices and opening hours
- Real photos of the club (current photos are stock)

## Deploy to Hostinger

The site must sit at the root of a domain or subdomain, not in a subfolder.

**Automatic (every push to `main`):** `.github/workflows/deploy.yml` builds the site and uploads it over FTP.
Create an FTP account in hPanel whose directory is the website's `public_html`, then add the repository secrets
`FTP_SERVER`, `FTP_USERNAME` and `FTP_PASSWORD` (Settings, Secrets and variables, Actions).

**From GitHub (plans that offer a Node.js web app):** in hPanel add a website, choose Node.js web app,
connect this repository and the `main` branch, and use Node.js 22, build command `npm run build` and
output directory `dist`.

**Manual upload (ordinary web hosting):** run `npm install` and `npm run build`, then upload everything
inside `dist/` to `public_html`, including the hidden `.htaccess` file. It keeps page links working on refresh.
