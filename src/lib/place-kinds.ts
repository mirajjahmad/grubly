// What kind of place is this? Used to keep grocery stores, gas stations etc. out of
// the shortlist, and to let people choose which kinds of places are eligible.

export type PlaceKind = "restaurant" | "fast_food" | "dessert" | "cafe" | "drinks" | "bar";

export const PLACE_KINDS: { key: PlaceKind; label: string; hint: string }[] = [
  { key: "restaurant", label: "🍽️ Restaurants", hint: "Sit-down and takeout spots" },
  { key: "fast_food", label: "🍟 Fast food", hint: "Chains and quick counters" },
  { key: "dessert", label: "🍨 Desserts & bakeries", hint: "Ice cream, donuts, cookies" },
  { key: "cafe", label: "☕ Cafés", hint: "Coffee shops and tea houses" },
  { key: "drinks", label: "🧋 Boba & juice", hint: "Bubble tea, smoothies" },
  { key: "bar", label: "🍸 Bars", hint: "Pubs, wine & cocktail bars" },
];

export const DEFAULT_PLACE_KINDS: PlaceKind[] = ["restaurant", "fast_food", "dessert", "cafe", "drinks"];

const DESSERT = new Set([
  "ice_cream_shop", "dessert_shop", "dessert_restaurant", "bakery", "donut_shop", "chocolate_shop", "confectionery",
  "candy_store", "cake_shop", "frozen_yogurt_shop", "pastry_shop", "cookie_shop", "creperie",
]);
const CAFE = new Set(["cafe", "coffee_shop", "tea_house", "cat_cafe", "dog_cafe", "internet_cafe", "coffee_roastery", "coffee_stand"]);
const DRINKS = new Set(["bubble_tea_store", "juice_shop", "smoothie_shop"]);
const BAR = new Set(["bar", "pub", "wine_bar", "cocktail_bar", "night_club", "brewpub", "beer_garden", "sports_bar", "lounge_bar", "irish_pub", "hookah_bar"]);
const FAST_FOOD = new Set(["fast_food_restaurant", "meal_takeaway", "food_court"]);
const RESTAURANT_EXTRA = new Set([
  "restaurant", "steak_house", "diner", "deli", "sandwich_shop", "bagel_shop", "pizza_delivery", "meal_delivery", "noodle_shop",
  "salad_shop", "acai_shop", "bar_and_grill", "buffet_restaurant", "food", "cafeteria", "bistro", "gastropub", "tapas_bar",
]);

/**
 * Classify by Google's primary type. Anything that isn't clearly somewhere to eat
 * (grocery_store, supermarket, gas_station, convenience_store, liquor_store, hotel...)
 * returns null and is never shown.
 */
export function kindFromPrimaryType(primaryType: string | null | undefined, types: string[] = []): PlaceKind | null {
  const t = primaryType ?? "";
  if (DESSERT.has(t)) return "dessert";
  if (CAFE.has(t)) return "cafe";
  if (DRINKS.has(t)) return "drinks";
  if (BAR.has(t)) return "bar";
  if (FAST_FOOD.has(t)) return "fast_food";
  if (t.endsWith("_restaurant") || RESTAURANT_EXTRA.has(t)) return "restaurant";
  if (!t && types.includes("restaurant")) return "restaurant"; // no primary type, but tagged as a restaurant
  return null;
}
