import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasClaude } from "./agents";
import type { Place } from "./types";

// "What did you get?" suggestions: a restaurant's dishes, read from its menu online.
// Google Places has no menus, so Claude looks the menu up (the restaurant's own site
// first, then menu sites) and lists the dishes. Cached per place and shared by everyone.

const FOUND_DAYS = 30;
const MISSING_DAYS = 7;
const MAX_DISHES = 80;

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic());

export async function getMenu(place: Place): Promise<string[]> {
  const row = await db.query.menus.findFirst({ where: eq(schema.menus.placeId, place.id) });
  if (row && Date.now() - new Date(row.checkedAt).getTime() < (row.dishes.length ? FOUND_DAYS : MISSING_DAYS) * 86_400_000) return row.dishes;
  if (place.demo || place.id.startsWith("manual-") || !hasClaude()) return row?.dishes ?? [];

  const dishes = await lookUp(place);
  if (!dishes) return row?.dishes ?? []; // lookup failed: try again next time
  const checkedAt = new Date().toISOString();
  await db
    .insert(schema.menus)
    .values({ placeId: place.id, dishes, checkedAt })
    .onConflictDoUpdate({ target: schema.menus.placeId, set: { dishes, checkedAt } });
  return dishes;
}

async function lookUp(place: Place): Promise<string[] | null> {
  const prompt = `List the dishes on this restaurant's current menu.

Restaurant: ${place.name}
Address: ${place.address}
${place.website ? `Website: ${place.website}\n` : ""}
Find the menu (the restaurant's own website first, otherwise a menu listing for this exact location) and list the individual dishes and drinks people order, using the names as written on the menu. Leave out section headings, prices, descriptions, sizes and add-ons. Only include dishes you actually saw in a menu; never guess typical dishes for this kind of restaurant. If you can't find a menu, return an empty list.

Reply with only a JSON object: {"dishes": ["…", "…"]}. List the most popular or signature dishes first, at most ${MAX_DISHES}.`;

  try {
    const res = await client().beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 6000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      tools: [
        { type: "web_search_20260209", name: "web_search", max_uses: 4 },
        { type: "web_fetch_20260209", name: "web_fetch", max_uses: 3, max_content_tokens: 12000 },
      ],
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason === "refusal") return null;
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    if (!json) return null;
    const raw = (JSON.parse(json) as { dishes?: unknown }).dishes;
    if (!Array.isArray(raw)) return null;
    const seen = new Set<string>();
    const out: string[] = [];
    for (const d of raw) {
      if (typeof d !== "string") continue;
      const name = d.replace(/\s+/g, " ").trim();
      const key = name.toLowerCase();
      if (name.length < 2 || name.length > 60 || seen.has(key)) continue;
      seen.add(key);
      out.push(name);
      if (out.length >= MAX_DISHES) break;
    }
    return out;
  } catch (e) {
    console.error("menu lookup failed", e);
    return null;
  }
}
