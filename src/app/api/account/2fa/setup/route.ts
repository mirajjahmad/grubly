import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { maskEmail, maskPhone, mfaOn, normalizePhone, sendCode } from "@/lib/mfa";
import { newTotpSecret, totpQr } from "@/lib/totp";

const Body = z.object({ method: z.enum(["totp", "sms", "email"]), phone: z.string().max(30).optional() });

/** Step 1 of turning on 2FA: a QR code for authenticator apps, or a code sent by text/email. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    if (mfaOn(user)) throw new HttpError(400, "Two-factor is already on. Turn it off first to switch methods.");
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Pick a method");
    const { method } = parsed.data;

    if (method === "totp") {
      const { secret, encrypted } = newTotpSecret();
      await db.update(schema.users).set({ totpSecret: encrypted }).where(eq(schema.users.id, user.id));
      const { qr } = await totpQr(secret, user.email);
      return Response.json({ method, qr, secret });
    }

    await rateLimit(`mfa-setup-send:${user.id}`, 5, 15);
    if (method === "sms") {
      const phone = normalizePhone(parsed.data.phone ?? "");
      if (!phone) throw new HttpError(400, "Enter a mobile number, e.g. (555) 123-4567 or +44 7700 900123");
      await sendCode(user.id, "setup", "sms", phone);
      return Response.json({ method, sentTo: maskPhone(phone) });
    }
    await sendCode(user.id, "setup", "email", user.email);
    return Response.json({ method, sentTo: maskEmail(user.email) });
  });
}
