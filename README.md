# Our Little Space 💌

A private shared site for two: date ideas (with inspo photos), a shared calendar, and a memories photo wall.
Log in with a shared passcode. No accounts needed.

## Features
- **Home**: a 3D floating island (Three.js, vendored in `public/vendor/`) you can drag to spin and pinch to zoom: a road lined with a little garden (flower beds most of the year, a snowman and snowy beds in December), the two of you (tap a place and you walk there), a house (Memories), mailbox (Ideas), clock tower showing the real time (Calendar), a tree swing with Nailong, a little playground beside the swing where a giant Nailong, Punch the monkey (with his orangutan plush) and the pup play (tap the bonfire and they all, small Nailong too, come over to warm up), a house with a backyard hot tub and an AMG GT 63 in the garage, a beach with a rowing boat, a night market, a ferris wheel and an outdoor cinema that plays your album photos (tap any of them and you two go there), and a hot-air balloon. The sky and lights follow the time of day. Devices that can't run 3D get the illustrated 2.5D version instead.
- **Love notes**: leave little letters for each other (the 💌 button, or the pink postbox on the island). Unread notes show a badge, a wiggling envelope and a floating letter on the postbox.
- **The island grows**: a tulip for every date you've done, a little tree for every album, and a new surprise every 100 days together (bench, pond, butterflies/fireflies, picnic blanket, flower arch, garden swing).
- **More islands**: tap **🎈 Take a ride** to fly the balloon to *Memory Lane* (your albums on easels around a heart fountain) or the *Travel island* (a spinning globe with a pin for every album you've tagged with a place — set it under *Edit album → Where was this?*). The place list is built in (`public/places.js`), so nothing is sent to a map service. World outlines: Natural Earth via world-atlas, public domain.
- **Seasons & special days**: snow, fairy lights, Santa hats and gifts in December; fireworks at New Year; lanterns for Lunar New Year; floating hearts on Valentine's Day and your anniversary; confetti, balloons and a party hat on birthdays (set them in Settings). It fills the whole screen, with the "Day N together" counter in the sky (tap it to switch to weeks, months or hours) and anniversary banners.
- **Ideas**: category, cost ($–$$$), link, notes, photo, favourites, filters, and a 🎲 "Surprise me" picker.
  Ideas move Wishlist → Planned (when you put one on the calendar) → Done (when you add photos or tap "We did it").
- **Calendar**: month view and an upcoming list. Tap a day to see it, double-click a day (desktop) to add a plan.
  It also has a private feed link (tap your initial, top right) you can subscribe to in your iPhone or Google calendar.
- **Memories**: albums, one per date (e.g. "Our first date"). Open an album to see its photos, add more anytime (up to 30 per upload), pick a cover with ★. Photos are shrunk on the phone first, so uploads are fast.
- Refreshes every 20 s, so you see each other's updates.
- **Daily check**: a card on the home screen asks the first person in `NAMES` about sunblock and the second about 2L of water. It starts fresh every day, each ticks their own, and the other can see it and tap Remind (shown when the site is open).
- **Period tracker** (the 🌸 button): log periods, flow, feelings and private notes, and see when the next one is likely.
  It belongs to one person: the second name in `NAMES`, or `TRACKER_NAME` if set. Only they can edit it. It is private until they choose to share the basics or almost everything; written notes are never shared, and nothing goes into the calendar feed.
  The site has one shared passcode, so this keeps things out of sight rather than locked away. Dates are estimates, not birth control or medical advice.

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
