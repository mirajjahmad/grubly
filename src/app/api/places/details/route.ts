import { handle, HttpError, requireUser } from "@/lib/auth";
import { cachePlaces } from "@/lib/data";
import { addressDetails, restaurantDetails } from "@/lib/places";

/** Finish an autocomplete pick: ?id=…&kind=address|restaurant&session=… */
export async function GET(req: Request) {
  return handle(async () => {
    await requireUser();
    const p = new URL(req.url).searchParams;
    const id = p.get("id") ?? "";
    const session = p.get("session") ?? undefined;
    if (p.get("kind") === "address") {
      const hit = await addressDetails(id, session);
      if (!hit) throw new HttpError(404, "Couldn't find that address");
      return Response.json(hit);
    }
    const place = await restaurantDetails(id, session);
    if (!place) throw new HttpError(404, "Couldn't find that place");
    await cachePlaces([place]); // so logging it can use the real place
    return Response.json({ place });
  });
}
