"use client";

import { Loader2, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { cx } from "./ui";

const MAX = 12;

/**
 * "What did you get?": pick dishes from the place's menu (looked up online) or type your own.
 * Matching dishes appear underneath the box as you type.
 */
export function DishPicker({ placeId, value, onChange }: { placeId: string | null; value: string[]; onChange: (d: string[]) => void }) {
  const [menu, setMenu] = useState<{ placeId: string; dishes: string[] } | null>(null);
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);

  const lookable = Boolean(placeId && !placeId.startsWith("manual-") && !placeId.startsWith("demo"));
  useEffect(() => {
    if (!lookable || menu?.placeId === placeId) return;
    let live = true;
    api<{ dishes: string[] }>(`/api/places/menu?placeId=${encodeURIComponent(placeId!)}`)
      .catch(() => ({ dishes: [] as string[] }))
      .then((d) => {
        if (live) setMenu({ placeId: placeId!, dishes: d.dishes });
      });
    return () => {
      live = false;
    };
  }, [placeId, lookable, menu?.placeId]);

  const dishes = useMemo(() => (menu && menu.placeId === placeId ? menu.dishes : []), [menu, placeId]);
  const loading = lookable && menu?.placeId !== placeId;
  const chosen = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value]);

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const words = t.split(/\s+/);
    return dishes.filter((d) => !chosen.has(d.toLowerCase()) && words.every((w) => d.toLowerCase().includes(w))).slice(0, 6);
  }, [q, dishes, chosen]);
  const popular = dishes.filter((d) => !chosen.has(d.toLowerCase())).slice(0, 10);

  const add = (d: string) => {
    const name = d.trim();
    if (!name || chosen.has(name.toLowerCase()) || value.length >= MAX) return;
    onChange([...value, name]);
    setQ("");
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-muted">
        <span>What did you get?</span>
        {loading ? (
          <span className="flex items-center gap-1.5 text-xs font-medium">
            <Loader2 className="size-3.5 animate-spin" /> Reading the menu…
          </span>
        ) : null}
      </div>

      {value.length ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((d) => (
            <span key={d} className="inline-flex h-8 items-center gap-1 rounded-full bg-ink pl-3 pr-1.5 text-sm font-medium text-white">
              {d}
              <button type="button" aria-label={`Remove ${d}`} onClick={() => onChange(value.filter((x) => x !== d))} className="grid size-5 place-items-center rounded-full hover:bg-white/20 cursor-pointer">
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          add(matches[0] ?? q);
        }}
        className="flex items-center gap-2 rounded-2xl border border-line bg-cream px-4 focus-within:border-accent"
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder={dishes.length ? "Search the menu or type a dish" : "Type a dish, e.g. pad see ew"}
          className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
          autoComplete="off"
        />
        {q.trim() ? (
          <button type="submit" aria-label="Add dish" className="grid size-7 place-items-center rounded-full bg-ink text-white cursor-pointer">
            <Plus className="size-4" />
          </button>
        ) : null}
      </form>

      {focused && matches.length ? (
        <ul className="mt-2 overflow-hidden rounded-2xl border border-line bg-white">
          {matches.map((d, i) => (
            <li key={d}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  add(d);
                }}
                className={cx("w-full px-4 py-2.5 text-left text-sm font-medium hover:bg-cream cursor-pointer", i > 0 && "border-t border-line")}
              >
                {d}
              </button>
            </li>
          ))}
        </ul>
      ) : !q.trim() && popular.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {popular.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => add(d)}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-white px-3 text-sm hover:border-ink cursor-pointer"
            >
              <Plus className="size-3 text-muted" /> {d}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
