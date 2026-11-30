import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { MoodBody } from "@/lib/schemas";

const where = (id: string, householdId: string) => and(eq(schema.moods.id, id), eq(schema.moods.householdId, householdId));

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const parsed = MoodBody.partial().safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid mood");
    await db.update(schema.moods).set(parsed.data).where(where(id, user.householdId));
    return Response.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    await db.delete(schema.moods).where(where(id, user.householdId));
    return Response.json({ ok: true });
  });
}
