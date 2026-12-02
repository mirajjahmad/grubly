import { inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { CUISINE_BY_KEY } from "@/lib/cuisines";
import { editableProfile, getMoods, rawProfile } from "@/lib/data";
import { BUCKET_LABEL } from "@/lib/engine";
import type { TimeBucket } from "@/lib/types";

const VIBES: Record<string, string> = {
  "vibe:dessert": "🍨 Sweet stuff",
  "vibe:late": "🌙 Late-night spots",
  "vibe:light": "🥗 Lighter food",
  "vibe:indulgent": "🧈 Indulgent food",
  "vibe:fast": "⚡ Quick & casual",
  "vibe:sitdown": "🍷 Sit-down meals",
  "vibe:toprated": "⭐ Top-rated places",
  "vibe:new": "🧭 New places",
  "vibe:regular": "🏠 Old favorites",
};

/** Human-readable summary of what the model has learned for one profile. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const id = new URL(req.url).searchParams.get("profileId");
    if (!id) throw new HttpError(400, "profileId required");
    // Only for you and your guests: other people's learned tastes stay private.
    const profile = rawProfile(await editableProfile(user.id, id));
    const moods = await getMoods(user.id);
    const moodName = Object.fromEntries(moods.map((m) => [m.id, `${m.emoji} ${m.name}`]));

    const placeIds = Object.keys(profile.weights)
      .map((k) => k.split("|").pop()!)
      .filter((f) => f.startsWith("place:"))
      .map((f) => f.slice(6));
    const cached = placeIds.length
      ? await db.select().from(schema.placeCache).where(inArray(schema.placeCache.id, [...new Set(placeIds)]))
      : [];
    const visitNames = placeIds.length
      ? await db.select({ id: schema.visits.placeId, name: schema.visits.placeName }).from(schema.visits).where(inArray(schema.visits.placeId, [...new Set(placeIds)]))
      : [];
    const placeName: Record<string, string> = Object.fromEntries([
      ...visitNames.map((v) => [v.id, v.name]),
      ...cached.map((c) => [c.id, c.data.name]),
    ]);

    const feat = (f: string): string | null => {
      if (f.startsWith("c:")) {
        const c = CUISINE_BY_KEY[f.slice(2)];
        return c ? `${c.emoji} ${c.label}` : null;
      }
      if (f.startsWith("price:")) return `💵 ${"$".repeat(Number(f.slice(6)))} places`;
      if (f.startsWith("place:")) return placeName[f.slice(6)] ? `📍 ${placeName[f.slice(6)]}` : null;
      return VIBES[f] ?? null;
    };
    const ctx = (c: string): string | null => {
      if (c.startsWith("t:")) return BUCKET_LABEL[c.slice(2) as TimeBucket] ?? null;
      if (c === "d:weekend") return "🎉 Weekends";
      if (c === "d:weekday") return "💼 Weekdays";
      if (c.startsWith("mode:")) return { "mode:delivery": "🛵 Delivery", "mode:pickup": "🥡 Pickup", "mode:dinein": "🍽️ Dining out" }[c] ?? null;
      if (c.startsWith("m:")) return moodName[c.slice(2)] ?? null;
      return null;
    };

    const items: { label: string; when: string | null; weight: number }[] = [];
    for (const [k, w] of Object.entries(profile.weights)) {
      if (Math.abs(w) < 0.25) continue;
      const parts = k.split("|");
      // Keep the list readable: time-of-day and mood patterns are the interesting ones.
      if (parts.length === 2 && /^(d|mode):/.test(parts[0])) continue;
      if (parts[parts.length - 1] === "vibe:dessert") continue; // same as the Dessert cuisine
      const f = feat(parts[parts.length - 1]);
      if (!f) continue;
      const when = parts.length === 2 ? ctx(parts[0]) : null;
      if (parts.length === 2 && !when) continue;
      items.push({ label: f, when, weight: Math.round(w * 100) / 100 });
    }
    // Contextual patterns ("Dessert · Late night") are more telling than raw totals at equal strength.
    items.sort((a, b) => Math.abs(b.weight) + (b.when ? 0.3 : 0) - (Math.abs(a.weight) + (a.when ? 0.3 : 0)));
    return Response.json({
      loves: items.filter((i) => i.weight > 0).slice(0, 12),
      avoids: items.filter((i) => i.weight < 0).slice(0, 8),
      signals: Object.keys(profile.weights).length,
    });
  });
}
