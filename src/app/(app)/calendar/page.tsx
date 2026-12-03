"use client";

import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { DishPicker } from "@/components/DishPicker";
import { PlaceSearch, type Suggestion } from "@/components/PlaceSearch";
import { Avatar, Button, Card, Chip, cx, Empty, Modal, PlaceImage, Segmented, SectionTitle, Stars } from "@/components/ui";
import { api } from "@/lib/client";
import { CUISINE_BY_KEY, CUISINES, cuisineEmoji } from "@/lib/cuisines";
import type { DiningMode, Place, Visit } from "@/lib/types";

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const MODE_LABEL: Record<DiningMode, string> = { delivery: "🛵 Delivery", pickup: "🥡 Pickup", dinein: "🍽️ Dined out" };

export default function CalendarPage() {
  const { me } = useApp();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [visits, setVisits] = useState<Visit[]>([]);
  const [selected, setSelected] = useState<Date>(new Date());
  const [open, setOpen] = useState<Visit | null>(null);
  const [logging, setLogging] = useState(false);

  const load = useCallback(async () => {
    const from = new Date(month.getFullYear(), month.getMonth(), -6);
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 7);
    const { visits } = await api<{ visits: Visit[] }>(`/api/visits?from=${from.toISOString()}&to=${to.toISOString()}`);
    setVisits(visits);
  }, [month]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on change; state is set after the await
    load().catch(() => {});
  }, [load]);

  const byDay = useMemo(() => {
    const m = new Map<string, Visit[]>();
    for (const v of visits) {
      const k = dayKey(new Date(v.date));
      m.set(k, [...(m.get(k) ?? []), v]);
    }
    return m;
  }, [visits]);

  const cells = useMemo(() => {
    const start = new Date(month);
    start.setDate(1 - start.getDay());
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [month]);

  const inMonth = visits.filter((v) => new Date(v.date).getMonth() === month.getMonth() && v.status !== "skipped");
  const stats = useMemo(() => {
    const counts: Record<string, number> = {};
    const places = new Set<string>();
    let ratingSum = 0;
    let ratingN = 0;
    for (const v of inMonth) {
      places.add(v.placeId);
      for (const c of v.placeData.cuisines) counts[c] = (counts[c] ?? 0) + 1;
      for (const r of Object.values(v.ratings)) {
        ratingSum += r;
        ratingN++;
      }
    }
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    return { meals: inMonth.length, places: places.size, top, avg: ratingN ? (ratingSum / ratingN).toFixed(1) : "–" };
  }, [inMonth]);

  const today = dayKey(new Date());
  const selectedVisits = byDay.get(dayKey(selected)) ?? [];
  const profiles = Object.fromEntries(me.profiles.map((p) => [p.id, p]));

  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl sm:text-5xl">Food <em>calendar</em></h1>
          <p className="mt-1 text-muted">Everywhere you&apos;ve eaten. Ratings here teach Grubly what hits.</p>
        </div>
        <Button onClick={() => setLogging(true)}>
          <Plus className="size-4" /> Log a meal
        </Button>
      </header>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Meals this month", value: stats.meals, bg: "bg-accent-soft", fg: "text-accent-dark", emoji: "🍽️" },
          { label: "Different places", value: stats.places, bg: "bg-mint", fg: "text-mint-ink", emoji: "📍" },
          { label: "Top cuisine", value: stats.top ? `${CUISINE_BY_KEY[stats.top]?.emoji} ${CUISINE_BY_KEY[stats.top]?.label}` : "–", bg: "bg-lilac", fg: "text-lilac-ink", emoji: "🏆" },
          { label: "Avg rating", value: stats.avg === "–" ? "–" : `${stats.avg} ★`, bg: "bg-butter", fg: "text-butter-ink", emoji: "⭐" },
        ].map((s) => (
          <div key={s.label} className={cx("rounded-[24px] p-4", s.bg)}>
            <div className="flex items-center justify-between">
              <span className={cx("text-xs font-bold", s.fg)}>{s.label}</span>
              <span className="text-lg">{s.emoji}</span>
            </div>
            <div className="mt-2 truncate font-display text-2xl font-extrabold">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-4 sm:p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold">{month.toLocaleDateString([], { month: "long", year: "numeric" })}</h2>
            <div className="flex gap-1">
              <button className="grid size-9 place-items-center rounded-full bg-cream hover:bg-line cursor-pointer" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month">
                <ChevronLeft className="size-4" />
              </button>
              <button className="rounded-full bg-cream px-3 text-sm font-semibold hover:bg-line cursor-pointer" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSelected(d); }}>
                Today
              </button>
              <button className="grid size-9 place-items-center rounded-full bg-cream hover:bg-line cursor-pointer" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month">
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="pb-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d) => {
              const k = dayKey(d);
              const vs = (byDay.get(k) ?? []).filter((v) => v.status !== "skipped");
              const outside = d.getMonth() !== month.getMonth();
              const isSel = k === dayKey(selected);
              return (
                <button
                  key={k}
                  onClick={() => setSelected(d)}
                  className={cx(
                    "flex min-h-[64px] flex-col rounded-2xl p-1.5 text-left transition sm:min-h-[92px] sm:p-2 cursor-pointer",
                    isSel ? "bg-ink text-white" : outside ? "text-muted/50 hover:bg-cream" : "hover:bg-cream",
                  )}
                >
                  <span className={cx("grid size-6 place-items-center rounded-full text-xs font-bold", k === today && !isSel && "bg-accent text-white")}>{d.getDate()}</span>
                  <div className="mt-1 flex flex-wrap gap-0.5">
                    {vs.slice(0, 3).map((v) => (
                      <span key={v.id} title={v.placeName} className={cx("text-base leading-none sm:text-lg", v.status === "planned" && "opacity-50")}>
                        {cuisineEmoji(v.placeData.cuisines)}
                      </span>
                    ))}
                    {vs.length > 3 ? <span className="text-[10px] font-bold">+{vs.length - 3}</span> : null}
                  </div>
                  {vs[0] ? <span className={cx("mt-auto hidden truncate text-[11px] font-semibold sm:block", isSel ? "text-white/80" : "text-ink-soft")}>{vs[0].placeName}</span> : null}
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title={selected.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })} hint={`${selectedVisits.length} meal${selectedVisits.length === 1 ? "" : "s"}`} />
          {selectedVisits.length ? (
            <div className="space-y-3">
              {selectedVisits.map((v) => (
                <button key={v.id} onClick={() => setOpen(v)} className="flex w-full items-center gap-3 rounded-3xl bg-cream p-3 text-left hover:bg-line cursor-pointer">
                  <PlaceImage photo={v.placeData.photo} emoji={cuisineEmoji(v.placeData.cuisines)} name={v.placeName} className="size-14 shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{v.placeName}</div>
                    <div className="text-xs text-muted">
                      {new Date(v.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · {MODE_LABEL[v.mode]}
                    </div>
                    {v.dishes.length ? <div className="truncate text-xs text-muted">{v.dishes.join(", ")}</div> : null}
                    <div className="mt-1 flex items-center gap-1">
                      {v.profileIds.map((pid) => (profiles[pid] ? <Avatar key={pid} emoji={profiles[pid].emoji} color={profiles[pid].color} size={20} /> : null))}
                      {v.status === "planned" ? <span className="ml-1 rounded-full bg-butter px-2 py-0.5 text-[10px] font-bold text-butter-ink">Not rated yet</span> : null}
                      {Object.values(v.ratings).length ? (
                        <span className="ml-1 text-xs font-bold">{(Object.values(v.ratings).reduce((a, b) => a + b, 0) / Object.values(v.ratings).length).toFixed(1)} ★</span>
                      ) : null}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <Empty emoji="🍃" title="Nothing logged" hint="Spin from the main tab or log a meal you had.">
              <Button size="sm" variant="soft" onClick={() => setLogging(true)}>
                <Plus className="size-4" /> Log a meal
              </Button>
            </Empty>
          )}
        </Card>
      </div>

      <VisitModal key={open?.id ?? "none"} visit={open} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); load(); }} />
      <LogModal key={`${selected.toDateString()}-${logging}`} open={logging} date={selected} onClose={() => setLogging(false)} onSaved={() => { setLogging(false); load(); }} />
    </div>
  );
}

function VisitModal({ visit, onClose, onChanged }: { visit: Visit | null; onClose: () => void; onChanged: () => void }) {
  const { me, toast } = useApp();
  const [ratings, setRatings] = useState<Record<string, number>>(visit?.ratings ?? {});
  const [note, setNote] = useState(visit?.note ?? "");
  const [dishes, setDishes] = useState<string[]>(visit?.dishes ?? []);
  const [busy, setBusy] = useState(false);
  if (!visit) return null;
  const save = async () => {
    setBusy(true);
    try {
      const changed = Object.fromEntries(Object.entries(ratings).filter(([k, v]) => visit.ratings[k] !== v));
      await api(`/api/visits/${visit.id}`, {
        method: "PATCH",
        body: { ratings: Object.keys(changed).length ? changed : undefined, note: note.trim() || undefined, dishes, status: "done" },
      });
      toast(note.trim() && note !== visit.note ? "Saved. The Memory agent is taking notes 🧠" : "Saved ✓");
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    await api(`/api/visits/${visit.id}`, { method: "DELETE" });
    onChanged();
  };
  return (
    <Modal open onClose={onClose} title={visit.placeName}>
      <div className="mb-4 flex items-center gap-3">
        <PlaceImage photo={visit.placeData.photo} emoji={cuisineEmoji(visit.placeData.cuisines)} name={visit.placeName} className="size-16 rounded-2xl" />
        <div className="text-sm text-muted">
          <div>{new Date(visit.date).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</div>
          <div>{MODE_LABEL[visit.mode]}</div>
          {visit.placeData.address ? <div className="truncate">{visit.placeData.address}</div> : null}
        </div>
      </div>
      <div className="mb-4 space-y-2">
        {visit.profileIds.map((pid) => {
          const p = me.profiles.find((x) => x.id === pid);
          if (!p) return null;
          return (
            <div key={pid} className="flex items-center justify-between rounded-2xl bg-cream px-3 py-2">
              <span className="flex items-center gap-2 font-semibold">
                <Avatar emoji={p.emoji} color={p.color} size={26} /> {p.name}
              </span>
              {p.editable ? (
                <Stars value={ratings[pid] ?? 0} onChange={(n) => setRatings({ ...ratings, [pid]: n })} />
              ) : (
                <Stars value={ratings[pid] ?? 0} />
              )}
            </div>
          );
        })}
      </div>
      <div className="mb-4">
        <DishPicker placeId={visit.placeId} value={dishes} onChange={setDishes} />
      </div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="How was it? e.g. “fries were soggy for delivery, better to dine in”"
        className="mb-4 h-20 w-full resize-none rounded-2xl border border-line bg-cream p-3 text-sm outline-none focus:border-accent"
      />
      <div className="flex gap-2">
        <Button variant="ghost" className="text-rose-ink" onClick={del}>
          <Trash2 className="size-4" />
        </Button>
        {visit.status === "planned" ? (
          <Button variant="outline" onClick={async () => { await api(`/api/visits/${visit.id}`, { method: "PATCH", body: { status: "skipped" } }); onChanged(); }}>
            We didn&apos;t go
          </Button>
        ) : null}
        <Button className="ml-auto" onClick={save} loading={busy}>
          Save
        </Button>
      </div>
    </Modal>
  );
}

function LogModal({ open, date, onClose, onSaved }: { open: boolean; date: Date; onClose: () => void; onSaved: () => void }) {
  const { me, toast } = useApp();
  const [name, setName] = useState("");
  const [place, setPlace] = useState<Place | null>(null); // set when picked from the suggestions
  const [dishes, setDishes] = useState<string[]>([]);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [mode, setMode] = useState<DiningMode>("dinein");
  const [who, setWho] = useState<string[]>(me.myProfileId ? [me.myProfileId] : []);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [day, setDay] = useState(() => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  const [hour, setHour] = useState(19);
  const [busy, setBusy] = useState(false);

  const pickPlace = async (sug: Suggestion, session: string) => {
    setName(sug.main);
    try {
      const { place: p } = await api<{ place: Place }>(`/api/places/details?${new URLSearchParams({ id: sug.id, kind: "restaurant", session })}`);
      setPlace(p);
      setName(p.name);
      if (p.cuisines.length) setCuisines(p.cuisines.slice(0, 3));
      if (p.delivery === false && p.takeout === false) setMode("dinein");
    } catch {
      setPlace(null);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const [y, m, d] = day.split("-").map(Number);
      await api("/api/visits", {
        body: {
          placeName: name,
          placeId: place?.id,
          dishes,
          cuisines,
          date: new Date(y, m - 1, d, hour).toISOString(),
          hour,
          mode,
          profileIds: who,
          ratings: Object.fromEntries(Object.entries(ratings).filter(([k]) => who.includes(k))),
        },
      });
      toast("Logged 🍽️");
      setName("");
      setPlace(null);
      setDishes([]);
      setCuisines([]);
      setRatings({});
      onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Log a meal" wide>
      <div className="space-y-4">
        <div>
          <PlaceSearch
            kind="restaurant"
            value={name}
            onChange={(t) => {
              setName(t);
              if (place && t !== place.name) setPlace(null); // typing again un-links the picked place
            }}
            onPick={pickPlace}
            near={me.settings.lat != null && me.settings.lng != null ? { lat: me.settings.lat, lng: me.settings.lng } : null}
            placeholder="Where did you eat?"
            autoFocus
          />
          {place ? (
            <div className="mt-2 flex items-center gap-3 rounded-2xl bg-cream p-2.5">
              <PlaceImage photo={place.photo} emoji={cuisineEmoji(place.cuisines)} name={place.name} className="size-11 shrink-0 rounded-xl" />
              <div className="min-w-0 text-sm">
                <div className="truncate font-semibold">{place.name}</div>
                <div className="truncate text-xs text-muted">
                  {place.primaryLabel}
                  {place.address ? ` · ${place.address}` : ""}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="h-12 rounded-2xl border border-line bg-cream px-3 outline-none" />
          <select value={hour} onChange={(e) => setHour(Number(e.target.value))} className="h-12 rounded-2xl border border-line bg-cream px-3 outline-none">
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: "numeric" })}
              </option>
            ))}
          </select>
        </div>
        <Segmented value={mode} onChange={setMode} options={[{ value: "delivery", label: "🛵 Delivery" }, { value: "pickup", label: "🥡 Pickup" }, { value: "dinein", label: "🍽️ Out" }]} />
        <div>
          <div className="mb-2 text-sm font-semibold text-muted">What kind of food?</div>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {CUISINES.map((c) => (
              <Chip key={c.key} active={cuisines.includes(c.key)} className="h-8 px-3" onClick={() => setCuisines((x) => (x.includes(c.key) ? x.filter((y) => y !== c.key) : [...x, c.key].slice(-3)))}>
                {c.emoji} {c.label}
              </Chip>
            ))}
          </div>
        </div>
        <DishPicker placeId={place?.id ?? null} value={dishes} onChange={setDishes} />
        <div>
          <div className="mb-2 text-sm font-semibold text-muted">Who ate, and how was it?</div>
          <div className="space-y-2">
            {me.profiles.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-2xl bg-cream px-3 py-2">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input type="checkbox" className="size-4 accent-accent" checked={who.includes(p.id)} onChange={() => setWho((w) => (w.includes(p.id) ? w.filter((x) => x !== p.id) : [...w, p.id]))} />
                  <Avatar emoji={p.emoji} color={p.color} size={24} /> {p.name}
                </label>
                {who.includes(p.id) && p.editable ? <Stars value={ratings[p.id] ?? 0} onChange={(n) => setRatings({ ...ratings, [p.id]: n })} size={18} /> : null}
              </div>
            ))}
          </div>
        </div>
        <Button className="w-full" onClick={save} loading={busy} disabled={!name.trim() || !who.length}>
          Save to calendar
        </Button>
      </div>
    </Modal>
  );
}
