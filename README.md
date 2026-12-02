# grubly 🎰

**Stop deciding, start eating.** Grubly finds food near you, learns what each person likes (and *when* they like it), and spins up a shortlist of 1–3 places. Then it gets you there with one-tap ordering, reservation links or a call script.

## How it works

Every spin runs a three-stage pipeline that streams live to the slot-machine hero:

| Stage | What it does | Where |
|---|---|---|
| 🔭 **Scout** | Pulls ~40–60 nearby food spots from Google Places (fanned out by type) | `src/lib/places.ts` |
| 👅 **Taste** | Scores every place for everyone eating, using their survey baseline plus learned weights | `src/lib/engine.ts` |
| 🧑‍🍳 **Curate** | Claude picks the final 1–3 with variety, honouring notes/moods/cravings, and writes the pitch | `src/lib/agents.ts` |

A fourth agent, **Memory**, runs after feedback. When someone vetoes with a reason ("only want sweets after 10pm") or leaves a note on a visit, Claude turns it into a durable rule on their profile. The Curator always reads those rules.

### The learning model

Each place becomes sparse features (cuisine, price, vibes like *open late* / *indulgent* / *new to you*, and the place itself). Each profile learns a weight per feature **and per context × feature pair**, where context is time of day, weekday/weekend, dining mode and active moods. Signals:

- **Let's go** +0.7 · **went / rated** up to +1 · **Nope** −0.8 · **passed over** −0.3 · **spun again** −0.15

Time-of-day and mood interactions learn fastest, so "dessert late at night" doesn't leak into lunch. `npx tsx scripts/simulate-learning.ts` shows it learning that pattern offline.

**Together mode** (several profiles picked) scores places for everyone and uses "least misery": one person hating a place sinks it.

### Ordering & reservations

DoorDash, Uber Eats, OpenTable and Resy don't offer public APIs for ordering on a user's behalf, so Grubly deep-links into each app's search for that exact place (with party size and time for OpenTable), links to the place's website and Google Maps page, and offers tap-to-call with a pre-written order/booking script.

### Notifications

Turn them on per device in **Crew → Notifications** (on iPhone, add Grubly to the home screen first; iOS only allows web push for installed apps).

- **"How was it?"**: about an hour after someone taps *Let's go*, everyone who was eating gets a nudge that opens straight to the rating card.
- **Group spins**: when someone starts a remote Together spin, everyone else in it gets "Alex started a group spin, tap to vote", then "It's decided: …".

Nudges are queued in the database and sent by `GET /api/cron/nudges`. Point any cron at it every 5–10 minutes (Vercel Cron on Pro, or a free pinger like cron-job.org) with `Authorization: Bearer $CRON_SECRET`. As a fallback, due nudges are also sent whenever anyone opens the app.

### Remote Together mode

Pick two or more people on the Spin tab and tap **📲 Vote on our phones**. Everyone gets a push and sees the same reels land on their own phone, then votes 👍/👎 on each pick. It locks in automatically when everyone has voted (most yeses, no vetoes). If everything gets vetoed, the host spins a fresh shortlist (already-shown places are excluded) or just picks one. Profiles without their own login are voted for by the host. Every vote also trains that person's taste profile.

### Accounts, crews & friends

- **Accounts:** email + password (10+ characters). Each account has its own taste profile, moods, Tuner settings and home base.
- **Two-factor:** optional, turned on in **You → Security**. Choose how codes arrive: **authenticator app** (TOTP, recommended), **text message** (via Twilio Verify) or **email** (via Resend). Every method also gets 10 one-time recovery codes. Text/email codes expire after 10 minutes, allow 5 guesses and work once.
- **Security:** sessions can be revoked ("Sign out others", password change and password reset all sign out other devices); login, 2FA and reset attempts are rate-limited; 2FA secrets are encrypted at rest with `AUTH_SECRET`.
- **Email:** verification and password-reset links via [Resend](https://resend.com). In local dev without a key they're printed to the server console.
- **Crews:** make as many as you like (date nights, roommates, work lunch…). Each has an invite link; anyone who opens it can sign up and join. Owners can rename, remove people or delete; anyone can leave. If the owner leaves, ownership passes on.
- **Friends:** connect with a friend invite link (joining via a crew link also makes you friends with whoever invited you). Friends can be added to any of your crews, so the same person can be in several.
- **Guests:** people without an account (e.g. a partner on your phone). You own and manage their tastes, and can add them to your crews.
- **Privacy:** you can spin with yourself, your guests, friends and crewmates. Only you can edit your own profile or your guests'; learned notes and insights stay private to whoever manages that profile.

Distances are shown in miles throughout.

## Tabs

- **Spin**: who's eating, delivery/pickup/out, moods, a free-text craving, and the slot machine.
- **Tuner**: default dials (budget, distance, familiar↔new, light↔indulgent, predictable↔chaos, how many options) and a mood builder.
- **Calendar**: every meal, monthly stats, rate visits, log meals you didn't spin for.
- **Taste**: edit survey answers, see what Grubly has learned, manage house rules & memories.
- **People**: crews, friends, guests and invite links.
- **You**: name, email, home base, two-factor, password, other devices, notifications, delete account.

## Running locally

```bash
npm install
cp .env.example .env.local   # optional: add keys
npm run db:push              # creates grubly.db
npm run dev
```

Without keys it runs in **demo mode** (fictional restaurants, engine-only picks).

## Database changes

Locally, `npm run db:push` syncs `grubly.db` straight from `src/db/schema.ts`. For production, after changing the schema run `npm run db:generate -- --name <what-changed>` and commit the new file in `drizzle/`; every Vercel deploy runs `npm run db:migrate` before building, so the live database updates itself.

## Deploying (Vercel + Turso)

1. `turso db create grubly` → set `DATABASE_URL` and `DATABASE_AUTH_TOKEN`; run `npm run db:push` against it.
2. Set `AUTH_SECRET` (required), `APP_URL`, `GOOGLE_PLACES_API_KEY`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY` and `EMAIL_FROM` in Vercel, plus `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID` for text-message codes.
3. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `CRON_SECRET`, and point a cron at `/api/cron/nudges`.
4. Deploy. On iPhone: open the site in Safari → Share → **Add to Home Screen**.

Stack: Next.js 16 (App Router) · Tailwind v4 · Framer Motion · Drizzle + libSQL · Claude API (`claude-opus-5-5`).
