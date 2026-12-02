import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { clientIp, createSession, handle, HttpError, rateLimit } from "@/lib/auth";
import { bootstrapUser, defaultSettings, newId } from "@/lib/data";
import { originOf, sendVerifyEmail } from "@/lib/email";
import { PASSWORD } from "@/lib/schemas";

const Body = z.object({
  name: z.string().trim().min(1, "What should we call you?").max(40),
  email: z.string().trim().toLowerCase().email("That email doesn't look right"),
  password: PASSWORD,
});

export async function POST(req: Request) {
  return handle(async () => {
    await rateLimit(`signup-ip:${await clientIp()}`, 10, 60);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid details");
    const { name, email, password } = parsed.data;

    if (await db.query.users.findFirst({ where: eq(schema.users.email, email) }))
      throw new HttpError(409, "That email already has an account. Try signing in.");

    const id = newId();
    await db.insert(schema.users).values({ id, email, name, passwordHash: await bcrypt.hash(password, 12), settings: defaultSettings() });
    await bootstrapUser(id, name);
    await createSession(id, 1);
    await sendVerifyEmail(originOf(req), { id, email, name });
    return Response.json({ ok: true });
  });
}
