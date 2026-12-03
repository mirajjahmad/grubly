import { DEFAULT_PLACE_KINDS, type PlaceKind } from "./place-kinds";

// Shared types used by both server and client code.

export type DiningMode = "delivery" | "pickup" | "dinein";

export type TimeBucket = "breakfast" | "lunch" | "afternoon" | "dinner" | "late";

/** Baseline answers from the onboarding survey (editable later in Taste). */
export interface Baseline {
  loves: string[]; // cuisine keys
  likes: string[];
  dislikes: string[];
  dietary: string[]; // e.g. vegetarian, vegan, halal, gluten_free, no_pork, no_beef, no_seafood
  spice: number; // 0..3
  priceMin: number; // 1..4
  priceMax: number; // 1..4
  maxDistanceKm: number;
  adventurousness: number; // 0..1 (0 = creature of habit, 1 = always something new)
  favoriteModes: DiningMode[];
  pickiness: number; // 0..1, how hard to please (affects shortlist size suggestions)
}

/** Learned weights: feature -> weight, and "context|feature" -> weight. */
export type Weights = Record<string, number>;

export interface ProfileNote {
  id: string;
  text: string;
  source: "agent" | "manual";
  createdAt: string;
}

export interface Profile {
  id: string;
  ownerUserId: string;
  userId: string | null; // set for a person's own profile; null for a guest
  // How this profile relates to the signed-in user (filled in by the server).
  relation: "me" | "guest" | "friend" | "crew";
  editable: boolean; // you can edit its survey answers and notes
  name: string;
  emoji: string;
  color: string;
  baseline: Baseline;
  weights: Weights;
  notes: ProfileNote[];
  onboarded: boolean;
}

export interface Crew {
  id: string;
  name: string;
  emoji: string;
  ownerUserId: string;
  isOwner: boolean;
  memberProfileIds: string[];
}

export interface Friend {
  userId: string;
  profileId: string;
  name: string;
  emoji: string;
  color: string;
}

export interface Mood {
  id: string;
  name: string;
  emoji: string;
  description: string;
  boosts: Record<string, number>; // feature -> boost
  builtIn: boolean;
}

/** Wheel dials, set in the Tuner tab and overridable per spin. */
export interface Dials {
  budgetMin: number; // 1..4
  budgetMax: number; // 1..4
  maxDistanceKm: number;
  adventure: number; // 0..1 familiar -> new
  indulgence: number; // 0..1 light -> indulgent
  surprise: number; // 0..1 randomness
  shortlistSize: number; // 1..3
  openNowOnly: boolean;
  placeKinds: PlaceKind[]; // which kinds of places can be picked
}

export const DEFAULT_DIALS: Dials = {
  budgetMin: 1,
  budgetMax: 4,
  maxDistanceKm: 8,
  adventure: 0.4,
  indulgence: 0.5,
  surprise: 0.3,
  shortlistSize: 3,
  openNowOnly: true,
  placeKinds: DEFAULT_PLACE_KINDS,
};

export interface Place {
  id: string;
  name: string;
  cuisines: string[]; // cuisine keys
  primaryLabel: string; // human label e.g. "Sushi restaurant"
  kind?: PlaceKind; // missing on places cached before kinds existed -> treated as restaurant
  rating: number | null;
  ratingCount: number | null;
  priceLevel: number | null; // 1..4
  lat: number;
  lng: number;
  address: string;
  phone: string | null;
  website: string | null;
  mapsUrl: string | null;
  photo: string | null; // URL usable by <img>
  openNow: boolean | null;
  closesLate: boolean; // open past 22:00 on some day
  delivery: boolean | null;
  dineIn: boolean | null;
  takeout: boolean | null;
  reservable: boolean | null;
  servesDessert: boolean | null;
  servesVegetarian: boolean | null;
  summary: string | null;
  demo?: boolean;
}

export interface SpinContext {
  profileIds: string[];
  moodIds: string[];
  mode: DiningMode;
  dials: Dials;
  lat: number;
  lng: number;
  locationLabel: string;
  craving?: string; // free text "something warm and soupy"
  excludePlaceIds?: string[];
  clientTime?: string; // ISO with the user's local time
  clientHour?: number;
  clientDay?: number; // 0 = Sunday
}

export interface Pick {
  place: Place;
  headline: string;
  why: string;
  emoji: string;
  distanceKm: number;
  score: number;
}

export interface Visit {
  id: string;
  placeId: string;
  placeName: string;
  placeData: { cuisines: string[]; photo: string | null; address: string; primaryLabel: string };
  profileIds: string[];
  date: string; // ISO
  mode: DiningMode;
  ratings: Record<string, number>;
  note: string | null;
  dishes: string[];
  status: "planned" | "done" | "skipped";
  context: { bucket: TimeBucket; moodIds: string[]; weekend: boolean } | null;
}

export type SpinEvent =
  | { type: "status"; stage: "scout" | "taste" | "curate" | "done"; message: string }
  | { type: "candidates"; items: { id: string; name: string; photo: string | null; label: string; emoji: string }[] }
  | { type: "result"; spinId: string; picks: Pick[]; teaser: string; usedAI: boolean; demo: boolean }
  | { type: "error"; message: string };
