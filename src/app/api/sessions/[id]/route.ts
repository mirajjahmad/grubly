import { handle, HttpError, requireUser } from "@/lib/auth";
import { cancel, getSession, toView } from "@/lib/group";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const r = await getSession(user.householdId, id);
    return Response.json(toView(r), { headers: { "Cache-Control": "no-store" } });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const r = await getSession(user.householdId, id);
    if (r.hostUserId !== user.id) throw new HttpError(403, "Only the person who started it can cancel");
    return Response.json(toView(await cancel(user.householdId, id)));
  });
}
