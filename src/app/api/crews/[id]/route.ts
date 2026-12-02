import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { deleteCrew, memberCrew } from "@/lib/crews";

const Body = z.object({ name: z.string().trim().min(1).max(40).optional(), emoji: z.string().min(1).max(8).optional() });

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const { crew } = await memberCrew(user.id, id);
    if (crew.ownerUserId !== user.id) throw new HttpError(403, "Only the owner can rename the crew");
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid crew");
    await db.update(schema.crews).set(parsed.data).where(eq(schema.crews.id, id));
    return Response.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const { crew } = await memberCrew(user.id, id);
    if (crew.ownerUserId !== user.id) throw new HttpError(403, "Only the owner can delete the crew");
    await deleteCrew(id);
    return Response.json({ ok: true });
  });
}
