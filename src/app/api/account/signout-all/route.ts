import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createSession, handle, requireUser } from "@/lib/auth";

/** Sign out every other device; this one stays signed in. */
export async function POST() {
  return handle(async () => {
    const user = await requireUser();
    const sv = user.sessionVersion + 1;
    await db.update(schema.users).set({ sessionVersion: sv }).where(eq(schema.users.id, user.id));
    await createSession(user.id, sv);
    return Response.json({ ok: true });
  });
}
