import { z } from "zod";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { insertVisit, newId, ownedProfileIds, usableProfiles, visitsFor } from "@/lib/data";
import { ratingReward, timeBucket } from "@/lib/engine";
import { applyLearning, manualPlace } from "@/lib/learning";

/** Your calendar: visits you or your guests were at. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    const from = url.searchParams.get("from") ?? new Date(Date.now() - 45 * 86400_000).toISOString();
    const to = url.searchParams.get("to") ?? new Date(Date.now() + 45 * 86400_000).toISOString();
    const visits = await visitsFor(await ownedProfileIds(user.id), from, to);
    return Response.json({ visits: visits.reverse() });
  });
}

const Body = z.object({
  placeName: z.string().trim().min(1).max(80),
  cuisines: z.array(z.string()).max(4),
  date: z.string(),
  mode: z.enum(["delivery", "pickup", "dinein"]),
  profileIds: z.array(z.string()).min(1),
  ratings: z.record(z.string(), z.number().int().min(1).max(5)).default({}),
  note: z.string().trim().max(300).optional(),
  hour: z.number().int().min(0).max(23).optional(),
});

/** Log a visit by hand (e.g. somewhere you went without spinning). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid visit");
    const v = parsed.data;
    await usableProfiles(user.id, v.profileIds); // everyone listed must be someone you know
    const owned = new Set(await ownedProfileIds(user.id));
    const ratings = Object.fromEntries(Object.entries(v.ratings).filter(([pid]) => owned.has(pid) && v.profileIds.includes(pid)));
    const id = newId();
    const placeId = `manual-${v.placeName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const d = new Date(v.date);
    const ctx = { bucket: timeBucket(v.hour ?? 19), moodIds: [] as string[], weekend: d.getDay() === 0 || d.getDay() === 6 };
    await insertVisit({
      id,
      createdByUserId: user.id,
      placeId,
      placeName: v.placeName,
      placeData: { cuisines: v.cuisines, photo: null, address: "", primaryLabel: "" },
      profileIds: v.profileIds,
      date: d.toISOString(),
      mode: v.mode,
      ratings,
      note: v.note ?? null,
      status: "done",
      context: ctx,
    });
    const place = manualPlace(placeId, v.placeName, v.cuisines);
    for (const [pid, stars] of Object.entries(ratings)) {
      await applyLearning({ profileIds: [pid], place, ctx: { ...ctx, mode: v.mode }, reward: ratingReward(stars) });
    }
    return Response.json({ id });
  });
}
