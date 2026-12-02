import { handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { emailDelivers, originOf, sendVerifyEmail } from "@/lib/email";

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    if (user.emailVerifiedAt) return Response.json({ ok: true, delivered: true });
    await rateLimit(`verify:${user.id}`, 3, 60);
    const delivered = await sendVerifyEmail(originOf(req), user);
    if (!delivered && emailDelivers()) throw new HttpError(502, "Couldn't send the email. Check the server log for the Resend error.");
    return Response.json({ ok: true, delivered });
  });
}
