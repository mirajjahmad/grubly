import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { HttpError } from "./auth";
import { addFriendship, myProfileRow } from "./data";

export async function validInvite(token: string) {
  const inv = await db.query.invites.findFirst({ where: eq(schema.invites.token, token) });
  if (!inv || inv.revokedAt) return { invite: null, reason: "This invite link isn't valid." };
  if (inv.expiresAt < new Date().toISOString()) return { invite: null, reason: "This invite link has expired. Ask for a new one." };
  if (inv.uses >= inv.maxUses) return { invite: null, reason: "This invite link has been used too many times. Ask for a new one." };
  if (inv.kind === "crew" && inv.crewId && !(await db.query.crews.findFirst({ where: eq(schema.crews.id, inv.crewId) })))
    return { invite: null, reason: "That crew doesn't exist anymore." };
  return { invite: inv, reason: null };
}

/** Accept: become friends with the inviter, and join the crew for crew invites. */
export async function acceptInvite(userId: string, token: string) {
  const { invite, reason } = await validInvite(token);
  if (!invite) throw new HttpError(400, reason ?? "Invalid invite");
  if (invite.inviterUserId === userId && invite.kind === "friend") throw new HttpError(400, "That's your own invite link. Send it to a friend!");
  await addFriendship(userId, invite.inviterUserId);
  let crewId: string | null = null;
  if (invite.kind === "crew" && invite.crewId) {
    const me = await myProfileRow(userId);
    await db.insert(schema.crewMembers).values({ crewId: invite.crewId, profileId: me.id, addedByUserId: invite.inviterUserId }).onConflictDoNothing();
    crewId = invite.crewId;
  }
  await db.update(schema.invites).set({ uses: sql`${schema.invites.uses} + 1` }).where(eq(schema.invites.token, token));
  return { kind: invite.kind, crewId };
}
