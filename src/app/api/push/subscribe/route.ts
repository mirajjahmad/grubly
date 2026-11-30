import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { newId } from "@/lib/data";
import { pushToUsers } from "@/lib/push";

const Body = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
  test: z.boolean().optional(),
});

/** Save (or move to this user) a browser push subscription. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid subscription");
    const { endpoint, keys, test } = parsed.data;
    await db
      .insert(schema.pushSubscriptions)
      .values({ id: newId(), userId: user.id, householdId: user.householdId, endpoint, p256dh: keys.p256dh, auth: keys.auth })
      .onConflictDoUpdate({
        target: schema.pushSubscriptions.endpoint,
        set: { userId: user.id, householdId: user.householdId, p256dh: keys.p256dh, auth: keys.auth },
      });
    if (test) await pushToUsers([user.id], { title: "Notifications are on 🎉", body: "Grubly will check in after meals and when your crew spins.", url: "/" });
    return Response.json({ ok: true });
  });
}

export async function DELETE(req: Request) {
  return handle(async () => {
    await requireUser();
    const { endpoint } = (await req.json()) as { endpoint?: string };
    if (endpoint) await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, endpoint));
    return Response.json({ ok: true });
  });
}
