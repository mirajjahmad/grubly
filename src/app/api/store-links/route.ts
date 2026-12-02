import { handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { getCachedPlace } from "@/lib/data";
import { isProvider, storeLinks } from "@/lib/store-links";

/** Direct store/booking pages for a place, e.g. ?placeId=…&providers=doordash,ubereats */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const params = new URL(req.url).searchParams;
    const place = await getCachedPlace(params.get("placeId") ?? "");
    if (!place) throw new HttpError(404, "Unknown place");
    const providers = (params.get("providers") ?? "").split(",").filter(isProvider);
    if (!providers.length) throw new HttpError(400, "providers required");
    await rateLimit(`store-links:${user.id}`, 40, 60);
    return Response.json({ links: await storeLinks(place, providers) });
  });
}
