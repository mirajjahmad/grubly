import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createSession, handle, HttpError, pendingMfaUserId, rateLimit } from "@/lib/auth";
import { mfaOn, verifySecondFactor } from "@/lib/mfa";

/** Second login step: the code from text/email/authenticator, or a one-time recovery code. */
export async function POST(req: Request) {
  return handle(async () => {
    const userId = await pendingMfaUserId();
    if (!userId) throw new HttpError(401, "Your sign-in timed out. Enter your password again.", "mfa_expired");
    await rateLimit(`mfa:${userId}`, 8, 10);
    const { code } = (await req.json()) as { code?: string };
    const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
    if (!user || !mfaOn(user) || !code) throw new HttpError(400, "Enter your code");
    if (!(await verifySecondFactor(user, code, "login"))) {
      throw new HttpError(
        401,
        user.mfaMethod === "totp" ? "That code didn't work. Codes change every 30 seconds." : "That code didn't work. Check the newest message.",
      );
    }
    await createSession(user.id, user.sessionVersion);
    return Response.json({ ok: true });
  });
}
