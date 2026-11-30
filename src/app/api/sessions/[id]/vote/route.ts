import { z } from "zod";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { toView, vote } from "@/lib/group";

const Body = z.object({ profileId: z.string(), placeId: z.string(), value: z.union([z.literal(1), z.literal(-1)]) });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid vote");
    const r = await vote({ householdId: user.householdId, userId: user.id, id, ...parsed.data });
    return Response.json(toView(r));
  });
}
