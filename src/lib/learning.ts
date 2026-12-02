import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { SpinContextRecord } from "@/db/schema";
import { CUISINE_BY_KEY } from "./cuisines";
import { extractMemories } from "./agents";
import { BUCKET_LABEL, contextKeys, learn, placeFeatures } from "./engine";
import { getCachedPlace, newId, rawProfile } from "./data";
import { distanceKm } from "./places";
import type { Place } from "./types";

/** Minimal Place for things logged by hand (not from Google). */
export function manualPlace(id: string, name: string, cuisines: string[]): Place {
  return {
    id, name, cuisines, primaryLabel: cuisines[0] ? CUISINE_BY_KEY[cuisines[0]]?.label ?? "Restaurant" : "Restaurant",
    rating: null, ratingCount: null, priceLevel: null, lat: 0, lng: 0, address: "", phone: null, website: null, mapsUrl: null,
    photo: null, openNow: null, closesLate: false, delivery: null, dineIn: null, takeout: null, reservable: null,
    servesDessert: null, servesVegetarian: null, summary: null,
  };
}

export async function resolvePlace(placeId: string, fallback?: { name: string; cuisines: string[] }): Promise<Place | null> {
  return (await getCachedPlace(placeId)) ?? (fallback ? manualPlace(placeId, fallback.name, fallback.cuisines) : null);
}

/** How many times any of these people have been to this place. */
async function visitCount(profileIds: string[], placeId: string) {
  const rows = await db
    .selectDistinct({ id: schema.visits.id })
    .from(schema.visits)
    .innerJoin(schema.visitProfiles, eq(schema.visitProfiles.visitId, schema.visits.id))
    .where(and(inArray(schema.visitProfiles.profileId, profileIds), eq(schema.visits.placeId, placeId), eq(schema.visits.status, "done")));
  return rows.length;
}

/** Apply a reward to each profile's weights for this place in this context. Callers check access first. */
export async function applyLearning(args: {
  profileIds: string[];
  place: Place;
  ctx: SpinContextRecord;
  reward: number;
}) {
  const { profileIds, place, ctx, reward } = args;
  if (!profileIds.length) return;
  const dist = ctx.lat != null && ctx.lng != null && place.lat ? distanceKm(ctx.lat, ctx.lng, place.lat, place.lng) : 3;
  const features = placeFeatures(place, dist, await visitCount(profileIds, place.id));
  const keys = contextKeys(ctx);
  const rows = await db.select().from(schema.profiles).where(inArray(schema.profiles.id, profileIds));
  for (const row of rows) {
    const weights = learn(row.weights ?? {}, features, keys, reward);
    await db.update(schema.profiles).set({ weights }).where(eq(schema.profiles.id, row.id));
  }
}

/** Ask the Memory agent to turn free-text feedback into durable notes, on profiles this user manages only. */
export async function rememberFeedback(args: {
  userId: string;
  profileIds: string[];
  place: Place;
  ctx: SpinContextRecord;
  verb: string; // "Vetoed", "Rated 2★", ...
  text: string;
}) {
  const rows = (await db.select().from(schema.profiles).where(inArray(schema.profiles.id, args.profileIds))).filter(
    (r) => r.userId === args.userId || (r.userId == null && r.ownerUserId === args.userId),
  );
  const cuisine = args.place.cuisines.map((c) => CUISINE_BY_KEY[c]?.label ?? c).join("/") || args.place.primaryLabel;
  const event = `${args.verb} "${args.place.name}" (${cuisine}${args.place.priceLevel ? ", " + "$".repeat(args.place.priceLevel) : ""}) — ${BUCKET_LABEL[args.ctx.bucket]}, ${args.ctx.weekend ? "weekend" : "weekday"}, ${args.ctx.mode}`;
  for (const row of rows) {
    try {
      const notes = await extractMemories({ profile: rawProfile(row), event, feedback: args.text });
      if (!notes.length) continue;
      const fresh = await db.query.profiles.findFirst({ where: eq(schema.profiles.id, row.id) });
      const existing = fresh?.notes ?? [];
      const createdAt = new Date().toISOString();
      await db
        .update(schema.profiles)
        .set({ notes: [...existing, ...notes.map((text) => ({ id: newId(), text, source: "agent" as const, createdAt }))].slice(-40) })
        .where(eq(schema.profiles.id, row.id));
    } catch (e) {
      console.warn("Memory agent failed", e);
    }
  }
}
