import { handle, requireUser } from "@/lib/auth";
import { removeMember } from "@/lib/crews";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; profileId: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id, profileId } = await ctx.params;
    await removeMember(user.id, id, profileId);
    return Response.json({ ok: true });
  });
}
