import { z } from "zod";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { createCrew } from "@/lib/crews";

const Body = z.object({ name: z.string().trim().min(1, "Name your crew").max(40), emoji: z.string().min(1).max(8).default("🍽️") });

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid crew");
    return Response.json({ id: await createCrew(user.id, parsed.data.name, parsed.data.emoji) });
  });
}
