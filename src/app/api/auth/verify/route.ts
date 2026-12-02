import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, HttpError } from "@/lib/auth";
import { consumeEmailToken } from "@/lib/email";

export async function POST(req: Request) {
  return handle(async () => {
    const { token } = (await req.json()) as { token?: string };
    const userId = token ? await consumeEmailToken(token, "verify") : null;
    if (!userId) throw new HttpError(400, "That link has expired or was already used.");
    await db.update(schema.users).set({ emailVerifiedAt: new Date().toISOString() }).where(eq(schema.users.id, userId));
    return Response.json({ ok: true });
  });
}
