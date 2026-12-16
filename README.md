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
| `/admin` | Staff panel: staff login, dashboard, court calendar, bookings, customers, rewards, reports, settings, emails, staff accounts |

## Where to edit

| What | File |
|---|---|
| Contact details, courts, rates, FAQ, policies | `src/data/content.js` |
| Booking and rewards rules | `src/lib/engine.js` |
| Pakistan time handling | `src/lib/time.js` |
| Colours, fonts and layout | `src/styles/site.css`, `src/styles/admin.css` |
| Logo files | `public/brand/` |
| Photos (credits in `CREDITS.md`) | `public/images/` |

## Booking server

Bookings, players, points and staff accounts live in a MySQL database. The API is plain PHP 8 in `public/api/`,
so it is uploaded with the site and runs on ordinary Hostinger hosting. Prices and slot availability are checked
on the server, and the database refuses two bookings for the same court and half hour.

### First-time setup on Hostinger

1. In hPanel open the website, then **Databases**, and create a MySQL database with a user and password.
2. Open `https://padelgreens.pk/api/setup` and enter that database name, user and password, plus the name,
   username and password for the owner's staff login. This creates the tables and closes the setup page.
3. Sign in at `https://padelgreens.pk/admin`. Add the other staff under **Staff**.
4. Emails (optional): under **Emails** enter a Hostinger mailbox address and its password, then send a test.
5. Reminder emails (optional): in hPanel add a cron job that opens
   `https://padelgreens.pk/api/cron?key=CRON_KEY` every 15 minutes. `CRON_KEY` is in the config file below.

The database password is stored on the server in `padelgreens-config.php`, one folder above `public_html`
(or in `api/lib/config.local.php` if that folder is not writable). It is never part of this repository.
`https://padelgreens.pk/api/health` shows whether the server is set up.

### Roles

| Role | Can do |
|---|---|
| Owner | Everything, including staff accounts, email settings and backups |
| Manager | Bookings, payments, points adjustments, prices, reports, activity |
| Reception | Bookings, walk-ins, maintenance blocks and payments |

### Backups

The owner can download bookings and players under **My account**. Hostinger's own database backups should stay on as well.

### Local development

The website on `npm run dev` sends `/api` to a PHP server on port 8080. With PHP and MySQL installed:

```bash
php -S 127.0.0.1:8080 -t public public/api/index.php
```

### Not included yet

- Online payments (needs a JazzCash, Easypaisa or card merchant account)
- Automatic WhatsApp messages (needs a WhatsApp Business API account)
- Special-date pricing and photo upload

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
It needs the repository secrets `FTP_SERVER`, `FTP_USERNAME` and `FTP_PASSWORD` (Settings, Secrets and variables,
Actions), taken from the website's FTP Accounts page in hPanel.

**From GitHub (plans that offer a Node.js web app):** in hPanel add a website, choose Node.js web app,
connect this repository and the `main` branch, and use Node.js 22, build command `npm run build` and
output directory `dist`.

**Manual upload (ordinary web hosting):** run `npm install` and `npm run build`, then upload everything
inside `dist/` to `public_html`, including the hidden `.htaccess` file. It keeps page links working on refresh.
