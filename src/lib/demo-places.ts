import "server-only";
import type { Place } from "./types";

// Fictional places used when no Google Places key is configured, so the app is
// fully explorable in dev. They are scattered around whatever location is given
// and clearly flagged with `demo: true` in the UI.
const DEMO: [string, string[], string, number, number, Partial<Place>][] = [
  ["Noodle Theory", ["ramen"], "Ramen restaurant", 2, 4.6, { closesLate: true, dineIn: true }],
  ["Slice Society", ["pizza"], "Pizza restaurant", 1, 4.4, { closesLate: true, delivery: true }],
  ["The Velvet Scoop", ["dessert"], "Ice cream shop", 1, 4.8, { closesLate: true, servesDessert: true }],
  ["Midnight Crumb", ["dessert"], "Cookie bakery", 1, 4.5, { closesLate: true, servesDessert: true, delivery: true }],
  ["Saffron Room", ["indian"], "Indian restaurant", 2, 4.5, { reservable: true, delivery: true }],
  ["Little Lime Thai", ["thai"], "Thai restaurant", 2, 4.3, { delivery: true }],
  ["Pho Real", ["vietnamese"], "Vietnamese restaurant", 1, 4.6, { delivery: true }],
  ["Ember & Oak", ["american"], "Steak house", 4, 4.7, { reservable: true, dineIn: true }],
  ["Taco Libre", ["mexican"], "Taco restaurant", 1, 4.5, { closesLate: true, delivery: true }],
  ["Olive & Thyme", ["mediterranean"], "Mediterranean restaurant", 2, 4.6, { servesVegetarian: true, delivery: true }],
  ["Green Bowl Co.", ["healthy"], "Salad shop", 2, 4.2, { servesVegetarian: true, delivery: true }],
  ["Kumo Sushi Bar", ["sushi", "japanese"], "Sushi restaurant", 3, 4.7, { reservable: true }],
  ["Seoul Fire BBQ", ["korean"], "Korean barbecue", 3, 4.5, { reservable: true, closesLate: true }],
  ["Golden Dragon", ["chinese"], "Chinese restaurant", 1, 4.1, { delivery: true, closesLate: true }],
  ["Smash Bros. Burgers", ["burger"], "Hamburger restaurant", 1, 4.4, { delivery: true, closesLate: true }],
  ["Cluck Norris", ["chicken"], "Fried chicken", 1, 4.3, { delivery: true, closesLate: true }],
  ["Trattoria Nonna", ["italian"], "Italian restaurant", 3, 4.6, { reservable: true }],
  ["Smoke Signal BBQ", ["bbq"], "Barbecue restaurant", 2, 4.5, { dineIn: true }],
  ["The Daily Grind", ["cafe"], "Coffee shop", 1, 4.5, { servesDessert: true }],
  ["Short Stack", ["breakfast"], "Brunch restaurant", 2, 4.6, { dineIn: true }],
  ["Boba Bliss", ["bubble_tea"], "Bubble tea shop", 1, 4.4, { closesLate: true }],
  ["Catch of the Day", ["seafood"], "Seafood restaurant", 3, 4.4, { reservable: true }],
  ["Deli Llama", ["sandwich"], "Sandwich shop", 1, 4.3, { delivery: true }],
  ["Late Night Fry Bar", ["fast_food"], "Fast food restaurant", 1, 4.0, { closesLate: true, delivery: true }],
  ["Petit Paris", ["french"], "French restaurant", 4, 4.8, { reservable: true }],
  ["Tapas & Co", ["spanish"], "Tapas bar", 3, 4.5, { reservable: true, closesLate: true }],
  ["Lalibela Kitchen", ["african"], "Ethiopian restaurant", 2, 4.7, { dineIn: true }],
  ["Arepa Republic", ["latin"], "Latin American restaurant", 1, 4.6, { delivery: true }],
  ["Gyro Hero", ["mediterranean"], "Greek restaurant", 1, 4.4, { delivery: true, closesLate: true }],
  ["Sweet Tooth Donuts", ["dessert"], "Donut shop", 1, 4.5, { servesDessert: true }],
];

export function demoPlaces(lat: number, lng: number): Place[] {
  return DEMO.map(([name, cuisines, label, price, rating, extra], i) => {
    // Deterministic scatter within ~6km.
    const angle = (i * 137.5 * Math.PI) / 180;
    const r = 0.004 + ((i * 7919) % 100) / 2000;
    return {
      id: `demo-${i}`,
      name,
      cuisines,
      primaryLabel: label,
      kind: cuisines.includes("dessert") ? "dessert" : cuisines.includes("cafe") ? "cafe" : cuisines.includes("bubble_tea") ? "drinks" : cuisines.includes("fast_food") ? "fast_food" : "restaurant",
      rating,
      ratingCount: 80 + ((i * 131) % 900),
      priceLevel: price,
      lat: lat + r * Math.cos(angle),
      lng: lng + r * Math.sin(angle),
      address: `${100 + i * 7} Demo Street`,
      phone: "(555) 010-" + String(1000 + i).slice(-4),
      website: null,
      mapsUrl: null,
      photo: null,
      openNow: i % 9 !== 4,
      closesLate: false,
      delivery: null,
      dineIn: true,
      takeout: true,
      reservable: null,
      servesDessert: null,
      servesVegetarian: null,
      summary: null,
      demo: true,
      ...extra,
    };
  });
}
