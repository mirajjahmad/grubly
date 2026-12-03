import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, requireUser } from "@/lib/auth";

/** The guide has been shown: don't pop it up automatically again. */
export async function POST() {
  return handle(async () => {
    const user = await requireUser();
    if (!user.tutorialSeenAt) await db.update(schema.users).set({ tutorialSeenAt: new Date().toISOString() }).where(eq(schema.users.id, user.id));
    return Response.json({ ok: true });
  });
}
