import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { newId } from "@/lib/data";
import { MoodBody } from "@/lib/schemas";


export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = MoodBody.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid mood");
    const id = newId();
    await db.insert(schema.moods).values({ ...parsed.data, id, householdId: user.householdId, builtIn: false });
    return Response.json({ id });
  });
}
