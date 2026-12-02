import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, HttpError, pendingMfaUserId, rateLimit } from "@/lib/auth";
import { mfaHint, sendSecondFactor } from "@/lib/mfa";

/** Text/email methods: send another sign-in code. */
export async function POST() {
  return handle(async () => {
    const userId = await pendingMfaUserId();
    if (!userId) throw new HttpError(401, "Your sign-in timed out. Enter your password again.", "mfa_expired");
    await rateLimit(`mfa-send:${userId}`, 6, 15);
    const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
    if (!user) throw new HttpError(401, "Sign in again");
    await sendSecondFactor(user, "login");
    return Response.json({ ok: true, hint: mfaHint(user) });
  });
}
