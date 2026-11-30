import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, requireUser } from "@/lib/auth";
import { getProfiles } from "@/lib/data";

/** Live group spins this user is part of (for the "come vote" banner). */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const since = new Date(Date.now() - 3 * 3600_000).toISOString();
    const rows = await db
      .select()
      .from(schema.groupSessions)
      .where(
        and(
          eq(schema.groupSessions.householdId, user.householdId),
          inArray(schema.groupSessions.status, ["spinning", "voting"]),
          gte(schema.groupSessions.createdAt, since),
        ),
      )
      .orderBy(desc(schema.groupSessions.createdAt))
      .limit(5);
    const profiles = await getProfiles(user.householdId);
    const mine = profiles.find((p) => p.userId === user.id)?.id;
    const hostNames = Object.fromEntries(profiles.filter((p) => p.userId).map((p) => [p.userId!, p.name]));
    const sessions = rows
      .filter((r) => r.hostUserId === user.id || (mine && r.profileIds.includes(mine)))
      .map((r) => ({
        id: r.id,
        hostName: hostNames[r.hostUserId] ?? "Someone",
        isHost: r.hostUserId === user.id,
        status: r.status,
        needsMyVote: !!mine && r.status === "voting" && r.picks.some((p) => r.votes[mine]?.[p.place.id] == null),
      }));
    return Response.json({ sessions }, { headers: { "Cache-Control": "no-store" } });
  });
}
