import { handle, HttpError, rateLimit, requireUser } from "@/lib/auth";
import { autocomplete, type SuggestKind } from "@/lib/places";

/** Typing suggestions for addresses and restaurants: ?q=…&kind=address|restaurant&session=…&lat=&lng= */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = new URL(req.url).searchParams;
    const q = (p.get("q") ?? "").trim().slice(0, 120);
    const kind = p.get("kind") as SuggestKind;
    if (kind !== "address" && kind !== "restaurant") throw new HttpError(400, "kind must be address or restaurant");
    const session = (p.get("session") ?? "").slice(0, 64);
    if (q.length < 2) return Response.json({ suggestions: [] });
    await rateLimit(`autocomplete:${user.id}`, 300, 10);
    const lat = Number(p.get("lat")), lng = Number(p.get("lng"));
    const near = Number.isFinite(lat) && Number.isFinite(lng) && p.get("lat") && p.get("lng") ? { lat, lng } : undefined;
    return Response.json({ suggestions: await autocomplete(q, kind, session, near) });
  });
}
