import "server-only";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db, schema } from "@/db";
import type { UserSettings } from "@/db/schema";
import { HttpError, type User } from "./auth";
import { DEFAULT_DIALS, type Baseline, type Crew, type Dials, type Friend, type Mood, type Place, type Profile, type Visit } from "./types";

export const newId = () => crypto.randomUUID();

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

export function defaultSettings(): UserSettings {
  return { address: null, lat: null, lng: null, dials: DEFAULT_DIALS };
}

export function settingsOf(user: User): UserSettings & { dials: Dials } {
  const s = user.settings ?? defaultSettings();
  return { ...defaultSettings(), ...s, dials: { ...DEFAULT_DIALS, ...(s.dials ?? {}) } };
}

/** New account: their own profile plus the starter moods. */
export async function bootstrapUser(userId: string, name: string) {
  await createProfile({ ownerUserId: userId, userId, name });
  await db.insert(schema.moods).values(DEFAULT_MOODS.map((m) => ({ ...m, id: newId(), ownerUserId: userId })));
}

export async function createProfile(args: { ownerUserId: string; userId: string | null; name: string }) {
  const existing = await db.select({ id: schema.profiles.id }).from(schema.profiles).where(eq(schema.profiles.ownerUserId, args.ownerUserId));
  const id = newId();
  await db.insert(schema.profiles).values({
    id,
    ownerUserId: args.ownerUserId,
    userId: args.userId,
    name: args.name,
    emoji: ["😋", "🤤", "🦊", "🐻", "🐼", "🐸"][existing.length % 6],
    color: PROFILE_COLORS[existing.length % PROFILE_COLORS.length],
    baseline: DEFAULT_BASELINE,
    weights: {},
    notes: [],
    onboarded: false,
  });
  return id;
}

type ProfileRow = typeof schema.profiles.$inferSelect;

function toProfile(row: ProfileRow, viewerId: string, relation: Profile["relation"]): Profile {
  const editable = row.userId === viewerId || (row.userId == null && row.ownerUserId === viewerId);
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    userId: row.userId,
    name: row.name,
    emoji: row.emoji,
    color: row.color,
    baseline: { ...DEFAULT_BASELINE, ...row.baseline },
    // Other people's learned weights and private notes stay private.
    weights: editable || relation === "friend" || relation === "crew" ? (row.weights ?? {}) : {},
    notes: editable ? (row.notes ?? []) : [],
    onboarded: row.onboarded,
    relation,
    editable,
  };
}

/** Server-side: the profile with full weights/notes (for scoring and learning). */
export function rawProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    userId: row.userId,
    name: row.name,
    emoji: row.emoji,
    color: row.color,
    baseline: { ...DEFAULT_BASELINE, ...row.baseline },
    weights: row.weights ?? {},
    notes: row.notes ?? [],
    onboarded: row.onboarded,
    relation: "crew",
    editable: false,
  };
}

export async function friendUserIds(userId: string) {
  const rows = await db
    .select()
    .from(schema.friendships)
    .where(or(eq(schema.friendships.userA, userId), eq(schema.friendships.userB, userId)));
  return rows.map((r) => (r.userA === userId ? r.userB : r.userA));
}

export async function areFriends(a: string, b: string) {
  const [userA, userB] = [a, b].sort();
  return !!(await db.query.friendships.findFirst({ where: and(eq(schema.friendships.userA, userA), eq(schema.friendships.userB, userB)) }));
}

export async function addFriendship(a: string, b: string) {
  if (a === b) return;
  const [userA, userB] = [a, b].sort();
  await db.insert(schema.friendships).values({ userA, userB }).onConflictDoNothing();
}

/** Crews the user belongs to (their own profile is a member). */
export async function myCrews(userId: string, myProfileId: string): Promise<Crew[]> {
  const mine = await db.select({ crewId: schema.crewMembers.crewId }).from(schema.crewMembers).where(eq(schema.crewMembers.profileId, myProfileId));
  const ids = mine.map((m) => m.crewId);
  if (!ids.length) return [];
  const [crews, members] = await Promise.all([
    db.select().from(schema.crews).where(inArray(schema.crews.id, ids)).orderBy(schema.crews.createdAt),
    db.select().from(schema.crewMembers).where(inArray(schema.crewMembers.crewId, ids)).orderBy(schema.crewMembers.createdAt),
  ]);
  return crews.map((c) => ({
    id: c.id,
    name: c.name,
    emoji: c.emoji,
    ownerUserId: c.ownerUserId,
    isOwner: c.ownerUserId === userId,
    memberProfileIds: members.filter((m) => m.crewId === c.id).map((m) => m.profileId),
  }));
}

export async function myProfileRow(userId: string) {
  const row = await db.query.profiles.findFirst({ where: eq(schema.profiles.userId, userId) });
  if (!row) throw new HttpError(500, "Your profile is missing");
  return row;
}

export interface People {
  me: Profile;
  profiles: Profile[]; // everyone you can spin with: you, your guests, friends, crewmates
  crews: Crew[];
  friends: Friend[];
}

/** Everything about the people around this user, with access already applied. */
export async function people(userId: string): Promise<People> {
  const meRow = await myProfileRow(userId);
  const [crews, friendIds, owned] = await Promise.all([
    myCrews(userId, meRow.id),
    friendUserIds(userId),
    db.select().from(schema.profiles).where(eq(schema.profiles.ownerUserId, userId)),
  ]);
  const guests = owned.filter((r) => r.userId == null);
  const friendRows = friendIds.length ? await db.select().from(schema.profiles).where(inArray(schema.profiles.userId, friendIds)) : [];
  const crewProfileIds = [...new Set(crews.flatMap((c) => c.memberProfileIds))];
  const known = new Set([meRow.id, ...guests.map((g) => g.id), ...friendRows.map((f) => f.id)]);
  const crewRows = crewProfileIds.filter((id) => !known.has(id)).length
    ? await db.select().from(schema.profiles).where(inArray(schema.profiles.id, crewProfileIds.filter((id) => !known.has(id))))
    : [];

  const me = toProfile(meRow, userId, "me");
  const profiles = [
    me,
    ...guests.map((r) => toProfile(r, userId, "guest")),
    ...friendRows.map((r) => toProfile(r, userId, "friend")),
    ...crewRows.map((r) => toProfile(r, userId, "crew")),
  ];
  const friends: Friend[] = friendRows.map((r) => ({ userId: r.userId!, profileId: r.id, name: r.name, emoji: r.emoji, color: r.color }));
  return { me, profiles, crews, friends };
}

/** Throws unless every id is a profile this user may spin with. Returns full rows. */
export async function usableProfiles(userId: string, ids: string[]): Promise<Profile[]> {
  const p = await people(userId);
  const allowed = new Set(p.profiles.map((x) => x.id));
  const bad = ids.filter((id) => !allowed.has(id));
  if (bad.length) throw new HttpError(403, "You can't spin with someone who isn't your friend or in your crew");
  const rows = await db.select().from(schema.profiles).where(inArray(schema.profiles.id, ids));
  return ids.map((id) => rawProfile(rows.find((r) => r.id === id)!));
}

/** A profile this user may edit (their own, or a guest they own). */
export async function editableProfile(userId: string, id: string) {
  const row = await db.query.profiles.findFirst({ where: eq(schema.profiles.id, id) });
  if (!row || !(row.userId === userId || (row.userId == null && row.ownerUserId === userId))) throw new HttpError(404, "Profile not found");
  return row;
}

/** Profiles whose calendar/taste this user manages: their own + their guests. */
export async function ownedProfileIds(userId: string) {
  const rows = await db.select({ id: schema.profiles.id, userId: schema.profiles.userId }).from(schema.profiles).where(eq(schema.profiles.ownerUserId, userId));
  return rows.map((r) => r.id);
}

export async function getMoods(userId: string): Promise<Mood[]> {
  const rows = await db.select().from(schema.moods).where(eq(schema.moods.ownerUserId, userId)).orderBy(schema.moods.createdAt);
  return rows.map((r) => ({ id: r.id, name: r.name, emoji: r.emoji, description: r.description, boosts: r.boosts, builtIn: r.builtIn }));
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
    dishes: r.dishes ?? [],
    status: r.status,
    context: r.context ?? null,
  };
}

/** Visits involving any of the given profiles, newest first, optionally within [from, to). */
export async function visitsFor(profileIds: string[], from?: string, to?: string): Promise<Visit[]> {
  if (!profileIds.length) return [];
  const links = await db.select({ visitId: schema.visitProfiles.visitId }).from(schema.visitProfiles).where(inArray(schema.visitProfiles.profileId, profileIds));
  const ids = [...new Set(links.map((l) => l.visitId))];
  if (!ids.length) return [];
  const rows = await db.select().from(schema.visits).where(inArray(schema.visits.id, ids)).orderBy(desc(schema.visits.date));
  return rows.filter((r) => (!from || r.date >= from) && (!to || r.date < to)).map(toVisit);
}

export async function insertVisit(v: typeof schema.visits.$inferInsert) {
  await db.insert(schema.visits).values(v);
  await db.insert(schema.visitProfiles).values(v.profileIds.map((profileId) => ({ visitId: v.id, profileId }))).onConflictDoNothing();
}

/** A visit this user may see (one of their profiles was there, or they created it). */
export async function visibleVisit(userId: string, visitId: string) {
  const v = await db.query.visits.findFirst({ where: eq(schema.visits.id, visitId) });
  if (!v) throw new HttpError(404, "Visit not found");
  const owned = await ownedProfileIds(userId);
  if (v.createdByUserId !== userId && !v.profileIds.some((p) => owned.includes(p))) throw new HttpError(404, "Visit not found");
  return { visit: v, owned };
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
