import bcrypt from "bcryptjs";
import { and, eq, inArray, ne, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { destroySession, handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { mfaOn, verifySecondFactor } from "@/lib/mfa";

/** Permanently delete your account, your profile, guests, moods and crew memberships. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    await rateLimit(`delete:${user.id}`, 5, 15);
    const { password, code } = (await req.json()) as { password?: string; code?: string };
    if (!password || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, "Wrong password");
    if (mfaOn(user) && (!code || !(await verifySecondFactor(user, code, "confirm")))) throw new HttpError(401, "Enter a current 2FA code");

    const owned = await db.select({ id: schema.profiles.id }).from(schema.profiles).where(eq(schema.profiles.ownerUserId, user.id));
    const profileIds = owned.map((p) => p.id);

    // Crews you own: hand them to another member with an account, or delete them if nobody's left.
    const myCrews = await db.select().from(schema.crews).where(eq(schema.crews.ownerUserId, user.id));
    for (const crew of myCrews) {
      const others = await db
        .select({ userId: schema.profiles.userId })
        .from(schema.crewMembers)
        .innerJoin(schema.profiles, eq(schema.profiles.id, schema.crewMembers.profileId))
        .where(and(eq(schema.crewMembers.crewId, crew.id), ne(schema.profiles.ownerUserId, user.id)));
      const heir = others.find((o) => o.userId)?.userId;
      if (heir) await db.update(schema.crews).set({ ownerUserId: heir }).where(eq(schema.crews.id, crew.id));
      else {
        await db.delete(schema.crewMembers).where(eq(schema.crewMembers.crewId, crew.id));
        await db.delete(schema.invites).where(eq(schema.invites.crewId, crew.id));
        await db.delete(schema.crews).where(eq(schema.crews.id, crew.id));
      }
    }
    if (profileIds.length) {
      await db.delete(schema.crewMembers).where(inArray(schema.crewMembers.profileId, profileIds));
      await db.delete(schema.visitProfiles).where(inArray(schema.visitProfiles.profileId, profileIds));
      await db.delete(schema.profiles).where(inArray(schema.profiles.id, profileIds));
    }
    await db.delete(schema.friendships).where(or(eq(schema.friendships.userA, user.id), eq(schema.friendships.userB, user.id)));
    await db.delete(schema.invites).where(eq(schema.invites.inviterUserId, user.id));
    await db.delete(schema.moods).where(eq(schema.moods.ownerUserId, user.id));
    await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, user.id));
    await db.delete(schema.groupParticipants).where(eq(schema.groupParticipants.userId, user.id));
    await db.delete(schema.emailTokens).where(eq(schema.emailTokens.userId, user.id));
    await db.delete(schema.users).where(eq(schema.users.id, user.id));
    await destroySession();
    return Response.json({ ok: true });
  });
}
