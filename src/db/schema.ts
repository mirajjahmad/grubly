import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import type { Baseline, Dials, DiningMode, Place, ProfileNote, TimeBucket, Weights } from "@/lib/types";

const now = () => new Date().toISOString();

export const households = sqliteTable("households", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  address: text("address"),
  lat: real("lat"),
  lng: real("lng"),
  dials: text("dials", { mode: "json" }).$type<Dials>(),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  householdId: text("household_id").notNull(),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    userId: text("user_id"),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    color: text("color").notNull(),
    baseline: text("baseline", { mode: "json" }).$type<Baseline>().notNull(),
    weights: text("weights", { mode: "json" }).$type<Weights>().notNull(),
    notes: text("notes", { mode: "json" }).$type<ProfileNote[]>().notNull(),
    onboarded: integer("onboarded", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("profiles_household_idx").on(t.householdId)],
);

export const moods = sqliteTable(
  "moods",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    description: text("description").notNull(),
    boosts: text("boosts", { mode: "json" }).$type<Record<string, number>>().notNull(),
    builtIn: integer("built_in", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("moods_household_idx").on(t.householdId)],
);

export interface SpinContextRecord {
  bucket: TimeBucket;
  weekend: boolean;
  moodIds: string[];
  mode: DiningMode;
  craving?: string;
  lat?: number;
  lng?: number;
}

export const spins = sqliteTable(
  "spins",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    profileIds: text("profile_ids", { mode: "json" }).$type<string[]>().notNull(),
    context: text("context", { mode: "json" }).$type<SpinContextRecord>().notNull(),
    pickIds: text("pick_ids", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("spins_household_idx").on(t.householdId)],
);

export const feedback = sqliteTable("feedback", {
  id: text("id").primaryKey(),
  householdId: text("household_id").notNull(),
  spinId: text("spin_id"),
  placeId: text("place_id").notNull(),
  kind: text("kind").notNull(), // veto | accept | reroll | rating
  reason: text("reason"),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

export const visits = sqliteTable(
  "visits",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    placeId: text("place_id").notNull(),
    placeName: text("place_name").notNull(),
    placeData: text("place_data", { mode: "json" })
      .$type<{ cuisines: string[]; photo: string | null; address: string; primaryLabel: string }>()
      .notNull(),
    profileIds: text("profile_ids", { mode: "json" }).$type<string[]>().notNull(),
    date: text("date").notNull(),
    mode: text("mode").$type<DiningMode>().notNull(),
    ratings: text("ratings", { mode: "json" }).$type<Record<string, number>>().notNull(),
    note: text("note"),
    status: text("status").$type<"planned" | "done" | "skipped">().notNull(),
    context: text("context", { mode: "json" }).$type<{ bucket: TimeBucket; moodIds: string[]; weekend: boolean } | null>(),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("visits_household_idx").on(t.householdId, t.date)],
);

/** Cache of place details so feedback/visits can be learned from without refetching. */
export const placeCache = sqliteTable("place_cache", {
  id: text("id").primaryKey(),
  data: text("data", { mode: "json" }).$type<Place>().notNull(),
  fetchedAt: text("fetched_at").notNull().$defaultFn(now),
});
