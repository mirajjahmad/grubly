import { handle, requireUser } from "@/lib/auth";
import { acceptInvite } from "@/lib/invites";

export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { token } = await ctx.params;
    return Response.json(await acceptInvite(user.id, token));
  });
}
