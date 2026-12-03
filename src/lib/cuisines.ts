// Cuisine catalogue shared by the survey, the engine and the UI.

export interface Cuisine {
  key: string;
  label: string;
  emoji: string;
  /** Google Places types that map to this cuisine. */
  types: string[];
  light?: number; // -1 indulgent .. +1 light (used by the indulgence dial)
}

export const CUISINES: Cuisine[] = [
  { key: "pizza", label: "Pizza", emoji: "🍕", types: ["pizza_restaurant", "pizza_delivery"], light: -0.7 },
  { key: "burger", label: "Burgers", emoji: "🍔", types: ["hamburger_restaurant"], light: -0.9 },
  { key: "fast_food", label: "Fast food", emoji: "🍟", types: ["fast_food_restaurant"], light: -0.9 },
  { key: "chicken", label: "Fried chicken", emoji: "🍗", types: ["chicken_restaurant", "chicken_wings_restaurant"], light: -0.8 },
  { key: "sushi", label: "Sushi", emoji: "🍣", types: ["sushi_restaurant"], light: 0.5 },
  { key: "ramen", label: "Ramen", emoji: "🍜", types: ["ramen_restaurant", "noodle_shop"], light: -0.2 },
  { key: "japanese", label: "Japanese", emoji: "🍱", types: ["japanese_restaurant", "japanese_izakaya_restaurant"], light: 0.3 },
  { key: "korean", label: "Korean", emoji: "🥘", types: ["korean_restaurant", "korean_barbecue_restaurant"], light: 0 },
  { key: "chinese", label: "Chinese", emoji: "🥡", types: ["chinese_restaurant", "dim_sum_restaurant", "chinese_noodle_restaurant"], light: -0.2 },
  { key: "thai", label: "Thai", emoji: "🍛", types: ["thai_restaurant"], light: 0.1 },
  { key: "vietnamese", label: "Vietnamese", emoji: "🍲", types: ["vietnamese_restaurant"], light: 0.5 },
  { key: "indian", label: "Indian", emoji: "🫓", types: ["indian_restaurant"], light: -0.3 },
  { key: "mexican", label: "Mexican", emoji: "🌮", types: ["mexican_restaurant", "taco_restaurant", "tex_mex_restaurant", "burrito_restaurant"], light: -0.3 },
  { key: "italian", label: "Italian", emoji: "🍝", types: ["italian_restaurant"], light: -0.4 },
  { key: "mediterranean", label: "Mediterranean", emoji: "🥙", types: ["mediterranean_restaurant", "greek_restaurant", "lebanese_restaurant", "turkish_restaurant", "middle_eastern_restaurant", "falafel_restaurant"], light: 0.5 },
  { key: "american", label: "American", emoji: "🥩", types: ["american_restaurant", "diner", "steak_house"], light: -0.6 },
  { key: "bbq", label: "BBQ", emoji: "🍖", types: ["barbecue_restaurant"], light: -0.9 },
  { key: "seafood", label: "Seafood", emoji: "🦞", types: ["seafood_restaurant", "oyster_bar_restaurant"], light: 0.4 },
  { key: "healthy", label: "Salads & bowls", emoji: "🥗", types: ["salad_shop", "vegan_restaurant", "vegetarian_restaurant", "health_food_restaurant", "acai_shop"], light: 1 },
  { key: "sandwich", label: "Sandwiches", emoji: "🥪", types: ["sandwich_shop", "deli", "bagel_shop"], light: 0 },
  { key: "breakfast", label: "Brunch", emoji: "🥞", types: ["breakfast_restaurant", "brunch_restaurant", "pancake_restaurant"], light: -0.3 },
  { key: "cafe", label: "Café", emoji: "☕", types: ["cafe", "coffee_shop", "tea_house"], light: 0.3 },
  { key: "dessert", label: "Dessert", emoji: "🍨", types: ["ice_cream_shop", "dessert_shop", "dessert_restaurant", "bakery", "donut_shop", "chocolate_shop", "confectionery", "candy_store", "cake_shop", "frozen_yogurt_shop"], light: -1 },
  { key: "bubble_tea", label: "Bubble tea", emoji: "🧋", types: ["bubble_tea_store", "juice_shop"], light: 0 },
  { key: "latin", label: "Latin", emoji: "🫔", types: ["brazilian_restaurant", "peruvian_restaurant", "latin_american_restaurant", "cuban_restaurant", "colombian_restaurant"], light: -0.2 },
  { key: "french", label: "French", emoji: "🥐", types: ["french_restaurant"], light: -0.3 },
  { key: "spanish", label: "Spanish", emoji: "🥘", types: ["spanish_restaurant", "tapas_restaurant"], light: 0 },
  { key: "african", label: "African", emoji: "🍲", types: ["african_restaurant", "ethiopian_restaurant"], light: 0 },
];

export const CUISINE_BY_KEY: Record<string, Cuisine> = Object.fromEntries(CUISINES.map((c) => [c.key, c]));

const TYPE_TO_CUISINE: Record<string, string> = {};
for (const c of CUISINES) for (const t of c.types) TYPE_TO_CUISINE[t] = c.key;

export function cuisinesFromTypes(types: string[]): string[] {
  const out = new Set<string>();
  for (const t of types) {
    const k = TYPE_TO_CUISINE[t];
    if (k) out.add(k);
  }
  return [...out];
}

export function cuisineEmoji(keys: string[]): string {
  for (const k of keys) if (CUISINE_BY_KEY[k]) return CUISINE_BY_KEY[k].emoji;
  return "🍽️";
}

export const DIETARY = [
  { key: "vegetarian", label: "Vegetarian", emoji: "🥕" },
  { key: "vegan", label: "Vegan", emoji: "🌱" },
  { key: "halal", label: "Halal", emoji: "☪️" },
  { key: "gluten_free", label: "Gluten-free", emoji: "🌾" },
  { key: "no_pork", label: "No pork", emoji: "🐖" },
  { key: "no_beef", label: "No beef", emoji: "🐄" },
  { key: "no_seafood", label: "No seafood", emoji: "🦐" },
  { key: "nut_allergy", label: "Nut allergy", emoji: "🥜" },
];
