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

## Tabs

- **Spin**: who's eating, delivery/pickup/out, moods, a free-text craving, and the slot machine.
- **Tuner**: default dials (budget, distance, familiar↔new, light↔indulgent, predictable↔chaos, how many options) and a mood builder.
- **Calendar**: every meal, monthly stats, rate visits, log meals you didn't spin for.
- **Taste**: edit survey answers, see what Grubly has learned, manage house rules & memories.
- **Crew**: profiles, invite code (others sign up and join your crew), home address, integration status.

## Running locally

```bash
npm install
cp .env.example .env.local   # optional: add keys
npm run db:push              # creates grubly.db
npm run dev
```

Without keys it runs in **demo mode** (fictional restaurants, engine-only picks).

## Deploying (Vercel + Turso)

1. `turso db create grubly` → set `DATABASE_URL` and `DATABASE_AUTH_TOKEN`; run `npm run db:push` against it.
2. Set `AUTH_SECRET`, `GOOGLE_PLACES_API_KEY`, `ANTHROPIC_API_KEY` in Vercel.
3. Deploy. On iPhone: open the site in Safari → Share → **Add to Home Screen**.

Stack: Next.js 16 (App Router) · Tailwind v4 · Framer Motion · Drizzle + libSQL · Claude API (`claude-opus-5-5`).
