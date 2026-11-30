import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { REWARD, ratingReward } from "@/lib/engine";
import { applyLearning, rememberFeedback, resolvePlace } from "@/lib/learning";

const Body = z.object({
  status: z.enum(["planned", "done", "skipped"]).optional(),
  ratings: z.record(z.string(), z.number().int().min(1).max(5)).optional(),
  note: z.string().trim().max(300).optional(),
  date: z.string().optional(),
});

const where = (id: string, hid: string) => and(eq(schema.visits.id, id), eq(schema.visits.householdId, hid));

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const visit = await db.query.visits.findFirst({ where: where(id, user.householdId) });
    if (!visit) throw new HttpError(404, "Visit not found");
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid update");
    const body = parsed.data;

    const ratings = { ...visit.ratings, ...(body.ratings ?? {}) };
    const status = body.status ?? (body.ratings ? "done" : visit.status);
    await db
      .update(schema.visits)
      .set({ status, ratings, note: body.note ?? visit.note, date: body.date ?? visit.date })
      .where(where(id, user.householdId));

    const place = await resolvePlace(visit.placeId, { name: visit.placeName, cuisines: visit.placeData.cuisines });
    const vctx = { bucket: visit.context?.bucket ?? "dinner", weekend: visit.context?.weekend ?? false, moodIds: visit.context?.moodIds ?? [], mode: visit.mode };
    if (place) {
      // Confirming you actually went is a strong positive signal.
      if (status === "done" && visit.status === "planned")
        await applyLearning({ householdId: user.householdId, profileIds: visit.profileIds, place, ctx: vctx, reward: REWARD.visited - REWARD.accept });
      // New or changed star ratings: learn the difference from the previous rating.
      for (const [pid, stars] of Object.entries(body.ratings ?? {})) {
        const prev = visit.ratings[pid];
        const delta = ratingReward(stars) - (prev ? ratingReward(prev) : 0);
        if (delta) await applyLearning({ householdId: user.householdId, profileIds: [pid], place, ctx: vctx, reward: delta });
      }
      if (body.note && body.note !== visit.note) {
        const stars = Object.values(ratings);
        const verb = stars.length ? `Rated ${stars.join("/")}★ after visiting` : "Visited";
        after(() => rememberFeedback({ householdId: user.householdId, profileIds: visit.profileIds, place, ctx: vctx, verb, text: body.note! }));
      }
    }
    return Response.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    await db.delete(schema.visits).where(where(id, user.householdId));
    return Response.json({ ok: true });
  });
}
