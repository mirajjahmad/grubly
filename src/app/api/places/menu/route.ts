import { handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { getCachedPlace } from "@/lib/data";
import { getMenu } from "@/lib/menus";

/** Dishes on a place's menu, for "what did you get?": ?placeId=… */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const place = await getCachedPlace(new URL(req.url).searchParams.get("placeId") ?? "");
    if (!place) throw new HttpError(404, "Unknown place");
    await rateLimit(`menu:${user.id}`, 40, 60);
    return Response.json({ dishes: await getMenu(place) });
  });
}
