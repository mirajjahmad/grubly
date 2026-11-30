import "server-only";
import { and, eq, inArray, isNull, lte } from "drizzle-orm";
import * as webpush from "web-push";
import { db, schema } from "@/db";
import { newId } from "./data";

export const pushPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;
export const hasPush = () => Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let configured = false;
function configure() {
  if (configured || !hasPush()) return hasPush();
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:grubly@example.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string; // where tapping the notification goes
  tag?: string; // same tag replaces an older notification
}

/** Send to every device of the given users. Dead subscriptions are cleaned up. */
export async function pushToUsers(userIds: string[], payload: PushPayload) {
  if (!userIds.length || !configure()) return 0;
  const subs = await db.select().from(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.userId, [...new Set(userIds)]));
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 6 });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, s.id));
        else console.warn("push failed", status, e);
      }
    }),
  );
  return sent;
}

/** Users with a login whose profile is in this party (plus whoever started it). */
export async function usersForProfiles(householdId: string, profileIds: string[], alsoUserId?: string) {
  const rows = profileIds.length
    ? await db
        .select({ userId: schema.profiles.userId })
        .from(schema.profiles)
        .where(and(eq(schema.profiles.householdId, householdId), inArray(schema.profiles.id, profileIds)))
    : [];
  const ids = rows.map((r) => r.userId).filter(Boolean) as string[];
  if (alsoUserId) ids.push(alsoUserId);
  return [...new Set(ids)];
}

export const NUDGE_DELAY_MIN = 60;

export async function scheduleNudge(householdId: string, visitId: string, userIds: string[], when: Date) {
  await db.insert(schema.nudges).values({
    id: newId(),
    householdId,
    visitId,
    userIds,
    sendAt: new Date(when.getTime() + NUDGE_DELAY_MIN * 60_000).toISOString(),
  });
}

let sweeping = false;
/** Send every nudge that's due. Called by the cron route and opportunistically by busy routes. */
export async function sendDueNudges() {
  if (sweeping) return 0;
  sweeping = true;
  try {
    const due = await db
      .select()
      .from(schema.nudges)
      .where(and(isNull(schema.nudges.sentAt), lte(schema.nudges.sendAt, new Date().toISOString())))
      .limit(50);
    let sent = 0;
    for (const n of due) {
      // Mark first so a slow push can't double-send.
      await db.update(schema.nudges).set({ sentAt: new Date().toISOString() }).where(eq(schema.nudges.id, n.id));
      const visit = await db.query.visits.findFirst({ where: eq(schema.visits.id, n.visitId) });
      if (!visit || visit.status !== "planned") continue; // already rated, skipped or deleted
      sent += await pushToUsers(n.userIds, {
        title: `How was ${visit.placeName}? 🍽️`,
        body: "Two taps to rate it. Grubly gets smarter every time.",
        url: `/?rate=${visit.id}`,
        tag: `rate-${visit.id}`,
      });
    }
    return sent;
  } finally {
    sweeping = false;
  }
}
