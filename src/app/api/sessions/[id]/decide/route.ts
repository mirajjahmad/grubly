import { handle, HttpError, requireUser } from "@/lib/auth";
import { decide, getSession, toView } from "@/lib/group";

/** Host only: lock in a pick without waiting for every vote. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const { placeId } = (await req.json()) as { placeId?: string };
    if (!placeId) throw new HttpError(400, "Which place?");
    const r0 = await getSession(user.householdId, id);
    if (r0.hostUserId !== user.id) throw new HttpError(403, "Only the person who started it can decide early");
    return Response.json(toView(await decide({ householdId: user.householdId, id, placeId })));
  });
}
