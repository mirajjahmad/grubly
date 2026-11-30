import { handle, HttpError, requireUser } from "@/lib/auth";
import { geocode, hasPlacesKey } from "@/lib/places";

export async function POST(req: Request) {
  return handle(async () => {
    await requireUser();
    const { query } = (await req.json()) as { query?: string };
    if (!query?.trim()) throw new HttpError(400, "Enter an address");
    if (!hasPlacesKey()) {
      // Demo mode: pretend every address is in downtown Boston so the app still works.
      return Response.json({ lat: 42.3555, lng: -71.0565, label: `${query.trim()} (demo location)` });
    }
    const hit = await geocode(query.trim());
    if (!hit) throw new HttpError(404, "Couldn't find that address");
    return Response.json(hit);
  });
}
