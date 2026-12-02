import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { clearRateLimit, clientIp, createSession, handle, HttpError, rateLimit, startMfa } from "@/lib/auth";
import { mfaHint, mfaOn, sendSecondFactor } from "@/lib/mfa";

// Compared against when the email doesn't exist, so response time doesn't reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

export async function POST(req: Request) {
  return handle(async () => {
    const { email: rawEmail, password } = (await req.json()) as { email?: string; password?: string };
    const email = rawEmail?.trim().toLowerCase() ?? "";
    await rateLimit(`login-ip:${await clientIp()}`, 30, 15);
    await rateLimit(`login:${email}`, 8, 15);

    const user = email ? await db.query.users.findFirst({ where: eq(schema.users.email, email) }) : null;
    const ok = await bcrypt.compare(password ?? "", user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, "Email or password doesn't match.");
    await clearRateLimit(`login:${email}`);

    if (mfaOn(user)) {
      await startMfa(user.id);
      await rateLimit(`mfa-send:${user.id}`, 6, 15);
      await sendSecondFactor(user, "login");
      return Response.json({ mfa: true, method: user.mfaMethod, hint: mfaHint(user) });
    }
    await createSession(user.id, user.sessionVersion);
    return Response.json({ ok: true });
  });
}
