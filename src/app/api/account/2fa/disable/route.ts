import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { mfaOn, verifySecondFactor } from "@/lib/mfa";

/** Turning 2FA off needs your password and a current code (or a recovery code). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    await rateLimit(`mfa-disable:${user.id}`, 5, 15);
    const { password, code } = (await req.json()) as { password?: string; code?: string };
    if (!mfaOn(user)) return Response.json({ ok: true });
    if (!password || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, "Wrong password");
    if (!code || !(await verifySecondFactor(user, code, "confirm"))) throw new HttpError(401, "That code didn't work");
    await db
      .update(schema.users)
      .set({ mfaMethod: null, mfaEnabledAt: null, totpSecret: null, phone: null, recoveryCodes: null })
      .where(eq(schema.users.id, user.id));
    return Response.json({ ok: true });
  });
}
