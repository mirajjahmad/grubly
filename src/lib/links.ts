// Deep links into ordering / reservation apps. None of these services offer a public
// API to place orders for a user, so we open the right page pre-filled instead.
import type { DiningMode, Place } from "./types";

export interface ActionLink {
  id: string;
  label: string;
  href: string;
  hint: string;
  kind: "order" | "reserve" | "info";
  /** true = goes straight to this place's own page on the site (not a search). */
  direct?: boolean;
}

/** Known store pages, by link id. Missing = not looked up yet; null = not listed on that site. */
export type StorePages = Partial<Record<string, string | null>>;

const q = encodeURIComponent;

export function orderLinks(p: Place, mode: DiningMode, partySize: number, when: Date, pages: StorePages = {}): ActionLink[] {
  const name = p.name;
  const nameCity = `${p.name} ${p.address.split(",").slice(-2).join(" ")}`.trim();
  const links: ActionLink[] = [];

  if (mode !== "dinein") {
    links.push(
      { id: "doordash", label: "DoorDash", href: `https://www.doordash.com/search/store/${q(name)}/`, hint: "Search this place on DoorDash", kind: "order" },
      { id: "ubereats", label: "Uber Eats", href: `https://www.ubereats.com/search?q=${q(name)}`, hint: "Search on Uber Eats", kind: "order" },
      { id: "grubhub", label: "Grubhub", href: `https://www.grubhub.com/search?queryText=${q(name)}`, hint: "Search on Grubhub", kind: "order" },
    );
  }
  if (mode === "dinein" || p.reservable) {
    const dt = new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    links.push(
      { id: "opentable", label: "OpenTable", href: `https://www.opentable.com/s?term=${q(name)}&covers=${partySize}&dateTime=${q(dt)}`, hint: `Table for ${partySize}`, kind: "reserve" },
      { id: "resy", label: "Resy", href: `https://www.google.com/search?q=${q(`${nameCity} site:resy.com`)}`, hint: "Find it on Resy", kind: "reserve" },
    );
  }
  for (const l of links) {
    const page = pages[l.id];
    if (page) {
      l.href = l.id === "opentable" ? `${page}?covers=${partySize}&dateTime=${q(new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16))}` : page;
      l.direct = true;
      l.hint = l.kind === "order" ? "Opens their store page" : l.id === "opentable" ? `Table for ${partySize}` : "Opens their booking page";
    } else if (page === null) {
      l.hint = "Not found there — opens a search";
    }
  }
  if (p.website) links.push({ id: "website", label: "Website", href: p.website, hint: "Order or book direct", kind: "info" });
  links.push({
    id: "maps",
    label: mode === "dinein" ? "Directions" : "Google Maps",
    href:
      mode === "dinein"
        ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}${p.id.startsWith("demo") ? "" : `&destination_place_id=${q(p.id)}`}`
        : p.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${q(nameCity)}`,
    hint: mode === "dinein" ? "Get there" : "Menu, hours & order buttons",
    kind: "info",
  });
  return links;
}

export function callScript(p: Place, mode: DiningMode, partySize: number, when: Date, name: string): string {
  const time = when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = when.toDateString() === new Date().toDateString() ? "tonight" : when.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  if (mode === "dinein")
    return `Hi! I'd like to book a table for ${partySize} ${day} at around ${time}, under the name ${name}. Do you have anything available? … Great, thank you!`;
  if (mode === "pickup")
    return `Hi! I'd like to place an order for pickup, under the name ${name}. [Your order]. About how long will that take? … Perfect, see you then!`;
  return `Hi! Do you deliver to [your address]? I'd like to place an order under the name ${name}: [your order]. … Thanks so much!`;
}
