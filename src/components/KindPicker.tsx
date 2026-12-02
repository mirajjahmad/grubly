"use client";

import { PLACE_KINDS, type PlaceKind } from "@/lib/place-kinds";
import { Chip } from "./ui";

/** Choose which kinds of places the spinner may pick. At least one stays on. */
export function KindPicker({ value, onChange, compact }: { value: PlaceKind[]; onChange: (v: PlaceKind[]) => void; compact?: boolean }) {
  const toggle = (k: PlaceKind) => {
    const next = value.includes(k) ? value.filter((x) => x !== k) : [...value, k];
    if (next.length) onChange(next);
  };
  const onlyRestaurants = value.length === 1 && value[0] === "restaurant";
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {PLACE_KINDS.map((k) => (
          <Chip key={k.key} active={value.includes(k.key)} onClick={() => toggle(k.key)} title={k.hint} className={compact ? "h-9 px-3" : undefined}>
            {k.label}
          </Chip>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        <span>Grocery stores, gas stations and other shops are never picked.</span>
        {!onlyRestaurants ? (
          <button type="button" onClick={() => onChange(["restaurant"])} className="shrink-0 font-semibold text-tangerine hover:underline cursor-pointer">
            Restaurants only
          </button>
        ) : null}
      </div>
    </div>
  );
}
