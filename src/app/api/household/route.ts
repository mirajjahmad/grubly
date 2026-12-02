import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { getHousehold } from "@/lib/data";

const Body = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  address: z.string().trim().max(300).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  dials: z
    .object({
      budgetMin: z.number().int().min(1).max(4),
      budgetMax: z.number().int().min(1).max(4),
      maxDistanceKm: z.number().min(0.5).max(50),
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

export async function PATCH(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid settings");
    const { dials, ...rest } = parsed.data;
    const current = await getHousehold(user.householdId);
    await db
      .update(schema.households)
      .set({ ...rest, ...(dials ? { dials: { ...current.dials, ...dials } } : {}) })
      .where(eq(schema.households.id, user.householdId));
    return Response.json({ ok: true });
  });
}
