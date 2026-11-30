import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { newId } from "@/lib/data";
import { REWARD } from "@/lib/engine";
import { applyLearning, rememberFeedback, resolvePlace } from "@/lib/learning";
import { scheduleNudge, usersForProfiles } from "@/lib/push";

const Body = z.object({
  spinId: z.string(),
  kind: z.enum(["veto", "accept", "reroll"]),
  placeId: z.string().optional(),
  shownPlaceIds: z.array(z.string()).max(3).optional(),
  profileIds: z.array(z.string()).optional(), // who the feedback is from; defaults to everyone in the spin
  reason: z.string().trim().max(300).optional(),
  when: z.string().optional(), // ISO for planned visit
});

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid feedback");
    const { spinId, kind, placeId, shownPlaceIds, reason, when } = parsed.data;
    const spin = await db.query.spins.findFirst({
      where: and(eq(schema.spins.id, spinId), eq(schema.spins.householdId, user.householdId)),
    });
    if (!spin) throw new HttpError(404, "Spin not found");
    const profileIds = (parsed.data.profileIds ?? spin.profileIds).filter((id) => spin.profileIds.includes(id));
    const base = { householdId: user.householdId, profileIds, ctx: spin.context };

    if (kind === "reroll") {
      for (const id of shownPlaceIds ?? spin.pickIds) {
        const place = await resolvePlace(id);
        if (place) await applyLearning({ ...base, place, reward: REWARD.reroll });
      }
      await db.insert(schema.feedback).values({ id: newId(), householdId: user.householdId, spinId, placeId: "*", kind });
      return Response.json({ ok: true });
    }

    if (!placeId) throw new HttpError(400, "Which place?");
    const place = await resolvePlace(placeId);
    if (!place) throw new HttpError(404, "Unknown place");
    await db.insert(schema.feedback).values({ id: newId(), householdId: user.householdId, spinId, placeId, kind, reason: reason ?? null });

    if (kind === "veto") {
      await applyLearning({ ...base, place, reward: REWARD.veto });
      if (reason) after(() => rememberFeedback({ ...base, place, verb: "Vetoed", text: reason }));
      return Response.json({ ok: true });
    }

    // accept: learn + put it on the calendar as a planned visit
    await applyLearning({ ...base, place, reward: REWARD.accept });
    // The options they passed over in this spin get a small nudge down (this context only matters most).
    for (const otherId of spin.pickIds.filter((id) => id !== placeId)) {
      const other = await resolvePlace(otherId);
      if (other) await applyLearning({ ...base, place: other, reward: REWARD.passed });
    }
    const visitId = newId();
    await db.insert(schema.visits).values({
      id: visitId,
      householdId: user.householdId,
      placeId,
      placeName: place.name,
      placeData: { cuisines: place.cuisines, photo: place.photo, address: place.address, primaryLabel: place.primaryLabel },
      profileIds: spin.profileIds,
      date: when ?? new Date().toISOString(),
      mode: spin.context.mode,
      ratings: {},
      note: null,
      status: "planned",
      context: { bucket: spin.context.bucket, moodIds: spin.context.moodIds, weekend: spin.context.weekend },
    });
    const users = await usersForProfiles(user.householdId, spin.profileIds, user.id);
    await scheduleNudge(user.householdId, visitId, users, when ? new Date(when) : new Date());
    return Response.json({ ok: true, visitId });
  });
}
