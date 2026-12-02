import { handle, HttpError, requireUser } from "@/lib/auth";
import { createProfile } from "@/lib/data";

/** Add a guest: someone without an account (they use your phone). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const { name } = (await req.json()) as { name?: string };
    if (!name?.trim()) throw new HttpError(400, "Give them a name");
    const id = await createProfile({ ownerUserId: user.id, userId: null, name: name.trim().slice(0, 40) });
    return Response.json({ id });
  });
}
