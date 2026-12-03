import { after } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { visibleVisit } from "@/lib/data";
import { REWARD, ratingReward } from "@/lib/engine";
import { applyLearning, rememberFeedback, resolvePlace } from "@/lib/learning";

const Body = z.object({
  status: z.enum(["planned", "done", "skipped"]).optional(),
  ratings: z.record(z.string(), z.number().int().min(1).max(5)).optional(),
  note: z.string().trim().max(300).optional(),
  dishes: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  date: z.string().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const { visit, owned } = await visibleVisit(user.id, id);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid update");
    const body = parsed.data;

    // You can only rate for yourself and your guests.
    const newRatings = Object.fromEntries(Object.entries(body.ratings ?? {}).filter(([pid]) => owned.includes(pid) && visit.profileIds.includes(pid)));
    const ratings = { ...visit.ratings, ...newRatings };
    const status = body.status ?? (Object.keys(newRatings).length ? "done" : visit.status);
    await db
      .update(schema.visits)
      .set({ status, ratings, note: body.note ?? visit.note, dishes: body.dishes ?? visit.dishes, date: body.date ?? visit.date })
      .where(eq(schema.visits.id, id));

    const place = await resolvePlace(visit.placeId, { name: visit.placeName, cuisines: visit.placeData.cuisines });
    const vctx = { bucket: visit.context?.bucket ?? "dinner", weekend: visit.context?.weekend ?? false, moodIds: visit.context?.moodIds ?? [], mode: visit.mode };
    if (place) {
      const mine = visit.profileIds.filter((p) => owned.includes(p));
      if (status === "done" && visit.status === "planned" && mine.length)
        await applyLearning({ profileIds: mine, place, ctx: vctx, reward: REWARD.visited - REWARD.accept });
      for (const [pid, stars] of Object.entries(newRatings)) {
        const prev = visit.ratings[pid];
        const delta = ratingReward(stars) - (prev ? ratingReward(prev) : 0);
        if (delta) await applyLearning({ profileIds: [pid], place, ctx: vctx, reward: delta });
      }
      if (body.note && body.note !== visit.note && mine.length) {
        const stars = Object.values(ratings);
        const verb = stars.length ? `Rated ${stars.join("/")}★ after visiting` : "Visited";
        after(() => rememberFeedback({ userId: user.id, profileIds: mine, place, ctx: vctx, verb, text: body.note! }));
      }
    }
    return Response.json({ ok: true });
  });
}

/** The person who logged it can delete it; anyone else just removes themselves (and their guests) from it. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const { visit, owned } = await visibleVisit(user.id, id);
    if (visit.createdByUserId === user.id) {
      await db.delete(schema.visitProfiles).where(eq(schema.visitProfiles.visitId, id));
      await db.delete(schema.visits).where(eq(schema.visits.id, id));
    } else {
      const rest = visit.profileIds.filter((p) => !owned.includes(p));
      await db.update(schema.visits).set({ profileIds: rest }).where(eq(schema.visits.id, id));
      const mine = visit.profileIds.filter((p) => owned.includes(p));
      if (mine.length)
        await db.delete(schema.visitProfiles).where(and(eq(schema.visitProfiles.visitId, id), inArray(schema.visitProfiles.profileId, mine)));
    }
    return Response.json({ ok: true });
  });
}
