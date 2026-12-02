import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, requireUser } from "@/lib/auth";

/** Unfriend. Shared crews stay as they are (you'll still see each other there). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ userId: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { userId } = await ctx.params;
    const [userA, userB] = [user.id, userId].sort();
    await db.delete(schema.friendships).where(and(eq(schema.friendships.userA, userA), eq(schema.friendships.userB, userB)));
    return Response.json({ ok: true });
  });
}
