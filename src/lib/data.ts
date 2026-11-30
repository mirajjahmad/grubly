import "server-only";
import { and, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { DEFAULT_DIALS, type Baseline, type Dials, type Mood, type Place, type Profile, type Visit } from "./types";
import { HttpError } from "./auth";

export const newId = () => crypto.randomUUID();

export function inviteCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export const DEFAULT_BASELINE: Baseline = {
  loves: [],
  likes: [],
  dislikes: [],
  dietary: [],
  spice: 1,
  priceMin: 1,
  priceMax: 3,
  maxDistanceKm: 8,
  adventurousness: 0.4,
  favoriteModes: ["delivery", "dinein"],
  pickiness: 0.5,
};

export const PROFILE_COLORS = ["#F97316", "#EC4899", "#8B5CF6", "#0EA5E9", "#10B981", "#EAB308"];

/** Starter moods every household gets; they can be edited or deleted. */
export const DEFAULT_MOODS: Omit<Mood, "id">[] = [
  {
    name: "Cozy",
    emoji: "🛋️",
    description: "Warm, comforting, nothing fussy. Soups, noodles, pasta, pizza.",
    boosts: { "c:ramen": 1.2, "c:pizza": 0.8, "c:italian": 0.8, "c:vietnamese": 0.8, "c:indian": 0.6, "vibe:fast": 0.3 },
    builtIn: true,
  },
  {
    name: "Munchies",
    emoji: "🌀",
    description: "Snacky, sweet, greasy cravings. Dessert, fries, late-night spots.",
    boosts: { "c:dessert": 1.5, "c:fast_food": 1, "c:burger": 0.8, "c:pizza": 0.8, "c:chicken": 0.8, "vibe:late": 1, "c:bubble_tea": 0.6 },
    builtIn: true,
  },
  {
    name: "Healthy-ish",
    emoji: "🥗",
    description: "Something fresh that won't put us to sleep.",
    boosts: { "c:healthy": 1.5, "c:mediterranean": 1, "c:sushi": 0.7, "c:vietnamese": 0.7, "vibe:light": 1 },
    builtIn: true,
  },
  {
    name: "Treat ourselves",
    emoji: "✨",
    description: "A proper sit-down meal. Splurge a little.",
    boosts: { "vibe:sitdown": 1.2, "price:3": 0.8, "price:4": 0.6, "vibe:toprated": 0.8 },
    builtIn: true,
  },
  {
    name: "Quick bite",
    emoji: "⚡",
    description: "Hungry now. Fast, close, easy.",
    boosts: { "vibe:fast": 1.4, "vibe:close": 1.2, "c:sandwich": 0.6, "c:fast_food": 0.4 },
    builtIn: true,
  },
  {
    name: "Adventure",
    emoji: "🧭",
    description: "Somewhere we have never been. Surprise us.",
    boosts: { "vibe:new": 2 },
    builtIn: true,
  },
];

export async function createHousehold(name: string) {
  const id = newId();
  await db.insert(schema.households).values({ id, name, inviteCode: inviteCode(), dials: DEFAULT_DIALS });
  await db.insert(schema.moods).values(DEFAULT_MOODS.map((m) => ({ ...m, id: newId(), householdId: id })));
  return id;
}

export async function createProfile(householdId: string, name: string, userId: string | null) {
  const existing = await db.select({ id: schema.profiles.id }).from(schema.profiles).where(eq(schema.profiles.householdId, householdId));
  const id = newId();
  await db.insert(schema.profiles).values({
    id,
    householdId,
    userId,
    name,
    emoji: ["😋", "🤤", "🦊", "🐻", "🐼", "🐸"][existing.length % 6],
    color: PROFILE_COLORS[existing.length % PROFILE_COLORS.length],
    baseline: DEFAULT_BASELINE,
    weights: {},
    notes: [],
    onboarded: false,
  });
  return id;
}

export function toProfile(row: typeof schema.profiles.$inferSelect): Profile {
  return {
    id: row.id,
    householdId: row.householdId,
    userId: row.userId,
    name: row.name,
    emoji: row.emoji,
    color: row.color,
    baseline: { ...DEFAULT_BASELINE, ...row.baseline },
    weights: row.weights ?? {},
    notes: row.notes ?? [],
    onboarded: row.onboarded,
  };
}

export async function getProfiles(householdId: string): Promise<Profile[]> {
  const rows = await db.select().from(schema.profiles).where(eq(schema.profiles.householdId, householdId)).orderBy(schema.profiles.createdAt);
  return rows.map(toProfile);
}

export async function getProfile(householdId: string, id: string): Promise<Profile> {
  const row = await db.query.profiles.findFirst({
    where: and(eq(schema.profiles.id, id), eq(schema.profiles.householdId, householdId)),
  });
  if (!row) throw new HttpError(404, "Profile not found");
  return toProfile(row);
}

export async function getMoods(householdId: string): Promise<Mood[]> {
  const rows = await db.select().from(schema.moods).where(eq(schema.moods.householdId, householdId)).orderBy(schema.moods.createdAt);
  return rows.map((r) => ({ id: r.id, name: r.name, emoji: r.emoji, description: r.description, boosts: r.boosts, builtIn: r.builtIn }));
}

export async function getHousehold(householdId: string) {
  const h = await db.query.households.findFirst({ where: eq(schema.households.id, householdId) });
  if (!h) throw new HttpError(404, "Household not found");
  return { ...h, dials: { ...DEFAULT_DIALS, ...(h.dials ?? {}) } as Dials };
}

export function toVisit(r: typeof schema.visits.$inferSelect): Visit {
  return {
    id: r.id,
    placeId: r.placeId,
    placeName: r.placeName,
    placeData: r.placeData,
    profileIds: r.profileIds,
    date: r.date,
    mode: r.mode,
    ratings: r.ratings ?? {},
    note: r.note,
    status: r.status,
    context: r.context ?? null,
  };
}

export async function getRecentVisits(householdId: string, days = 120): Promise<Visit[]> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const rows = await db
    .select()
    .from(schema.visits)
    .where(and(eq(schema.visits.householdId, householdId), gte(schema.visits.date, since)))
    .orderBy(desc(schema.visits.date));
  return rows.map(toVisit);
}

export async function cachePlaces(places: Place[]) {
  const fetchedAt = new Date().toISOString();
  for (const p of places) {
    await db
      .insert(schema.placeCache)
      .values({ id: p.id, data: p, fetchedAt })
      .onConflictDoUpdate({ target: schema.placeCache.id, set: { data: p, fetchedAt } });
  }
}

export async function getCachedPlace(id: string): Promise<Place | null> {
  const row = await db.query.placeCache.findFirst({ where: eq(schema.placeCache.id, id) });
  return row?.data ?? null;
}
