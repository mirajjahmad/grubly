import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createSession, handle, HttpError } from "@/lib/auth";

export async function POST(req: Request) {
  return handle(async () => {
    const { email, password } = (await req.json()) as { email?: string; password?: string };
    const user = email ? await db.query.users.findFirst({ where: eq(schema.users.email, email.trim().toLowerCase()) }) : null;
    if (!user || !password || !(await bcrypt.compare(password, user.passwordHash)))
      throw new HttpError(401, "Email or password doesn't match.");
    await createSession(user.id);
    return Response.json({ ok: true });
  });
}
