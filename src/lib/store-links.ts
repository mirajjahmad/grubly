import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasClaude } from "./agents";
import type { Place } from "./types";

// DoorDash, Uber Eats etc. have no public lookup API, and their own search pages
// only pre-fill a search box. So we ask Claude (with web search restricted to each
// site) for the place's actual store page, and only accept a URL that really came
// back from the search and has the shape of a store page on that site.

export const PROVIDERS = {
  doordash: { domain: "doordash.com", pattern: /^https:\/\/(www\.)?doordash\.com\/store\/[^/?#]+/i },
  ubereats: { domain: "ubereats.com", pattern: /^https:\/\/(www\.)?ubereats\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?store\/[^/?#]+\/[^/?#]+/i },
  grubhub: { domain: "grubhub.com", pattern: /^https:\/\/(www\.)?grubhub\.com\/restaurant\/[^/?#]+\/\d+/i },
  opentable: { domain: "opentable.com", pattern: /^https:\/\/(www\.)?opentable\.com\/(?:r\/[^/?#]+|restaurant\/profile\/\d+)/i },
  resy: { domain: "resy.com", pattern: /^https:\/\/(www\.)?resy\.com\/cities\/[^/?#]+\/(?:venues\/)?[^/?#]+/i },
} as const;
export type Provider = keyof typeof PROVIDERS;
export const isProvider = (p: string): p is Provider => p in PROVIDERS;

const FOUND_DAYS = 14; // store pages are stable
const MISSING_DAYS = 3; // places join delivery apps; look again sooner

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic());

const fresh = (checkedAt: string, url: string | null) =>
  Date.now() - new Date(checkedAt).getTime() < (url ? FOUND_DAYS : MISSING_DAYS) * 86_400_000;

/** Store-page URLs for these providers: cached, or looked up now (one Claude call for the misses). */
export async function storeLinks(place: Place, providers: Provider[]): Promise<Partial<Record<Provider, string | null>>> {
  const out: Partial<Record<Provider, string | null>> = {};
  const rows = await db.query.orderLinks.findMany({
    where: and(eq(schema.orderLinks.placeId, place.id), inArray(schema.orderLinks.provider, providers)),
  });
  for (const r of rows) if (fresh(r.checkedAt, r.url)) out[r.provider as Provider] = r.url;

  const missing = providers.filter((p) => !(p in out));
  if (!missing.length || place.demo || !hasClaude()) return out;

  const found = await lookUp(place, missing);
  if (!found) return out; // lookup failed: don't cache, try again next time
  const checkedAt = new Date().toISOString();
  for (const p of missing) {
    const url = found[p] ?? null;
    out[p] = url;
    await db
      .insert(schema.orderLinks)
      .values({ placeId: place.id, provider: p, url, checkedAt })
      .onConflictDoUpdate({ target: [schema.orderLinks.placeId, schema.orderLinks.provider], set: { url, checkedAt } });
  }
  return out;
}

async function lookUp(place: Place, providers: Provider[]): Promise<Partial<Record<Provider, string>> | null> {
  const sites = providers.map((p) => `- ${p}: ${PROVIDERS[p].domain}`).join("\n");
  const prompt = `Find this restaurant's own page on each site below.

Restaurant: ${place.name}
Address: ${place.address}
${place.phone ? `Phone: ${place.phone}\n` : ""}
Sites:
${sites}

Search each site for this exact location. If several branches with this name come up in the same city, use the address shown in the search results to tell which one is this location. Only give a URL if the search result is clearly this restaurant at this address (same name and same street or neighborhood/city), not a similarly named place elsewhere or another branch in a different city. Give the store or restaurant page itself, not a search, category or city page. If you can't find it, use null.

Reply with only a JSON object with keys ${providers.map((p) => `"${p}"`).join(", ")}, each a URL string or null.`;

  try {
    const res = await client().beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      tools: [
        {
          type: "web_search_20260209",
          name: "web_search",
          max_uses: providers.length * 3 + 2,
          allowed_domains: providers.map((p) => PROVIDERS[p].domain),
        },
      ],
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason === "refusal") return null;

    // Everything the searches actually returned (result lists, filtered results).
    const evidence = JSON.stringify(res.content.filter((b) => b.type !== "text"));
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    if (!json) return null;
    const answer = JSON.parse(json) as Record<string, unknown>;

    const out: Partial<Record<Provider, string>> = {};
    for (const p of providers) {
      const raw = answer[p];
      if (typeof raw !== "string") continue;
      const url = raw.trim().replace(/[?#].*$/, "");
      const m = url.match(PROVIDERS[p].pattern);
      // Must look like a store page and must have appeared in the search results (no guessed URLs).
      if (m && evidence.includes(m[0].replace(/^https:\/\/(www\.)?/i, ""))) out[p] = url;
    }
    return out;
  } catch (e) {
    console.error("store link lookup failed", e);
    return null;
  }
}
