"use client";

import { Loader2, MapPin, Utensils } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/client";
import { cx } from "./ui";

export interface Suggestion {
  id: string;
  main: string;
  secondary: string;
}

const newSession = () => crypto.randomUUID();

/**
 * A text box that shows matching addresses or restaurants underneath as you type.
 * Typing stays free-form: onPick fires only when a suggestion is chosen.
 */
export function PlaceSearch({
  kind,
  value,
  onChange,
  onPick,
  near,
  placeholder,
  autoFocus,
  icon,
  className,
}: {
  kind: "address" | "restaurant";
  value: string;
  onChange: (text: string) => void;
  /** Called with the suggestion and the session token to pass to /api/places/details. */
  onPick: (s: Suggestion, session: string) => void;
  near?: { lat: number; lng: number } | null;
  placeholder?: string;
  autoFocus?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  const [results, setResults] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const session = useRef(newSession());
  const picked = useRef<string | null>(null); // text of the last pick: don't re-suggest it
  const listId = useId();
  const nearLat = near?.lat;
  const nearLng = near?.lng;

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2 || q === picked.current) {
      setResults([]);
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    const t = setTimeout(async () => {
      const params = new URLSearchParams({ q, kind, session: session.current });
      if (nearLat != null && nearLng != null) {
        params.set("lat", String(nearLat));
        params.set("lng", String(nearLng));
      }
      try {
        const { suggestions } = await api<{ suggestions: Suggestion[] }>(`/api/places/autocomplete?${params}`);
        if (live) {
          setResults(suggestions);
          setActive(-1);
        }
      } catch {
        if (live) setResults([]);
      } finally {
        if (live) setLoading(false);
      }
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [value, kind, nearLat, nearLng]);

  const pick = (s: Suggestion) => {
    picked.current = s.main;
    onPick(s, session.current);
    session.current = newSession(); // the pick ends this billing session
    setResults([]);
    setOpen(false);
  };

  const show = open && results.length > 0;
  const Icon = kind === "address" ? MapPin : Utensils;

  return (
    <div className={className}>
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-cream px-4 focus-within:border-accent">
        {icon ?? <Icon className="size-4 shrink-0 text-muted" />}
        <input
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => {
            picked.current = null;
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!show) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              pick(results[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent font-medium outline-none"
        />
        {loading ? <Loader2 className="size-4 shrink-0 animate-spin text-muted" /> : null}
      </div>
      {show ? (
        <ul id={listId} role="listbox" className="mt-2 overflow-hidden rounded-2xl border border-line bg-white">
          {results.map((s, i) => (
            <li key={s.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                // mousedown so the pick lands before the input's blur hides the list
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
                onMouseEnter={() => setActive(i)}
                className={cx("flex w-full items-start gap-3 px-4 py-2.5 text-left cursor-pointer", i === active ? "bg-accent-soft" : "hover:bg-cream", i > 0 && "border-t border-line")}
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-muted" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{s.main}</span>
                  {s.secondary ? <span className="block truncate text-xs text-muted">{s.secondary}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
