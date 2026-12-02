import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { clientIp, destroySession, handle, HttpError, rateLimit } from "@/lib/auth";
import { consumeEmailToken } from "@/lib/email";

const Body = z.object({ token: z.string().min(10), password: z.string().min(10, "Use at least 10 characters").max(200) });

/** Sets a new password and signs out every device. 2FA stays on, so they'll still need their code. */
export async function POST(req: Request) {
  return handle(async () => {
    await rateLimit(`reset-ip:${await clientIp()}`, 10, 60);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
    const userId = await consumeEmailToken(parsed.data.token, "reset");
    if (!userId) throw new HttpError(400, "That reset link has expired or was already used. Request a new one.");
    await db
      .update(schema.users)
      .set({ passwordHash: await bcrypt.hash(parsed.data.password, 12), sessionVersion: sql`${schema.users.sessionVersion} + 1` })
      .where(eq(schema.users.id, userId));
    await destroySession();
    return Response.json({ ok: true });
  });
}
