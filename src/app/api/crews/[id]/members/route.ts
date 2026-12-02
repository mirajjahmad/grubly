import { handle, HttpError, requireUser } from "@/lib/auth";
import { addMember } from "@/lib/crews";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const { profileId } = (await req.json()) as { profileId?: string };
    if (!profileId) throw new HttpError(400, "Who should be added?");
    await addMember(user.id, id, profileId);
    return Response.json({ ok: true });
  });
}
