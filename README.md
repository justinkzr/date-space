# Our Little Space 💌

A private shared site for two: date ideas (with inspo photos), a shared calendar, and a memories photo wall.
Log in with a shared passcode. No accounts needed.

## Features
- **Home**: an illustrated little world: a road lined with your albums as polaroid pins, the two of you (tap a place and you walk there), a house (Memories), mailbox (Ideas), clock tower showing the real time (Calendar), and a balloon or wishing star (Surprise me). The sky follows the time of day. Above it, the "Day N together" counter (tap it to switch to weeks, months or hours), anniversary and milestone banners, a memory of the day (shuffle for another), fresh ideas and quick stats.
- **Ideas**: category, cost ($–$$$), link, notes, photo, favourites, filters, and a 🎲 "Surprise me" picker.
  Ideas move Wishlist → Planned (when you put one on the calendar) → Done (when you add photos or tap "We did it").
- **Calendar**: month view and an upcoming list. Tap a day to see it, double-click a day (desktop) to add a plan.
  It also has a private feed link (tap your initial, top right) you can subscribe to in your iPhone or Google calendar.
- **Memories**: albums, one per date (e.g. "Our first date"). Open an album to see its photos, add more anytime (up to 30 per upload), pick a cover with ★. Photos are shrunk on the phone first, so uploads are fast.
- Refreshes every 20 s, so you see each other's updates.

## Run locally
```bash
npm install
npm run dev          # http://localhost:3000, passcode "test"
```

## Deploy on Railway
1. Push this folder to a new **private** GitHub repo.
2. Railway → New Project → Deploy from GitHub repo → pick it.
3. **Add a Volume** to the service (right-click the service → Attach volume), mount path `/data`.
   Without it, all ideas and photos are wiped on every redeploy.
4. Service → Variables:
   | Variable | Value |
   |---|---|
   | `PASSCODE` | the passcode you'll both use |
   | `SESSION_SECRET` | a long random string (run `openssl rand -hex 32`) |
   | `DATA_DIR` | `/data` |
   | `NAMES` | `Justin,HerName` (the two login buttons) |
   | `SITE_TITLE` | optional, e.g. `Justin & HerName` |
5. Settings → Networking → **Generate Domain**. Send her the link and the passcode.
6. On both phones: open the link → Share → **Add to Home Screen**.

Changing `SESSION_SECRET` logs everyone out and changes the calendar feed link.
