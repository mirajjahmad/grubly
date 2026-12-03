import { sqliteTable, text, integer, primaryKey, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { Baseline, Dials, DiningMode, Pick, Place, ProfileNote, TimeBucket, Weights } from "@/lib/types";

const now = () => new Date().toISOString();

// ---------------------------------------------------------------- accounts

export type MfaMethod = "totp" | "sms" | "email";

export interface UserSettings {
  address: string | null;
  lat: number | null;
  lng: number | null;
  dials: Dials;
}

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  emailVerifiedAt: text("email_verified_at"),
  // Two-factor: null = off. Otherwise how the second code is delivered.
  mfaMethod: text("mfa_method").$type<MfaMethod>(),
  mfaEnabledAt: text("mfa_enabled_at"),
  // Authenticator-app secret, encrypted at rest (only used when mfaMethod = "totp").
  totpSecret: text("totp_secret"),
  // Verified mobile number in E.164 form (only used when mfaMethod = "sms").
  phone: text("phone"),
  recoveryCodes: text("recovery_codes", { mode: "json" }).$type<string[]>(), // bcrypt hashes
  sessionVersion: integer("session_version").notNull().default(1), // bump to sign out everywhere
  settings: text("settings", { mode: "json" }).$type<UserSettings>().notNull(),
  // When the "how Grubly works" guide was shown. Null = show it on the next visit (new and existing users).
  tutorialSeenAt: text("tutorial_seen_at"),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

/** One-time email links: verify address, reset password. Only a hash of the token is stored. */
export const emailTokens = sqliteTable("email_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull(),
  kind: text("kind").$type<"verify" | "reset">().notNull(),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
});

/**
 * One-time codes sent by email or text. Only a hash is stored; each code expires after
 * 10 minutes, allows 5 guesses, and works once.
 */
export const otpCodes = sqliteTable(
  "otp_codes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    purpose: text("purpose").$type<"login" | "setup" | "confirm">().notNull(),
    channel: text("channel").$type<"sms" | "email">().notNull(),
    target: text("target").notNull(), // phone or email it was sent to
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: text("expires_at").notNull(),
    consumedAt: text("consumed_at"),
  },
  (t) => [index("otp_user_idx").on(t.userId, t.purpose)],
);

/** Sliding-window rate limiting for login, 2FA and reset attempts. */
export const authAttempts = sqliteTable(
  "auth_attempts",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(), // e.g. "login:email@x.com", "login-ip:1.2.3.4"
    at: text("at").notNull(),
  },
  (t) => [index("auth_attempts_key_idx").on(t.key, t.at)],
);

// ---------------------------------------------------------------- people

/**
 * A taste profile. Every user has exactly one of their own (userId = ownerUserId).
 * Guests (userId null) belong to whoever created them, e.g. a partner without an account.
 */
export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").unique(),
    ownerUserId: text("owner_user_id").notNull(),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    color: text("color").notNull(),
    baseline: text("baseline", { mode: "json" }).$type<Baseline>().notNull(),
    weights: text("weights", { mode: "json" }).$type<Weights>().notNull(),
    notes: text("notes", { mode: "json" }).$type<ProfileNote[]>().notNull(),
    onboarded: integer("onboarded", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("profiles_owner_idx").on(t.ownerUserId)],
);

/** Mutual friendship between two accounts. userA < userB so each pair is stored once. */
export const friendships = sqliteTable(
  "friendships",
  {
    userA: text("user_a").notNull(),
    userB: text("user_b").notNull(),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [primaryKey({ columns: [t.userA, t.userB] }), index("friendships_b_idx").on(t.userB)],
);

export const crews = sqliteTable("crews", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull(),
  ownerUserId: text("owner_user_id").notNull(),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

/** Crew membership is by profile, so guests can be in crews too. */
export const crewMembers = sqliteTable(
  "crew_members",
  {
    crewId: text("crew_id").notNull(),
    profileId: text("profile_id").notNull(),
    addedByUserId: text("added_by_user_id").notNull(),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [primaryKey({ columns: [t.crewId, t.profileId] }), index("crew_members_profile_idx").on(t.profileId)],
);

/** Shareable links: /join/<token>. A friend invite or a crew invite. */
export const invites = sqliteTable(
  "invites",
  {
    token: text("token").primaryKey(),
    kind: text("kind").$type<"friend" | "crew">().notNull(),
    inviterUserId: text("inviter_user_id").notNull(),
    crewId: text("crew_id"),
    expiresAt: text("expires_at").notNull(),
    maxUses: integer("max_uses").notNull(),
    uses: integer("uses").notNull().default(0),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("invites_inviter_idx").on(t.inviterUserId)],
);

export const moods = sqliteTable(
  "moods",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id").notNull(),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    description: text("description").notNull(),
    boosts: text("boosts", { mode: "json" }).$type<Record<string, number>>().notNull(),
    builtIn: integer("built_in", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("moods_owner_idx").on(t.ownerUserId)],
);

// ---------------------------------------------------------------- spinning & history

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
    userId: text("user_id").notNull(),
    profileIds: text("profile_ids", { mode: "json" }).$type<string[]>().notNull(),
    context: text("context", { mode: "json" }).$type<SpinContextRecord>().notNull(),
    pickIds: text("pick_ids", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("spins_user_idx").on(t.userId)],
);

export const feedback = sqliteTable("feedback", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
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
    createdByUserId: text("created_by_user_id").notNull(),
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
    dishes: text("dishes", { mode: "json" }).$type<string[]>(), // what was ordered, e.g. ["Pad see ew", "Thai iced tea"]
    status: text("status").$type<"planned" | "done" | "skipped">().notNull(),
    context: text("context", { mode: "json" }).$type<{ bucket: TimeBucket; moodIds: string[]; weekend: boolean } | null>(),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("visits_date_idx").on(t.date)],
);

/** Which profiles were at a visit, for fast "my calendar" lookups. */
export const visitProfiles = sqliteTable(
  "visit_profiles",
  {
    visitId: text("visit_id").notNull(),
    profileId: text("profile_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.visitId, t.profileId] }), index("visit_profiles_profile_idx").on(t.profileId)],
);

/** Cache of place details so feedback/visits can be learned from without refetching. */
export const placeCache = sqliteTable("place_cache", {
  id: text("id").primaryKey(),
  data: text("data", { mode: "json" }).$type<Place>().notNull(),
  fetchedAt: text("fetched_at").notNull().$defaultFn(now),
});

/** A restaurant's dishes, read from its menu online (for "what did you get?" suggestions). */
export const menus = sqliteTable("menus", {
  placeId: text("place_id").primaryKey(),
  dishes: text("dishes", { mode: "json" }).$type<string[]>().notNull(), // empty = looked, no menu found
  checkedAt: text("checked_at").notNull().$defaultFn(now),
});

/** Exact store pages on delivery/booking sites, found by web search. url = null means "looked, not listed". */
export const orderLinks = sqliteTable(
  "order_links",
  {
    placeId: text("place_id").notNull(),
    provider: text("provider").notNull(),
    url: text("url"),
    checkedAt: text("checked_at").notNull().$defaultFn(now),
  },
  (t) => [primaryKey({ columns: [t.placeId, t.provider] })],
);

// ---------------------------------------------------------------- notifications

export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: text("created_at").notNull().$defaultFn(now),
});

export const nudges = sqliteTable(
  "nudges",
  {
    id: text("id").primaryKey(),
    visitId: text("visit_id").notNull(),
    userIds: text("user_ids", { mode: "json" }).$type<string[]>().notNull(),
    sendAt: text("send_at").notNull(),
    sentAt: text("sent_at"),
  },
  (t) => [index("nudges_due_idx").on(t.sentAt, t.sendAt)],
);

// ---------------------------------------------------------------- group spins

export type GroupStatus = "spinning" | "voting" | "decided" | "cancelled" | "failed";

/** A remote Together-mode round: everyone votes on the shortlist from their own phone. */
export const groupSessions = sqliteTable(
  "group_sessions",
  {
    id: text("id").primaryKey(),
    hostUserId: text("host_user_id").notNull(),
    crewId: text("crew_id"),
    profileIds: text("profile_ids", { mode: "json" }).$type<string[]>().notNull(),
    input: text("input", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    status: text("status").$type<GroupStatus>().notNull(),
    round: integer("round").notNull().default(1),
    spinId: text("spin_id"),
    picks: text("picks", { mode: "json" }).$type<Pick[]>().notNull(),
    teaser: text("teaser"),
    // votes[profileId][placeId] = 1 (yes) | -1 (no)
    votes: text("votes", { mode: "json" }).$type<Record<string, Record<string, number>>>().notNull(),
    shownIds: text("shown_ids", { mode: "json" }).$type<string[]>().notNull(),
    winnerPlaceId: text("winner_place_id"),
    visitId: text("visit_id"),
    error: text("error"),
    updatedAt: text("updated_at").notNull().$defaultFn(now),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("group_status_idx").on(t.status, t.createdAt)],
);

/** Who is in a group session, so "sessions I'm part of" is one indexed lookup. */
export const groupParticipants = sqliteTable(
  "group_participants",
  {
    sessionId: text("session_id").notNull(),
    userId: text("user_id").notNull(),
  },
  (t) => [uniqueIndex("group_participants_pk").on(t.sessionId, t.userId), index("group_participants_user_idx").on(t.userId)],
);
