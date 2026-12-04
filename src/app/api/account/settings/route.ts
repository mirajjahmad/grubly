import { MAX_DISTANCE_KM } from "@/lib/units";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { myProfileRow, settingsOf } from "@/lib/data";

const Body = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  dials: z
    .object({
      budgetMin: z.number().int().min(1).max(4),
      budgetMax: z.number().int().min(1).max(4),
      maxDistanceKm: z.number().min(0.5).max(MAX_DISTANCE_KM),
      adventure: z.number().min(0).max(1),
      indulgence: z.number().min(0).max(1),
      surprise: z.number().min(0).max(1),
      shortlistSize: z.number().int().min(1).max(3),
      openNowOnly: z.boolean(),
      placeKinds: z.array(z.enum(["restaurant", "fast_food", "dessert", "cafe", "drinks", "bar"])).min(1, "Pick at least one kind of place"),
    })
    .partial()
    .optional(),
});

/** Your name, home base and default Tuner dials. */
export async function PATCH(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid settings");
    const { name, dials, ...loc } = parsed.data;
    const current = settingsOf(user);
    await db
      .update(schema.users)
      .set({ ...(name ? { name } : {}), settings: { ...current, ...loc, dials: { ...current.dials, ...(dials ?? {}) } } })
      .where(eq(schema.users.id, user.id));
    if (name) await db.update(schema.profiles).set({ name }).where(eq(schema.profiles.id, (await myProfileRow(user.id)).id));
    return Response.json({ ok: true });
  });
}
