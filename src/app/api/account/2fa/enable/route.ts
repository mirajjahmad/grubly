import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { checkCode, mfaOn, newRecoveryCodes } from "@/lib/mfa";
import { checkTotp } from "@/lib/totp";

const Body = z.object({ method: z.enum(["totp", "sms", "email"]), code: z.string().min(6).max(10) });

/** Step 2: confirm the code. Turns 2FA on and returns 10 one-time recovery codes (shown once). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    await rateLimit(`mfa-setup:${user.id}`, 10, 10);
    if (mfaOn(user)) throw new HttpError(400, "Two-factor is already on");
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Enter the 6-digit code");
    const { method } = parsed.data;
    const code = parsed.data.code.replace(/\s/g, "");

    const now = new Date().toISOString();
    const patch: Partial<typeof schema.users.$inferInsert> = { mfaMethod: method, mfaEnabledAt: now };
    if (method === "totp") {
      if (!user.totpSecret) throw new HttpError(400, "Start setup first");
      if (!(await checkTotp(user.totpSecret, code))) throw new HttpError(400, "That code didn't match. Try the newest one in your app.");
      patch.phone = null;
    } else {
      const r = await checkCode(user.id, "setup", code);
      if (!r.ok) throw new HttpError(400, "That code didn't match. Check the newest message.");
      patch.totpSecret = null;
      if (method === "sms") patch.phone = r.target;
      else patch.emailVerifiedAt = user.emailVerifiedAt ?? now; // receiving the code proves the address
    }
    const { codes, hashes } = await newRecoveryCodes();
    await db.update(schema.users).set({ ...patch, recoveryCodes: hashes }).where(eq(schema.users.id, user.id));
    return Response.json({ recoveryCodes: codes });
  });
}
