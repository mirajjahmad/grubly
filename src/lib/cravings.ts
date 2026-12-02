// Turns a free-text craving ("something soupy and spicy") into engine features.
// Shared by the server (scoring) and the client (live preview under the input).

import { CUISINES } from "./cuisines";

interface Rule {
  words: string[]; // word stems; a craving word matches if it starts with one of these
  boosts: Record<string, number>;
  label: string; // shown in the preview
}

const RULES: Rule[] = [
  { words: ["soup", "brothy", "broth", "noodle", "slurp", "pho"], boosts: { "c:ramen": 2.5, "c:vietnamese": 2.5, "c:thai": 1, "c:chinese": 1 }, label: "🍜 Soupy & noodly" },
  { words: ["spic", "hot", "heat", "fiery", "kick"], boosts: { "c:thai": 2, "c:indian": 2, "c:korean": 1.5, "c:mexican": 1.5, "c:chicken": 0.8 }, label: "🌶️ Spicy" },
  { words: ["sweet", "dessert", "sugar", "treat", "ice", "cream", "cake", "cookie", "donut", "choc"], boosts: { "c:dessert": 3, "vibe:dessert": 1 }, label: "🍨 Something sweet" },
  { words: ["cheesy", "cheese", "greasy", "grease", "junk", "fried", "fries", "crispy", "crunch"], boosts: { "c:pizza": 1.5, "c:burger": 1.5, "c:fast_food": 1.5, "c:chicken": 1.5, "vibe:indulgent": 1 }, label: "🍟 Greasy & cheesy" },
  { words: ["light", "fresh", "healthy", "clean", "salad", "green", "veg"], boosts: { "c:healthy": 2.5, "c:mediterranean": 1.5, "c:vietnamese": 1, "c:sushi": 1, "vibe:light": 1.5 }, label: "🥗 Light & fresh" },
  { words: ["comfort", "cozy", "warm", "hearty", "filling", "carb"], boosts: { "c:italian": 1.5, "c:ramen": 1.5, "c:pizza": 1, "c:indian": 1, "c:american": 1 }, label: "🛋️ Comfort food" },
  { words: ["meat", "steak", "bbq", "barbecue", "grill", "ribs", "brisket"], boosts: { "c:bbq": 2.5, "c:american": 1.5, "c:korean": 1.5 }, label: "🍖 Meaty" },
  { words: ["fish", "seafood", "raw", "poke", "oyster", "shrimp", "lobster"], boosts: { "c:seafood": 2.5, "c:sushi": 2 }, label: "🐟 Seafood" },
  { words: ["breakfast", "brunch", "egg", "pancake", "waffle", "bagel"], boosts: { "c:breakfast": 3, "c:cafe": 1, "c:sandwich": 0.8 }, label: "🥞 Breakfast-y" },
  { words: ["coffee", "latte", "tea", "cafe", "pastry", "croissant"], boosts: { "c:cafe": 3, "c:french": 0.8 }, label: "☕ Café" },
  { words: ["boba", "bubble"], boosts: { "c:bubble_tea": 3 }, label: "🧋 Boba" },
  { words: ["quick", "fast", "grab", "easy", "cheap"], boosts: { "vibe:fast": 2, "vibe:close": 1 }, label: "⚡ Quick & cheap" },
  { words: ["fancy", "nice", "date", "splurge", "special", "celebrat"], boosts: { "vibe:sitdown": 2, "vibe:toprated": 1.5, "price:3": 1, "price:4": 0.8 }, label: "✨ Something nice" },
  { words: ["new", "different", "adventur", "surprise", "never"], boosts: { "vibe:new": 2.5 }, label: "🧭 Something new" },
  { words: ["usual", "regular", "favorite", "favourite", "safe"], boosts: { "vibe:regular": 2.5 }, label: "🏠 An old favorite" },
  { words: ["wrap", "handheld", "taco", "burrito"], boosts: { "c:mexican": 2.5, "c:mediterranean": 1, "c:sandwich": 1 }, label: "🌮 Handheld" },
];

// Cuisine names and their Google types also count ("sushi", "thai", "mexican"...).
const CUISINE_WORDS = CUISINES.map((c) => ({
  key: c.key,
  label: `${c.emoji} ${c.label}`,
  words: [c.key.replace("_", " "), c.label.toLowerCase(), ...c.types.map((t) => t.replace(/_(restaurant|shop|store)$/, "").replace(/_/g, " "))],
}));

export interface CravingParse {
  boosts: Record<string, number>;
  labels: string[];
}

export function parseCraving(text: string | undefined): CravingParse {
  const boosts: Record<string, number> = {};
  const labels: string[] = [];
  const t = (text ?? "").toLowerCase().trim();
  if (!t) return { boosts, labels };
  const words = t.split(/[^a-z]+/).filter((w) => w.length > 2);
  const add = (b: Record<string, number>, label: string) => {
    for (const [k, v] of Object.entries(b)) boosts[k] = Math.max(boosts[k] ?? 0, v);
    // Skip near-duplicates like "🥞 Brunch" + "🥞 Breakfast-y" (same emoji).
    const emoji = label.split(" ")[0];
    if (!labels.some((l) => l.split(" ")[0] === emoji)) labels.push(label);
  };
  for (const c of CUISINE_WORDS) {
    if (c.words.some((cw) => (cw.includes(" ") ? t.includes(cw) : words.some((w) => w === cw || (w.length > 3 && cw.startsWith(w)) || w === `${cw}s`)))) {
      add({ [`c:${c.key}`]: 3 }, c.label);
    }
  }
  for (const r of RULES) {
    if (words.some((w) => r.words.some((stem) => w.startsWith(stem)))) add(r.boosts, r.label);
  }
  return { boosts, labels };
}
