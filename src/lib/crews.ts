import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { HttpError } from "./auth";
import { areFriends, myProfileRow, newId } from "./data";

export async function crewOrThrow(crewId: string) {
  const crew = await db.query.crews.findFirst({ where: eq(schema.crews.id, crewId) });
  if (!crew) throw new HttpError(404, "Crew not found");
  return crew;
}

/** The crew, if this user is a member (their own profile is in it). */
export async function memberCrew(userId: string, crewId: string) {
  const crew = await crewOrThrow(crewId);
  const me = await myProfileRow(userId);
  const m = await db.query.crewMembers.findFirst({ where: and(eq(schema.crewMembers.crewId, crewId), eq(schema.crewMembers.profileId, me.id)) });
  if (!m) throw new HttpError(404, "Crew not found");
  return { crew, me };
}

export async function createCrew(userId: string, name: string, emoji: string) {
  const id = newId();
  const me = await myProfileRow(userId);
  await db.insert(schema.crews).values({ id, name, emoji, ownerUserId: userId });
  await db.insert(schema.crewMembers).values({ crewId: id, profileId: me.id, addedByUserId: userId });
  return id;
}

/** Members can add themselves (via invite), their own guests, or their friends. */
export async function addMember(userId: string, crewId: string, profileId: string) {
  await memberCrew(userId, crewId);
  const p = await db.query.profiles.findFirst({ where: eq(schema.profiles.id, profileId) });
  if (!p) throw new HttpError(404, "Person not found");
  const ok = (p.userId == null && p.ownerUserId === userId) || (p.userId != null && (p.userId === userId || (await areFriends(userId, p.userId))));
  if (!ok) throw new HttpError(403, "You can add your friends and your guests. Send others an invite link.");
  await db.insert(schema.crewMembers).values({ crewId, profileId, addedByUserId: userId }).onConflictDoNothing();
}

/**
 * Owner can remove anyone. Anyone can remove themselves (leave) or their own guests.
 * If the owner leaves, ownership passes to another member with an account; an empty crew is deleted.
 */
export async function removeMember(userId: string, crewId: string, profileId: string) {
  const { crew } = await memberCrew(userId, crewId);
  const p = await db.query.profiles.findFirst({ where: eq(schema.profiles.id, profileId) });
  if (!p) return;
  const mine = p.userId === userId || (p.userId == null && p.ownerUserId === userId);
  if (crew.ownerUserId !== userId && !mine) throw new HttpError(403, "Only the crew's owner can remove other people");
  await db.delete(schema.crewMembers).where(and(eq(schema.crewMembers.crewId, crewId), eq(schema.crewMembers.profileId, profileId)));

  if (p.userId && p.userId === crew.ownerUserId) {
    const rest = await db
      .select({ userId: schema.profiles.userId })
      .from(schema.crewMembers)
      .innerJoin(schema.profiles, eq(schema.profiles.id, schema.crewMembers.profileId))
      .where(eq(schema.crewMembers.crewId, crewId));
    const heir = rest.find((r) => r.userId)?.userId;
    if (heir) await db.update(schema.crews).set({ ownerUserId: heir }).where(eq(schema.crews.id, crewId));
    else await deleteCrew(crewId);
  }
}

export async function deleteCrew(crewId: string) {
  await db.delete(schema.crewMembers).where(eq(schema.crewMembers.crewId, crewId));
  await db.delete(schema.invites).where(eq(schema.invites.crewId, crewId));
  await db.delete(schema.crews).where(eq(schema.crews.id, crewId));
}
