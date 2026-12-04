import "server-only";
import { CUISINES, cuisinesFromTypes } from "./cuisines";
import { kindFromPrimaryType } from "./place-kinds";
import type { Place } from "./types";

const KEY = () => process.env.GOOGLE_PLACES_API_KEY;
export const hasPlacesKey = () => Boolean(KEY());

const FIELDS = [
  "places.id",
  "places.displayName",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.types",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.location",
  "places.shortFormattedAddress",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.currentOpeningHours",
  "places.regularOpeningHours",
  "places.photos",
  "places.delivery",
  "places.dineIn",
  "places.takeout",
  "places.reservable",
  "places.servesDessert",
  "places.servesVegetarianFood",
  "places.editorialSummary",
  "places.businessStatus",
].join(",");

interface GPeriodPoint {
  day: number;
  hour: number;
  minute: number;
}
interface GPlace {
  id: string;
  displayName?: { text: string };
  primaryType?: string;
  primaryTypeDisplayName?: { text: string };
  types?: string[];
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  location?: { latitude: number; longitude: number };
  shortFormattedAddress?: string;
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  currentOpeningHours?: { openNow?: boolean; periods?: { open?: GPeriodPoint; close?: GPeriodPoint }[] };
  regularOpeningHours?: { openNow?: boolean; periods?: { open?: GPeriodPoint; close?: GPeriodPoint }[] };
  photos?: { name: string }[];
  delivery?: boolean;
  dineIn?: boolean;
  takeout?: boolean;
  reservable?: boolean;
  servesDessert?: boolean;
  servesVegetarianFood?: boolean;
  editorialSummary?: { text: string };
  businessStatus?: string;
}

const PRICE: Record<string, number | null> = {
  PRICE_LEVEL_FREE: 1,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

function closesLate(g: GPlace): boolean {
  const periods = g.regularOpeningHours?.periods ?? g.currentOpeningHours?.periods ?? [];
  return periods.some((p) => {
    if (!p.open) return false;
    if (!p.close) return true; // open 24h
    if (p.close.day !== p.open.day) return true; // past midnight
    return p.close.hour >= 22;
  });
}

function toPlace(g: GPlace): Place | null {
  if (!g.location || !g.displayName) return null;
  if (g.businessStatus && g.businessStatus !== "OPERATIONAL") return null;
  const kind = kindFromPrimaryType(g.primaryType, g.types);
  if (!kind) return null; // grocery stores, gas stations, convenience stores, hotels...
  const types = [g.primaryType ?? "", ...(g.types ?? [])];
  const cuisines = cuisinesFromTypes(types);
  return {
    id: g.id,
    name: g.displayName.text,
    cuisines,
    primaryLabel: g.primaryTypeDisplayName?.text ?? "Restaurant",
    kind,
    rating: g.rating ?? null,
    ratingCount: g.userRatingCount ?? null,
    priceLevel: g.priceLevel ? (PRICE[g.priceLevel] ?? null) : null,
    lat: g.location.latitude,
    lng: g.location.longitude,
    address: g.shortFormattedAddress ?? g.formattedAddress ?? "",
    phone: g.nationalPhoneNumber ?? null,
    website: g.websiteUri ?? null,
    mapsUrl: g.googleMapsUri ?? null,
    photo: g.photos?.[0]?.name ? `/api/photo?name=${encodeURIComponent(g.photos[0].name)}` : null,
    openNow: g.currentOpeningHours?.openNow ?? g.regularOpeningHours?.openNow ?? null,
    closesLate: closesLate(g),
    delivery: g.delivery ?? null,
    dineIn: g.dineIn ?? null,
    takeout: g.takeout ?? null,
    reservable: g.reservable ?? null,
    servesDessert: g.servesDessert ?? null,
    servesVegetarian: g.servesVegetarianFood ?? null,
    summary: g.editorialSummary?.text ?? null,
  };
}

// Types Google returns on places but rejects as search filters. Learned at runtime too (see below).
const UNSEARCHABLE = new Set(["health_food_restaurant", "pancake_restaurant"]);

async function searchNearby(lat: number, lng: number, radiusM: number, types: string[], rank: "POPULARITY" | "DISTANCE", retried = false): Promise<GPlace[]> {
  const includedTypes = types.filter((t) => !UNSEARCHABLE.has(t));
  const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY()!, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({
      includedTypes,
      maxResultCount: 20,
      rankPreference: rank,
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: Math.min(radiusM, GOOGLE_MAX_RADIUS_M) } },
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    // Google rejects the whole request if any type isn't searchable; drop those and retry once.
    const bad = text.match(/Unsupported types: ([^."]+)/)?.[1]?.split(",").map((t) => t.trim()).filter(Boolean);
    if (res.status === 400 && bad?.length && !retried) {
      bad.forEach((t) => UNSEARCHABLE.add(t));
      console.warn(`Places: skipping unsupported search types ${bad.join(", ")}`);
      return searchNearby(lat, lng, radiusM, types, rank, true);
    }
    throw new Error(`Places searchNearby failed (${res.status}): ${text}`);
  }
  const json = (await res.json()) as { places?: GPlace[] };
  return json.places ?? [];
}

const GOOGLE_MAX_RADIUS_M = 50_000;

/** The point `km` away from (lat, lng) along compass bearing `deg`. */
function offset(lat: number, lng: number, km: number, deg: number) {
  const r = (deg * Math.PI) / 180;
  return { lat: lat + (km / 111.32) * Math.cos(r), lng: lng + (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.sin(r) };
}

const cache = new Map<string, { at: number; places: Place[] }>();
const TTL = 15 * 60_000;

/**
 * Scout: pulls a broad, varied pool of food places around a point.
 * Google caps each call at 20 results, so we fan out by type groups.
 */
export async function scoutPlaces(lat: number, lng: number, radiusKm: number): Promise<Place[]> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)},${Math.round(radiusKm)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.places;

  const radiusM = radiusKm * 1000;
  const allCuisineTypes = CUISINES.flatMap((c) => c.types);
  const groups: { types: string[]; rank: "POPULARITY" | "DISTANCE" }[] = [
    { types: ["restaurant"], rank: "POPULARITY" },
    { types: ["restaurant", "meal_takeaway", "meal_delivery"], rank: "DISTANCE" },
    { types: ["ice_cream_shop", "dessert_shop", "bakery", "cafe", "coffee_shop", "donut_shop"], rank: "POPULARITY" },
    { types: allCuisineTypes.filter((t) => t.endsWith("_restaurant")).slice(0, 50), rank: "POPULARITY" },
  ];
  const searches = groups.map((g) => searchNearby(lat, lng, radiusM, g.types, g.rank));
  // Google caps one search at a 50 km circle. For longer drives, ring the centre with six
  // overlapping circles reaching out to the full radius (popular restaurants only, to keep cost down).
  if (radiusM > GOOGLE_MAX_RADIUS_M) {
    const ringKm = Math.min(GOOGLE_MAX_RADIUS_M / 1000, radiusKm / 2);
    const outKm = radiusKm - ringKm;
    for (let b = 0; b < 360; b += 60) {
      const c = offset(lat, lng, outKm, b);
      searches.push(searchNearby(c.lat, c.lng, ringKm * 1000, ["restaurant"], "POPULARITY"));
    }
  }
  const results = await Promise.allSettled(searches);
  const seen = new Map<string, Place>();
  for (const r of results) {
    if (r.status !== "fulfilled") {
      console.warn(r.reason);
      continue;
    }
    for (const g of r.value) {
      const p = toPlace(g);
      if (p && !seen.has(p.id)) seen.set(p.id, p);
    }
  }
  if (seen.size === 0 && results.every((r) => r.status === "rejected")) {
    throw (results[0] as PromiseRejectedResult).reason;
  }
  const places = [...seen.values()];
  cache.set(key, { at: Date.now(), places });
  return places;
}

export async function geocode(query: string): Promise<{ lat: number; lng: number; label: string } | null> {
  if (!hasPlacesKey()) return null;
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": KEY()!,
      "X-Goog-FieldMask": "places.formattedAddress,places.location",
    },
    body: JSON.stringify({ textQuery: query, maxResultCount: 1 }),
  });
  if (!res.ok) throw new Error(`Geocode failed (${res.status})`);
  const json = (await res.json()) as { places?: { formattedAddress: string; location: { latitude: number; longitude: number } }[] };
  const p = json.places?.[0];
  return p ? { lat: p.location.latitude, lng: p.location.longitude, label: p.formattedAddress } : null;
}

export async function photoUrl(name: string): Promise<string | null> {
  if (!hasPlacesKey() || !/^places\/[^/]+\/photos\/[^/]+$/.test(name)) return null;
  const res = await fetch(
    `https://places.googleapis.com/v1/${name}/media?maxWidthPx=640&skipHttpRedirect=true&key=${KEY()}`,
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { photoUri?: string };
  return json.photoUri ?? null;
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// ---------------------------------------------------------------- autocomplete (typing suggestions)

export type SuggestKind = "address" | "restaurant";
export interface Suggestion {
  id: string; // Google place id
  main: string; // "Thai Diner"
  secondary: string; // "186 Mott St, New York, NY"
}

// Food places to suggest when logging a meal (Autocomplete takes at most 5 types).
const FOOD_TYPES = ["restaurant", "cafe", "bakery", "bar", "meal_takeaway"];

/**
 * Suggestions while typing. Pass the same session token to placeDetails() for the pick:
 * Google bills the typing + pick as one session.
 */
export async function autocomplete(input: string, kind: SuggestKind, session: string, near?: { lat: number; lng: number }): Promise<Suggestion[]> {
  if (!hasPlacesKey()) return [];
  const body: Record<string, unknown> = { input, sessionToken: session, includeQueryPredictions: false };
  if (kind === "restaurant") body.includedPrimaryTypes = FOOD_TYPES;
  if (near) body.locationBias = { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: kind === "restaurant" ? 20_000 : 50_000 } };
  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY()! },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Autocomplete failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as {
    suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } }; text?: { text: string } } }[];
  };
  return (json.suggestions ?? []).flatMap((s) => {
    const p = s.placePrediction;
    if (!p) return [];
    return [{ id: p.placeId, main: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "", secondary: p.structuredFormat?.secondaryText?.text ?? "" }];
  });
}

async function details(id: string, fieldMask: string, session?: string): Promise<GPlace | null> {
  if (!hasPlacesKey() || !/^[\w-]+$/.test(id)) return null;
  const url = `https://places.googleapis.com/v1/places/${id}${session ? `?sessionToken=${encodeURIComponent(session)}` : ""}`;
  const res = await fetch(url, { headers: { "X-Goog-Api-Key": KEY()!, "X-Goog-FieldMask": fieldMask } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Place details failed (${res.status})`);
  return (await res.json()) as GPlace;
}

/** A picked address suggestion -> coordinates + a readable label. */
export async function addressDetails(id: string, session?: string): Promise<{ lat: number; lng: number; label: string } | null> {
  const g = await details(id, "formattedAddress,location", session);
  return g?.location ? { lat: g.location.latitude, lng: g.location.longitude, label: g.formattedAddress ?? "" } : null;
}

/** A picked restaurant suggestion -> a full Place (kept even if it's not a kind Grubly would suggest). */
export async function restaurantDetails(id: string, session?: string): Promise<Place | null> {
  const g = await details(id, FIELDS.replaceAll("places.", ""), session);
  if (!g) return null;
  return toPlace(g) ?? toPlace({ ...g, primaryType: "restaurant", businessStatus: undefined });
}
