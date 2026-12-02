import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, randomToken, requireUser } from "@/lib/auth";
import { memberCrew } from "@/lib/crews";
import { originOf } from "@/lib/email";

const Body = z.object({ kind: z.enum(["friend", "crew"]), crewId: z.string().optional() });
const DAYS = 7;
const USES = 25;

/** Create a shareable link. Crew links add the person to the crew and make you friends. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid invite");
    const { kind, crewId } = parsed.data;
    if (kind === "crew") {
      if (!crewId) throw new HttpError(400, "Which crew?");
      await memberCrew(user.id, crewId);
    }
    const token = randomToken(18);
    await db.insert(schema.invites).values({
      token,
      kind,
      inviterUserId: user.id,
      crewId: kind === "crew" ? crewId! : null,
      expiresAt: new Date(Date.now() + DAYS * 86400_000).toISOString(),
      maxUses: USES,
    });
    return Response.json({ url: `${originOf(req)}/join/${token}`, expiresInDays: DAYS });
  });
}
