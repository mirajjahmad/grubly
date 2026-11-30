import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { GroupStatus } from "@/db/schema";
import { HttpError } from "./auth";
import { getProfiles, newId } from "./data";
import { REWARD } from "./engine";
import { applyLearning, resolvePlace } from "./learning";
import { pushToUsers, scheduleNudge, usersForProfiles } from "./push";
import { runSpin, SpinInput } from "./spin";
import type { Pick } from "./types";

type Row = typeof schema.groupSessions.$inferSelect;

export const VOTE_YES = 0.4;

export interface GroupView {
  id: string;
  status: GroupStatus;
  round: number;
  hostUserId: string;
  profileIds: string[];
  picks: Pick[];
  teaser: string | null;
  votes: Record<string, Record<string, number>>;
  winnerPlaceId: string | null;
  visitId: string | null;
  error: string | null;
  mode: string;
  deadlocked: boolean;
}

export function toView(r: Row): GroupView {
  return {
    id: r.id,
    status: r.status,
    round: r.round,
    hostUserId: r.hostUserId,
    profileIds: r.profileIds,
    picks: r.picks,
    teaser: r.teaser,
    votes: r.votes,
    winnerPlaceId: r.winnerPlaceId,
    visitId: r.visitId,
    error: r.error,
    mode: String((r.input as { mode?: string }).mode ?? "delivery"),
    deadlocked: r.status === "voting" && allVoted(r) && !bestPick(r),
  };
}

export async function getSession(householdId: string, id: string) {
  const r = await db.query.groupSessions.findFirst({
    where: and(eq(schema.groupSessions.id, id), eq(schema.groupSessions.householdId, householdId)),
  });
  if (!r) throw new HttpError(404, "That group spin doesn't exist anymore");
  return r;
}

/** Optimistic write: only applies if nobody else updated the row since we read it. */
async function save(r: Row, patch: Partial<Row>): Promise<boolean> {
  const rows = await db
    .update(schema.groupSessions)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.groupSessions.id, r.id), eq(schema.groupSessions.updatedAt, r.updatedAt)))
    .returning({ id: schema.groupSessions.id });
  return rows.length > 0;
}

/** Retry a read-modify-write a few times if votes collide. */
async function mutate(householdId: string, id: string, fn: (r: Row) => Partial<Row> | null): Promise<Row> {
  for (let i = 0; i < 5; i++) {
    const r = await getSession(householdId, id);
    const patch = fn(r);
    if (!patch) return r;
    if (await save(r, patch)) return { ...r, ...patch };
  }
  throw new HttpError(409, "Lots of votes at once. Try again.");
}

function allVoted(r: Row) {
  return r.picks.length > 0 && r.profileIds.every((pid) => r.picks.every((p) => r.votes[pid]?.[p.place.id] != null));
}

/** Best pick nobody vetoed, most yeses first, ties broken by the original ranking. */
function bestPick(r: Row): Pick | null {
  let best: Pick | null = null;
  let bestScore = -Infinity;
  r.picks.forEach((p, i) => {
    const votes = r.profileIds.map((pid) => r.votes[pid]?.[p.place.id] ?? 0);
    if (votes.some((v) => v < 0)) return;
    const score = votes.filter((v) => v > 0).length * 10 - i;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  });
  return best;
}

/** Run Scout -> Taste -> Curate for this session's current round. */
export async function runRound(householdId: string, id: string) {
  const r = await getSession(householdId, id);
  try {
    const input = SpinInput.parse({ ...r.input, excludePlaceIds: r.shownIds.slice(-200) });
    const result = await runSpin({ householdId }, input);
    await mutate(householdId, id, (cur) =>
      cur.status !== "spinning"
        ? null
        : {
            status: "voting",
            spinId: result.spinId,
            picks: result.picks,
            teaser: result.teaser,
            votes: {},
            shownIds: [...cur.shownIds, ...result.picks.map((p) => p.place.id)],
          },
    );
  } catch (e) {
    await mutate(householdId, id, () => ({ status: "failed", error: e instanceof Error ? e.message : "Spin failed" }));
  }
}

export async function canVoteFor(householdId: string, userId: string, hostUserId: string, profileId: string) {
  const profiles = await getProfiles(householdId);
  const p = profiles.find((x) => x.id === profileId);
  if (!p) return false;
  // Your own profile, or profiles without a login (they're on the host's phone).
  return p.userId === userId || (p.userId == null && hostUserId === userId);
}

export async function vote(args: { householdId: string; userId: string; id: string; profileId: string; placeId: string; value: 1 | -1 }) {
  const r0 = await getSession(args.householdId, args.id);
  if (r0.status !== "voting") throw new HttpError(400, "Voting is closed for this round");
  if (!r0.profileIds.includes(args.profileId)) throw new HttpError(400, "That person isn't in this spin");
  if (!r0.picks.some((p) => p.place.id === args.placeId)) throw new HttpError(400, "That place isn't on the shortlist");
  if (!(await canVoteFor(args.householdId, args.userId, r0.hostUserId, args.profileId))) throw new HttpError(403, "You can only vote for yourself");

  const prev = r0.votes[args.profileId]?.[args.placeId];
  const r = await mutate(args.householdId, args.id, (cur) =>
    cur.status !== "voting"
      ? null
      : { votes: { ...cur.votes, [args.profileId]: { ...(cur.votes[args.profileId] ?? {}), [args.placeId]: args.value } } },
  );

  // Learn from the vote (only the change, if they flip it).
  if (prev !== args.value && r.spinId) {
    const spin = await db.query.spins.findFirst({ where: eq(schema.spins.id, r.spinId) });
    const place = await resolvePlace(args.placeId);
    if (spin && place) {
      const reward = (v: number | undefined) => (v === 1 ? VOTE_YES : v === -1 ? REWARD.veto : 0);
      await applyLearning({ householdId: args.householdId, profileIds: [args.profileId], place, ctx: spin.context, reward: reward(args.value) - reward(prev) });
    }
  }

  if (allVoted(r)) {
    const winner = bestPick(r);
    if (winner) return decide({ householdId: args.householdId, id: args.id, placeId: winner.place.id });
  }
  return r;
}

export async function decide(args: { householdId: string; id: string; placeId: string }) {
  let decidedNow = false;
  const r = await mutate(args.householdId, args.id, (cur) => {
    if (cur.status !== "voting") return null;
    if (!cur.picks.some((p) => p.place.id === args.placeId)) throw new HttpError(400, "That place isn't on the shortlist");
    decidedNow = true;
    return { status: "decided", winnerPlaceId: args.placeId, visitId: newId() };
  });
  if (!decidedNow || !r.visitId) return r;

  const pick = r.picks.find((p) => p.place.id === args.placeId)!;
  const spin = r.spinId ? await db.query.spins.findFirst({ where: eq(schema.spins.id, r.spinId) }) : null;
  if (spin) {
    await applyLearning({ householdId: args.householdId, profileIds: r.profileIds, place: pick.place, ctx: spin.context, reward: REWARD.accept });
    await db.insert(schema.visits).values({
      id: r.visitId,
      householdId: args.householdId,
      placeId: pick.place.id,
      placeName: pick.place.name,
      placeData: { cuisines: pick.place.cuisines, photo: pick.place.photo, address: pick.place.address, primaryLabel: pick.place.primaryLabel },
      profileIds: r.profileIds,
      date: new Date().toISOString(),
      mode: spin.context.mode,
      ratings: {},
      note: null,
      status: "planned",
      context: { bucket: spin.context.bucket, moodIds: spin.context.moodIds, weekend: spin.context.weekend },
    });
  }
  const users = await usersForProfiles(args.householdId, r.profileIds, r.hostUserId);
  await scheduleNudge(args.householdId, r.visitId, users, new Date());
  await pushToUsers(users, {
    title: `It's decided: ${pick.place.name} 🎉`,
    body: pick.headline,
    url: `/together/${r.id}`,
    tag: `group-${r.id}`,
  });
  return r;
}

export async function respin(householdId: string, id: string) {
  const r = await mutate(householdId, id, (cur) =>
    cur.status !== "voting" && cur.status !== "failed" ? null : { status: "spinning", round: cur.round + 1, votes: {}, picks: [], error: null },
  );
  return r;
}

export async function createSession(args: { householdId: string; hostUserId: string; hostName: string; input: Record<string, unknown>; profileIds: string[] }) {
  const id = newId();
  await db.insert(schema.groupSessions).values({
    id,
    householdId: args.householdId,
    hostUserId: args.hostUserId,
    profileIds: args.profileIds,
    input: args.input,
    status: "spinning",
    picks: [],
    votes: {},
    shownIds: [],
  });
  const others = (await usersForProfiles(args.householdId, args.profileIds)).filter((u) => u !== args.hostUserId);
  await pushToUsers(others, {
    title: `${args.hostName} started a group spin 🎰`,
    body: "Tap to vote on where you're eating.",
    url: `/together/${id}`,
    tag: `group-${id}`,
  });
  return id;
}

export async function cancel(householdId: string, id: string) {
  return mutate(householdId, id, (cur) => (cur.status === "decided" ? null : { status: "cancelled" }));
}
