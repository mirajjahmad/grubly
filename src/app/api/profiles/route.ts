import { handle, HttpError, requireUser } from "@/lib/auth";
import { createProfile } from "@/lib/data";

// Adds a profile for someone without their own login (e.g. a partner using your phone).
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const { name } = (await req.json()) as { name?: string };
    if (!name?.trim()) throw new HttpError(400, "Give them a name");
    const id = await createProfile(user.householdId, name.trim().slice(0, 40), null);
    return Response.json({ id });
  });
}
