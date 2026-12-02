"use client";

import { CalendarCheck, Check, Copy, ExternalLink, Loader2, Minus, Phone, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { callScript, orderLinks, type StorePages } from "@/lib/links";
import type { DiningMode, Place } from "@/lib/types";
import { Button, Modal, PlaceImage, Segmented } from "./ui";
import { cuisineEmoji } from "@/lib/cuisines";

function nextSlot(): Date {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return d;
}

export function OrderSheet({
  place,
  mode: initialMode,
  partySize: initialParty,
  name,
  open,
  onClose,
}: {
  place: Place | null;
  mode: DiningMode;
  partySize: number;
  name: string;
  open: boolean;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<DiningMode>(initialMode);
  const [party, setParty] = useState(Math.max(2, initialParty));
  const [when, setWhen] = useState<Date>(nextSlot);
  const [copied, setCopied] = useState(false);
  // Direct store pages, looked up per place (the server caches them for everyone).
  const [pages, setPages] = useState<{ key: string; links: StorePages }>({ key: "", links: {} });
  const placeId = place && !place.demo ? place.id : null;
  const wantsBooking = mode === "dinein" || Boolean(place?.reservable);
  const providers = ["doordash", "ubereats", "grubhub", ...(wantsBooking ? ["opentable", "resy"] : [])].join(",");
  const key = placeId ? `${placeId}|${providers}` : "";
  useEffect(() => {
    if (!key || !open || pages.key === key) return;
    let live = true;
    fetch(`/api/store-links?placeId=${encodeURIComponent(placeId!)}&providers=${providers}`)
      .then((r) => (r.ok ? r.json() : { links: {} }))
      .catch(() => ({ links: {} }))
      .then((d: { links?: StorePages }) => {
        if (live) setPages((prev) => ({ key, links: { ...(prev.key.startsWith(`${placeId}|`) ? prev.links : {}), ...d.links } }));
      });
    return () => {
      live = false;
    };
  }, [key, open, pages.key, placeId, providers]);
  const known = pages.key === key || pages.key.startsWith(`${placeId}|`) ? pages.links : null;

  const times = useMemo(() => {
    const base = nextSlot();
    return Array.from({ length: 12 }, (_, i) => new Date(base.getTime() + i * 30 * 60000));
  }, []);

  if (!place) return null;
  const links = orderLinks(place, mode, party, when, known ?? {});
  const looking = Boolean(placeId) && pages.key !== key;
  const script = callScript(place, mode, party, when, name);
  const primary = links.filter((l) => l.kind !== "info");
  const secondary = links.filter((l) => l.kind === "info");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          Let&apos;s go! <span className="text-2xl">🎉</span>
        </span>
      }
    >
      <div className="mb-5 flex items-center gap-4 rounded-3xl bg-cream p-3">
        <PlaceImage photo={place.photo} emoji={cuisineEmoji(place.cuisines)} name={place.name} className="size-16 shrink-0 rounded-2xl" />
        <div className="min-w-0">
          <div className="truncate font-display text-xl font-bold">{place.name}</div>
          <div className="truncate text-sm text-muted">
            {place.primaryLabel}
            {place.address ? ` · ${place.address}` : ""}
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs font-semibold text-mint-ink">
            <CalendarCheck className="size-3.5" /> Added to your calendar
          </div>
        </div>
      </div>

      <Segmented
        value={mode}
        onChange={setMode}
        className="mb-5"
        options={[
          { value: "delivery", label: "🛵 Delivery" },
          { value: "pickup", label: "🥡 Pickup" },
          { value: "dinein", label: "🍽️ Dine in" },
        ]}
      />

      {mode === "dinein" ? (
        <div className="mb-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line p-3">
            <div className="text-xs font-semibold text-muted">Party size</div>
            <div className="mt-1 flex items-center justify-between">
              <button className="grid size-8 place-items-center rounded-full bg-cream cursor-pointer" onClick={() => setParty((p) => Math.max(1, p - 1))} aria-label="Fewer people">
                <Minus className="size-4" />
              </button>
              <span className="font-display text-xl font-bold">{party}</span>
              <button className="grid size-8 place-items-center rounded-full bg-cream cursor-pointer" onClick={() => setParty((p) => Math.min(20, p + 1))} aria-label="More people">
                <Plus className="size-4" />
              </button>
            </div>
          </div>
          <label className="rounded-2xl border border-line p-3">
            <div className="text-xs font-semibold text-muted">Time</div>
            <select
              className="mt-1 w-full bg-transparent font-display text-xl font-bold outline-none"
              value={when.toISOString()}
              onChange={(e) => setWhen(new Date(e.target.value))}
            >
              {times.map((t) => (
                <option key={t.toISOString()} value={t.toISOString()}>
                  {t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      <div className="mb-2 text-sm font-semibold text-muted">{mode === "dinein" ? "Book a table" : "Order through"}</div>
      <div className="mb-4 grid grid-cols-2 gap-2">
        {primary.map((l) => (
          <a
            key={l.id}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3 transition hover:border-accent hover:bg-accent-soft"
          >
            <div>
              <div className="font-bold">{l.label}</div>
              <div className="text-xs text-muted">{looking && !l.direct ? "Finding their page…" : l.hint}</div>
            </div>
            {looking && !l.direct ? <Loader2 className="size-4 animate-spin text-muted" /> : <ExternalLink className="size-4 text-muted group-hover:text-accent" />}
          </a>
        ))}
        {secondary.map((l) => (
          <a key={l.id} href={l.href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-2xl bg-cream px-4 py-3 hover:bg-line">
            <div>
              <div className="font-bold">{l.label}</div>
              <div className="text-xs text-muted">{l.hint}</div>
            </div>
            <ExternalLink className="size-4 text-muted" />
          </a>
        ))}
      </div>

      {place.phone ? (
        <div className="rounded-3xl bg-ink p-4 text-white">
          <div className="mb-2 flex items-center justify-between">
            <div className="font-display text-xl font-bold">Rather call?</div>
            <a href={`tel:${place.phone.replace(/[^\d+]/g, "")}`}>
              <Button size="sm">
                <Phone className="size-4" /> {place.phone}
              </Button>
            </a>
          </div>
          <p className="text-sm leading-relaxed text-white/80">&ldquo;{script}&rdquo;</p>
          <button
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-white/70 hover:text-white cursor-pointer"
            onClick={() => {
              navigator.clipboard.writeText(script);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy script"}
          </button>
        </div>
      ) : null}
    </Modal>
  );
}
