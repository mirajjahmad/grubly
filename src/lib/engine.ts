// The "Taste" agent: a contextual preference model.
//
// Each place is turned into sparse features (cuisine, price, vibes, the place itself).
// Each profile learns a weight per feature AND per (context × feature) pair, where
// context = time bucket, weekday/weekend, active moods and dining mode. That is what
// lets Grubly learn things like "dessert spots, but only late at night when in a
// certain mood" without anyone writing that rule down.

import { CUISINE_BY_KEY } from "./cuisines";
import { parseCraving } from "./cravings";
import { DEFAULT_PLACE_KINDS } from "./place-kinds";
import type { Baseline, Dials, DiningMode, Mood, Place, Profile, TimeBucket, Visit, Weights } from "./types";

export function timeBucket(hour: number): TimeBucket {
  if (hour >= 5 && hour < 10) return "breakfast";
  if (hour >= 10 && hour < 14) return "lunch";
  if (hour >= 14 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "dinner";
  return "late";
}

export const BUCKET_LABEL: Record<TimeBucket, string> = {
  breakfast: "🌅 Morning",
  lunch: "☀️ Lunch",
  afternoon: "🌤️ Afternoon",
  dinner: "🌆 Dinner",
  late: "🌙 Late night",
};

export interface EngineContext {
  bucket: TimeBucket;
  weekend: boolean;
  moodIds: string[];
  mode: DiningMode;
}

export function contextKeys(ctx: EngineContext): string[] {
  return [`t:${ctx.bucket}`, ctx.weekend ? "d:weekend" : "d:weekday", `mode:${ctx.mode}`, ...ctx.moodIds.map((m) => `m:${m}`)];
}

export function lightness(p: Place): number {
  const vals = p.cuisines.map((c) => CUISINE_BY_KEY[c]?.light ?? 0);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}

export function placeFeatures(p: Place, distanceKm: number, visitCount: number): Record<string, number> {
  const f: Record<string, number> = { [`place:${p.id}`]: 1 };
  for (const c of p.cuisines) f[`c:${c}`] = 1;
  if (p.priceLevel) f[`price:${p.priceLevel}`] = 1;
  if (p.cuisines.includes("dessert") || (p.servesDessert && p.cuisines.length === 0)) f["vibe:dessert"] = 1;
  if (p.closesLate) f["vibe:late"] = 1;
  const l = lightness(p);
  if (l > 0.3) f["vibe:light"] = 1;
  if (l < -0.3) f["vibe:indulgent"] = 1;
  if (p.cuisines.some((c) => ["fast_food", "sandwich", "burger", "chicken"].includes(c)) || p.priceLevel === 1) f["vibe:fast"] = 1;
  if (p.reservable || (p.priceLevel ?? 0) >= 3) f["vibe:sitdown"] = 1;
  if ((p.rating ?? 0) >= 4.6 && (p.ratingCount ?? 0) >= 50) f["vibe:toprated"] = 1;
  if (distanceKm < 1.5) f["vibe:close"] = 1;
  if (visitCount === 0) f["vibe:new"] = 1;
  if (visitCount >= 2) f["vibe:regular"] = 1;
  return f;
}

function baselinePrior(feature: string, b: Baseline): number {
  if (feature.startsWith("c:")) {
    const c = feature.slice(2);
    if (b.loves.includes(c)) return 2;
    if (b.likes.includes(c)) return 1;
    if (b.dislikes.includes(c)) return -3;
    return 0;
  }
  if (feature.startsWith("price:")) {
    const n = Number(feature.slice(6));
    return n < b.priceMin || n > b.priceMax ? -1.2 : 0.2;
  }
  if (feature === "vibe:new") return (b.adventurousness - 0.5) * 2;
  if (feature === "vibe:regular") return (0.5 - b.adventurousness) * 1.5;
  return 0;
}

export function profileScore(profile: Profile, features: Record<string, number>, ctxKeys: string[]): number {
  let s = 0;
  for (const [f, x] of Object.entries(features)) {
    let w = baselinePrior(f, profile.baseline) + (profile.weights[f] ?? 0);
    for (const c of ctxKeys) w += profile.weights[`${c}|${f}`] ?? 0;
    s += x * w;
  }
  return s;
}

/** Hard rules: places that should never be shown for this party/mode. */
export function isAllowed(p: Place, party: Profile[], mode: DiningMode, dials: Dials): boolean {
  const kinds = dials.placeKinds?.length ? dials.placeKinds : DEFAULT_PLACE_KINDS;
  if (!kinds.includes(p.kind ?? "restaurant")) return false;
  if (dials.openNowOnly && p.openNow === false) return false;
  if (mode === "delivery" && p.delivery === false) return false;
  if (mode === "dinein" && p.dineIn === false) return false;
  if (mode === "pickup" && p.takeout === false) return false;
  for (const m of party) {
    const d = m.baseline.dietary;
    if (d.includes("no_seafood") && p.cuisines.includes("seafood")) return false;
    // Steakhouses and brisket joints are built around beef; burgers/BBQ are only sunk (see beefHeavy).
    if (d.includes("no_beef") && /steak|brisket|churrasc|korean barbecue/i.test(`${p.primaryLabel} ${p.name}`)) return false;
    if ((d.includes("vegan") || d.includes("vegetarian")) && p.servesVegetarian === false) return false;
  }
  return true;
}

export interface Scored {
  place: Place;
  score: number;
  distanceKm: number;
  features: Record<string, number>;
  memberScores: Record<string, number>;
}

export interface ScoreInput {
  places: { place: Place; distanceKm: number }[];
  party: Profile[];
  moods: Mood[];
  ctx: EngineContext;
  dials: Dials;
  visits: Visit[];
  craving?: string;
  exclude?: Set<string>;
}

export function scorePlaces(input: ScoreInput): Scored[] {
  const { party, moods, ctx, dials, visits } = input;
  const ctxKeys = contextKeys(ctx);
  const activeMoods = moods.filter((m) => ctx.moodIds.includes(m.id));
  const visitCount = new Map<string, number>();
  const lastVisit = new Map<string, number>();
  for (const v of visits) {
    if (v.status === "skipped") continue;
    visitCount.set(v.placeId, (visitCount.get(v.placeId) ?? 0) + 1);
    const t = new Date(v.date).getTime();
    lastVisit.set(v.placeId, Math.max(lastVisit.get(v.placeId) ?? 0, t));
  }
  const craving = input.craving?.toLowerCase().trim() ?? "";
  const cravingBoosts = parseCraving(craving).boosts;

  const out: Scored[] = [];
  for (const { place, distanceKm } of input.places) {
    if (input.exclude?.has(place.id)) continue;
    if (distanceKm > dials.maxDistanceKm * 1.15) continue;
    if (!isAllowed(place, party, ctx.mode, dials)) continue;

    const features = placeFeatures(place, distanceKm, visitCount.get(place.id) ?? 0);
    const memberScores: Record<string, number> = {};
    for (const m of party) memberScores[m.id] = profileScore(m, features, ctxKeys);
    const vals = Object.values(memberScores);
    const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    // "Least misery": in group mode, one person hating it drags it down hard.
    const misery = vals.length > 1 ? Math.max(0, -Math.min(...vals)) * 0.6 : 0;
    let s = mean - misery;

    // Shared signals.
    if (place.rating) s += (place.rating - 4.1) * 1.6;
    // Unreviewed Google listings are often junk or mislabeled; let them through, but sink them.
    else if (!place.demo && !place.id.startsWith("manual-")) s -= 1.5;
    if (place.ratingCount) s += Math.min(0.6, Math.log10(place.ratingCount) * 0.2);
    // Closer is better, relative to how far you'll go: at the default ~8 mi that's the old
    // 0.18/km; at 75 mi a 40-minute drive isn't punished like a 40-minute walk.
    s -= distanceKm * 0.18 * Math.min(1, 13 / dials.maxDistanceKm);
    for (const mood of activeMoods) for (const [f, b] of Object.entries(mood.boosts)) s += (features[f] ?? 0) * b;

    // No-beef eaters can still find chicken/veggie options at burger & BBQ spots, but rarely want them.
    if (party.some((m) => m.baseline.dietary.includes("no_beef")) && place.cuisines.some((c) => c === "burger" || c === "bbq")) s -= 2.5;

    // Dials.
    const p = place.priceLevel;
    if (p && (p < dials.budgetMin || p > dials.budgetMax)) s -= 2.5;
    s += (features["vibe:new"] ?? 0) * (dials.adventure - 0.5) * 3;
    s += (features["vibe:regular"] ?? 0) * (0.5 - dials.adventure) * 2;
    s += -lightness(place) * (dials.indulgence - 0.5) * 2;

    // Don't serve the same place twice in a few days.
    const last = lastVisit.get(place.id);
    if (last) {
      const days = (Date.now() - last) / 86400_000;
      if (days < 1) s -= 7;
      else if (days < 3) s -= 3.5;
      else if (days < 7) s -= 1.5;
    }

    if (craving) {
      // "something soupy" -> ramen/pho boosts; "sushi" -> sushi; plus a direct name match.
      for (const [f, b] of Object.entries(cravingBoosts)) s += (features[f] ?? 0) * b;
      const hay = `${place.name} ${place.primaryLabel}`.toLowerCase();
      if (craving.split(/\W+/).some((w) => w.length > 3 && hay.includes(w))) s += 2;
    }
    out.push({ place, score: s, distanceKm, features, memberScores });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Gumbel noise turns scores into a softmax sample, so "surprise" adds variety. */
export function jitter(scored: Scored[], surprise: number, rand = Math.random): Scored[] {
  const temp = 0.25 + surprise * 1.75;
  return scored
    .map((s) => ({ s, k: s.score + temp * -Math.log(-Math.log(Math.max(1e-9, rand()))) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.s);
}

/** Pick n diverse winners: penalise repeating a cuisine already in the list. */
export function diversePick(ranked: Scored[], n: number): Scored[] {
  const chosen: Scored[] = [];
  const pool = [...ranked];
  while (chosen.length < n && pool.length) {
    let bestI = 0;
    let best = -Infinity;
    pool.forEach((c, i) => {
      const overlap = chosen.filter((x) => x.place.cuisines.some((k) => c.place.cuisines.includes(k))).length;
      const v = c.score - overlap * 1.8 - i * 0.05;
      if (v > best) {
        best = v;
        bestI = i;
      }
    });
    chosen.push(pool.splice(bestI, 1)[0]);
  }
  return chosen;
}

// ---------- Learning ----------

export const REWARD = {
  accept: 0.7, // tapped "Let's go"
  visited: 1, // confirmed they went
  veto: -0.8, // "nope" on a pick
  reroll: -0.15, // spun again without choosing (applies to all shown)
  passed: -0.3, // shown next to the one they chose, but not chosen
} as const;

// Context-free weights learn slowly; time-of-day and mood interactions learn fastest,
// so "dessert late at night" doesn't leak into "dessert for lunch".
const LR_BASE = 0.06;
const LR_CTX: Record<string, number> = { t: 0.5, m: 0.6, d: 0.1, mode: 0.1 };
const CLIP = 5;
const MAX_KEYS = 3000;

/** One online gradient step; returns new weights (input not mutated). */
export function learn(weights: Weights, features: Record<string, number>, ctxKeys: string[], reward: number): Weights {
  const w = { ...weights };
  const bump = (k: string, d: number) => {
    w[k] = Math.max(-CLIP, Math.min(CLIP, (w[k] ?? 0) + d));
  };
  for (const [f, x] of Object.entries(features)) {
    if (f === "vibe:close") continue; // distance is handled directly
    bump(f, LR_BASE * reward * x);
    for (const c of ctxKeys) bump(`${c}|${f}`, (LR_CTX[c.split(":")[0]] ?? 0.2) * reward * x);
  }
  const keys = Object.keys(w);
  if (keys.length > MAX_KEYS) {
    keys.sort((a, b) => Math.abs(w[a]) - Math.abs(w[b]));
    for (const k of keys.slice(0, keys.length - MAX_KEYS)) delete w[k];
  }
  return w;
}

export function ratingReward(stars: number) {
  return (stars - 3) / 2; // 1★ = -1, 3★ = 0, 5★ = +1
}
