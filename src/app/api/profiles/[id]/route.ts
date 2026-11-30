import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { getProfile, newId } from "@/lib/data";

const BaselineSchema = z.object({
  loves: z.array(z.string()).max(40),
  likes: z.array(z.string()).max(40),
  dislikes: z.array(z.string()).max(40),
  dietary: z.array(z.string()).max(10),
  spice: z.number().min(0).max(3),
  priceMin: z.number().int().min(1).max(4),
  priceMax: z.number().int().min(1).max(4),
  maxDistanceKm: z.number().min(0.5).max(50),
  adventurousness: z.number().min(0).max(1),
  favoriteModes: z.array(z.enum(["delivery", "pickup", "dinein"])),
  pickiness: z.number().min(0).max(1),
});

const Body = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  emoji: z.string().min(1).max(8).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  baseline: BaselineSchema.optional(),
  onboarded: z.boolean().optional(),
  addNote: z.string().trim().min(2).max(200).optional(),
  removeNoteId: z.string().optional(),
  resetLearning: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const profile = await getProfile(user.householdId, id);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid profile");
    const { addNote, removeNoteId, resetLearning, ...fields } = parsed.data;

    let notes = profile.notes;
    if (addNote) notes = [...notes, { id: newId(), text: addNote, source: "manual" as const, createdAt: new Date().toISOString() }];
    if (removeNoteId) notes = notes.filter((n) => n.id !== removeNoteId);

    await db
      .update(schema.profiles)
      .set({ ...fields, notes, ...(resetLearning ? { weights: {} } : {}) })
      .where(and(eq(schema.profiles.id, id), eq(schema.profiles.householdId, user.householdId)));
    return Response.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const profile = await getProfile(user.householdId, id);
    if (profile.userId) throw new HttpError(400, "Profiles tied to a login can't be deleted here.");
    await db.delete(schema.profiles).where(and(eq(schema.profiles.id, id), eq(schema.profiles.householdId, user.householdId)));
    return Response.json({ ok: true });
  });
}
