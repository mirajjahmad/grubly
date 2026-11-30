import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { createSession, handle, HttpError } from "@/lib/auth";
import { createHousehold, createProfile, newId } from "@/lib/data";

const Body = z.object({
  name: z.string().trim().min(1).max(40),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  inviteCode: z.string().trim().toUpperCase().optional(),
});

export async function POST(req: Request) {
  return handle(async () => {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid details");
    const { name, email, password, inviteCode } = parsed.data;

    if (await db.query.users.findFirst({ where: eq(schema.users.email, email) }))
      throw new HttpError(409, "That email already has an account. Try signing in.");

    let householdId: string;
    if (inviteCode) {
      const h = await db.query.households.findFirst({ where: eq(schema.households.inviteCode, inviteCode) });
      if (!h) throw new HttpError(404, "That invite code doesn't match any crew.");
      householdId = h.id;
    } else {
      householdId = await createHousehold(`${name}'s crew`);
    }

    const id = newId();
    await db.insert(schema.users).values({ id, email, name, passwordHash: await bcrypt.hash(password, 10), householdId });
    await createProfile(householdId, name, id);
    await createSession(id);
    return Response.json({ ok: true });
  });
}
