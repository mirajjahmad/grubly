import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { createSession, handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { PASSWORD } from "@/lib/schemas";

const Body = z.object({ current: z.string(), next: PASSWORD });

/** Change password. Signs out every other device. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    await rateLimit(`password:${user.id}`, 5, 15);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid password");
    if (!(await bcrypt.compare(parsed.data.current, user.passwordHash))) throw new HttpError(401, "Your current password is wrong");
    const sv = user.sessionVersion + 1;
    await db.update(schema.users).set({ passwordHash: await bcrypt.hash(parsed.data.next, 12), sessionVersion: sv }).where(eq(schema.users.id, user.id));
    await createSession(user.id, sv);
    return Response.json({ ok: true });
  });
}
