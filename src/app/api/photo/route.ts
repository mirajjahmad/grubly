import { photoUrl } from "@/lib/places";

// Proxies Google place photos so the API key never reaches the browser.
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name");
  const url = name ? await photoUrl(name) : null;
  if (!url) return new Response("Not found", { status: 404 });
  return Response.redirect(url, 302);
}
