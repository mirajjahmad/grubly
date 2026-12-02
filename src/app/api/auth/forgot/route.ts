import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { clientIp, handle, rateLimit } from "@/lib/auth";
import { originOf, sendResetEmail } from "@/lib/email";

/** Always answers the same way, so it can't be used to discover which emails have accounts. */
export async function POST(req: Request) {
  return handle(async () => {
    const { email: raw } = (await req.json()) as { email?: string };
    const email = raw?.trim().toLowerCase() ?? "";
    await rateLimit(`forgot-ip:${await clientIp()}`, 10, 60);
    await rateLimit(`forgot:${email}`, 3, 60);
    const user = email ? await db.query.users.findFirst({ where: eq(schema.users.email, email) }) : null;
    if (user) await sendResetEmail(originOf(req), user);
    return Response.json({ ok: true });
  });
}
