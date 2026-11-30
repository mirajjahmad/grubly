import { after } from "next/server";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { getSession, respin, runRound, toView } from "@/lib/group";

/** Host only: throw out this shortlist and spin a fresh one (shown places are excluded). */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const r0 = await getSession(user.householdId, id);
    if (r0.hostUserId !== user.id) throw new HttpError(403, "Only the person who started it can re-spin");
    const r = await respin(user.householdId, id);
    if (r.status === "spinning") after(() => runRound(user.householdId, id));
    return Response.json(toView(r));
  });
}
