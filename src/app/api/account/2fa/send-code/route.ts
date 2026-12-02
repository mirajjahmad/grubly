import { handle, rateLimit, requireUser } from "@/lib/auth";
import { mfaHint, mfaOn, sendSecondFactor } from "@/lib/mfa";

/** Text/email methods: send a code to confirm a sensitive action (turning 2FA off, deleting the account). */
export async function POST() {
  return handle(async () => {
    const user = await requireUser();
    if (!mfaOn(user)) return Response.json({ ok: true });
    await rateLimit(`mfa-send:${user.id}`, 6, 15);
    await sendSecondFactor(user, "confirm");
    return Response.json({ ok: true, hint: mfaHint(user) });
  });
}
