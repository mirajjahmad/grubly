import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { clientIp, handle, rateLimit, requireUser } from "@/lib/auth";
import { validInvite } from "@/lib/invites";

/** Public preview so the join page can say who invited you, even before you sign in. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    await rateLimit(`invite-peek:${await clientIp()}`, 60, 15);
    const { token } = await ctx.params;
    const { invite, reason } = await validInvite(token);
    if (!invite) return Response.json({ valid: false, reason });
    const inviter = await db.query.users.findFirst({ where: eq(schema.users.id, invite.inviterUserId) });
    const crew = invite.crewId ? await db.query.crews.findFirst({ where: eq(schema.crews.id, invite.crewId) }) : null;
    return Response.json({
      valid: true,
      kind: invite.kind,
      inviterName: inviter?.name.split(" ")[0] ?? "A friend",
      crew: crew ? { name: crew.name, emoji: crew.emoji } : null,
    });
  });
}

/** The inviter can revoke a link. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { token } = await ctx.params;
    const inv = await db.query.invites.findFirst({ where: eq(schema.invites.token, token) });
    if (inv?.inviterUserId === user.id) await db.update(schema.invites).set({ revokedAt: new Date().toISOString() }).where(eq(schema.invites.token, token));
    return Response.json({ ok: true });
  });
}
