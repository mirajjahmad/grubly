import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, requireUser } from "@/lib/auth";
import { ownedProfileIds } from "@/lib/data";

/** Live group spins this user is part of (for the "come vote" banner). */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const since = new Date(Date.now() - 3 * 3600_000).toISOString();
    const rows = await db
      .select({ s: schema.groupSessions })
      .from(schema.groupSessions)
      .innerJoin(schema.groupParticipants, eq(schema.groupParticipants.sessionId, schema.groupSessions.id))
      .where(
        and(
          eq(schema.groupParticipants.userId, user.id),
          inArray(schema.groupSessions.status, ["spinning", "voting"]),
          gte(schema.groupSessions.createdAt, since),
        ),
      )
      .orderBy(desc(schema.groupSessions.createdAt))
      .limit(5);
    const mine = await ownedProfileIds(user.id);
    const hostIds = [...new Set(rows.map((r) => r.s.hostUserId))];
    const hosts = hostIds.length ? await db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(inArray(schema.users.id, hostIds)) : [];
    const sessions = rows.map(({ s }) => {
      const myInParty = s.profileIds.filter((p) => mine.includes(p));
      return {
        id: s.id,
        hostName: hosts.find((h) => h.id === s.hostUserId)?.name.split(" ")[0] ?? "Someone",
        isHost: s.hostUserId === user.id,
        status: s.status,
        needsMyVote: s.status === "voting" && myInParty.some((pid) => s.picks.some((p) => s.votes[pid]?.[p.place.id] == null)),
      };
    });
    return Response.json({ sessions }, { headers: { "Cache-Control": "no-store" } });
  });
}
