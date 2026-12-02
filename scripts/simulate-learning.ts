// Offline check of the taste engine: does it learn time-of-day-specific preferences?
// Run: npx tsx scripts/simulate-learning.ts
import { contextKeys, jitter, learn, placeFeatures, REWARD, scorePlaces, type EngineContext } from "../src/lib/engine";
import { DEFAULT_DIALS, type Profile } from "../src/lib/types";

// Inline copy of the demo generator (the real one is server-only).
const NAMES: [string, string[], number, boolean][] = [
  ["Velvet Scoop", ["dessert"], 1, true], ["Midnight Crumb", ["dessert"], 1, true], ["Noodle Theory", ["ramen"], 2, true],
  ["Slice Society", ["pizza"], 1, true], ["Green Bowl", ["healthy"], 2, false], ["Pho Real", ["vietnamese"], 1, false],
  ["Olive & Thyme", ["mediterranean"], 2, false], ["Kumo Sushi", ["sushi"], 3, false], ["Taco Libre", ["mexican"], 1, true],
  ["Smash Burgers", ["burger"], 1, true], ["Saffron Room", ["indian"], 2, false], ["Deli Llama", ["sandwich"], 1, false],
];
const places = NAMES.map(([name, cuisines, price, late], i) => ({
  place: { id: `p${i}`, name, cuisines, primaryLabel: name, rating: 4.5, ratingCount: 200, priceLevel: price, lat: 0, lng: 0, address: "",
    phone: null, website: null, mapsUrl: null, photo: null, openNow: true, closesLate: late, delivery: true, dineIn: true, takeout: true,
    reservable: null, servesDessert: null, servesVegetarian: null, summary: null },
  distanceKm: 1 + (i % 4),
}));

let profile: Profile = {
  id: "u", ownerUserId: "u", userId: null, relation: "me", editable: true, name: "U", emoji: "", color: "", notes: [], onboarded: true, weights: {},
  baseline: { loves: [], likes: ["pizza", "healthy"], dislikes: [], dietary: [], spice: 1, priceMin: 1, priceMax: 3, maxDistanceKm: 8, adventurousness: 0.5, favoriteModes: ["delivery"], pickiness: 0.5 },
};
const late: EngineContext = { bucket: "late", weekend: false, moodIds: [], mode: "delivery" };
const lunch: EngineContext = { bucket: "lunch", weekend: false, moodIds: [], mode: "delivery" };
const top = (ctx: EngineContext) =>
  scorePlaces({ places, party: [profile], moods: [], ctx, dials: DEFAULT_DIALS, visits: [] }).slice(0, 3).map((s) => s.place.name);

console.log("Before:  late =", top(late).join(", "), "| lunch =", top(lunch).join(", "));
// Mimic the app: user vetoes what doesn't fit (the reel re-spins) until something fits, then accepts it.
for (let round = 1; round <= 8; round++) {
  for (const [ctx, wantDessert] of [[late, true], [lunch, false]] as const) {
    const exclude = new Set<string>();
    for (let attempt = 0; attempt < 4; attempt++) {
      const shown = jitter(scorePlaces({ places, party: [profile], moods: [], ctx, dials: DEFAULT_DIALS, visits: [], exclude }), 0.3).slice(0, 3);
      const hit = shown.find((s) => s.place.cuisines.includes("dessert") === wantDessert);
      const update = (s: (typeof shown)[number], r: number) =>
        (profile = { ...profile, weights: learn(profile.weights, placeFeatures(s.place, s.distanceKm, 0), contextKeys(ctx), r) });
      if (hit) {
        update(hit, REWARD.visited);
        for (const s of shown) if (s !== hit) update(s, REWARD.passed);
        break;
      }
      for (const s of shown) {
        update(s, REWARD.veto);
        exclude.add(s.place.id);
      }
    }
  }
  if (round % 2 === 0) console.log(`Round ${round}: late =`, top(late).join(", "), "| lunch =", top(lunch).join(", "));
}
