import { z } from "zod";
import { db, schema } from "@/db";
import { getUser } from "@/lib/auth";
import { curate, hasClaude } from "@/lib/agents";
import { cuisineEmoji, CUISINE_BY_KEY } from "@/lib/cuisines";
import { demoPlaces } from "@/lib/demo-places";
import { cachePlaces, getHousehold, getMoods, getProfiles, getRecentVisits, newId } from "@/lib/data";
import { BUCKET_LABEL, diversePick, jitter, scorePlaces, timeBucket, type EngineContext, type Scored } from "@/lib/engine";
import { distanceKm, hasPlacesKey, scoutPlaces } from "@/lib/places";
import type { Mood, Pick, Profile, SpinEvent } from "@/lib/types";

const Body = z.object({
  profileIds: z.array(z.string()).min(1),
  moodIds: z.array(z.string()).default([]),
  mode: z.enum(["delivery", "pickup", "dinein"]),
  dials: z.object({
    budgetMin: z.number(),
    budgetMax: z.number(),
    maxDistanceKm: z.number(),
    adventure: z.number(),
    indulgence: z.number(),
    surprise: z.number(),
    shortlistSize: z.number().int().min(1).max(3),
    openNowOnly: z.boolean(),
  }),
  lat: z.number(),
  lng: z.number(),
  locationLabel: z.string().default(""),
  craving: z.string().max(200).optional(),
  excludePlaceIds: z.array(z.string()).max(200).optional(),
  clientHour: z.number().int().min(0).max(23),
  clientDay: z.number().int().min(0).max(6),
  clientTime: z.string().max(80),
});

function fallbackCopy(s: Scored, party: Profile[], moods: Mood[], ctx: EngineContext) {
  const p = s.place;
  const cuisine = p.cuisines[0] ? CUISINE_BY_KEY[p.cuisines[0]]?.label : p.primaryLabel;
  const loved = party.find((m) => p.cuisines.some((c) => m.baseline.loves.includes(c)));
  const mood = moods.find((m) => ctx.moodIds.includes(m.id) && Object.keys(m.boosts).some((f) => s.features[f]));
  const headline = mood
    ? `${mood.name} energy`
    : s.features["vibe:new"] && Math.random() < 0.5
      ? "Something new for you"
      : loved
        ? `${loved.name}'s ${cuisine?.toLowerCase()} fix`
        : (p.rating ?? 0) >= 4.6
          ? "Locals swear by it"
          : `Solid ${cuisine?.toLowerCase() ?? "pick"}`;
  const reasons = [
    loved ? `${loved.name} loves ${cuisine?.toLowerCase() ?? "this"}` : null,
    mood ? `fits the ${mood.name.toLowerCase()} mood` : null,
    s.features["vibe:new"] ? "you haven't been yet" : s.features["vibe:regular"] ? "one of your regulars" : null,
    ctx.bucket === "late" && p.closesLate ? "still open late" : null,
    s.distanceKm < 1.5 ? "right around the corner" : null,
    (p.rating ?? 0) >= 4.6 ? `rated ${p.rating}★` : null,
  ].filter(Boolean) as string[];
  const why = reasons.length
    ? `${p.primaryLabel}: ${reasons.slice(0, 2).join(", ")}.`
    : `${p.primaryLabel} that matches your usual taste.`;
  return { headline, why, emoji: cuisineEmoji(p.cuisines) };
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return Response.json({ error: "Invalid spin" }, { status: 400 });
  const input = parsed.data;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: SpinEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        const [household, profiles, moods, visits] = await Promise.all([
          getHousehold(user.householdId),
          getProfiles(user.householdId),
          getMoods(user.householdId),
          getRecentVisits(user.householdId),
        ]);
        const party = profiles.filter((p) => input.profileIds.includes(p.id));
        if (!party.length) throw new Error("Pick who's eating first");

        // 1. Scout
        send({ type: "status", stage: "scout", message: `Scouting food near ${input.locationLabel || household.address || "you"}…` });
        const demo = !hasPlacesKey();
        const radius = Math.max(1, Math.min(input.dials.maxDistanceKm, 25));
        const raw = demo ? demoPlaces(input.lat, input.lng) : await scoutPlaces(input.lat, input.lng, radius);
        const places = raw.map((place) => ({ place, distanceKm: distanceKm(input.lat, input.lng, place.lat, place.lng) }));
        send({
          type: "candidates",
          items: [...raw]
            .sort(() => Math.random() - 0.5)
            .slice(0, 24)
            .map((p) => ({ id: p.id, name: p.name, photo: p.photo, label: p.primaryLabel, emoji: cuisineEmoji(p.cuisines) })),
        });

        // 2. Taste
        const ctx: EngineContext = {
          bucket: timeBucket(input.clientHour),
          weekend: input.clientDay === 0 || input.clientDay === 6 || (input.clientDay === 5 && input.clientHour >= 17),
          moodIds: input.moodIds,
          mode: input.mode,
        };
        send({
          type: "status",
          stage: "taste",
          message: `Tasting ${raw.length} spots against ${party.map((p) => p.name).join(" + ")}'s palate · ${BUCKET_LABEL[ctx.bucket]}`,
        });
        const scored = scorePlaces({
          places,
          party,
          moods,
          ctx,
          dials: input.dials,
          visits,
          craving: input.craving,
          exclude: new Set(input.excludePlaceIds ?? []),
        });
        if (!scored.length) throw new Error("Nothing matched. Try widening the distance, budget, or turning off 'open now'.");
        const shortlist = jitter(scored, input.dials.surprise).slice(0, 12);
        const count = Math.min(input.dials.shortlistSize, shortlist.length);

        // 3. Curate
        let usedAI = false;
        let teaser = party.length > 1 ? "Here's what works for all of you" : "Here's what's calling your name";
        let chosen: { s: Scored; headline: string; why: string; emoji: string }[] = [];
        if (hasClaude()) {
          send({ type: "status", stage: "curate", message: "The Curator is narrowing it down…" });
          try {
            const result = await curate({ party, moods, ctx, craving: input.craving, candidates: shortlist, visits, count, localTime: input.clientTime });
            const byId = new Map(shortlist.map((s) => [s.place.id, s]));
            chosen = result.picks.map((p) => ({ s: byId.get(p.id)!, headline: p.headline, why: p.why, emoji: p.emoji }));
            teaser = result.teaser;
            usedAI = true;
          } catch (e) {
            console.warn("Curator failed, using engine picks", e);
          }
        } else {
          send({ type: "status", stage: "curate", message: "Balancing the shortlist…" });
        }
        if (!chosen.length) {
          chosen = diversePick(shortlist, count).map((s) => ({ s, ...fallbackCopy(s, party, moods, ctx) }));
        }

        const picks: Pick[] = chosen.map((c) => ({
          place: c.s.place,
          headline: c.headline,
          why: c.why,
          emoji: c.emoji,
          distanceKm: c.s.distanceKm,
          score: c.s.score,
        }));
        const spinId = newId();
        await cachePlaces(shortlist.map((s) => s.place));
        await db.insert(schema.spins).values({
          id: spinId,
          householdId: user.householdId,
          profileIds: party.map((p) => p.id),
          context: { ...ctx, craving: input.craving, lat: input.lat, lng: input.lng },
          pickIds: picks.map((p) => p.place.id),
        });
        send({ type: "status", stage: "done", message: "Done!" });
        send({ type: "result", spinId, picks, teaser, usedAI, demo });
      } catch (e) {
        console.error(e);
        send({ type: "error", message: e instanceof Error ? e.message : "Spin failed" });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
