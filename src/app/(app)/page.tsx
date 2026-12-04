"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, CircleHelp, MapPin, Navigation, RotateCcw, Sparkles, Star, ThumbsDown, Wand2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Burst } from "@/components/Burst";
import { KindPicker } from "@/components/KindPicker";
import { LocationModal, type Loc } from "@/components/LocationModal";
import { OrderSheet } from "@/components/OrderSheet";
import { SlotMachine, type ReelItem, type Slot } from "@/components/SlotMachine";
import { Avatar, Button, Card, Chip, cx, Segmented, Stars } from "@/components/ui";
import { VetoSheet } from "@/components/VetoSheet";
import { api, greeting } from "@/lib/client";
import { parseCraving } from "@/lib/cravings";
import { DIST_LAST, distStep, fmtMi, fmtStep, stepKm } from "@/lib/units";
import type { Dials, DiningMode, Pick, SpinEvent, Visit } from "@/lib/types";

type Stage = "scout" | "taste" | "curate" | "done";
const STAGES: { key: Stage; label: string; emoji: string }[] = [
  { key: "scout", label: "Scout", emoji: "🔭" },
  { key: "taste", label: "Taste", emoji: "👅" },
  { key: "curate", label: "Curate", emoji: "🧑‍🍳" },
];

const MIN_SPIN_MS = 1500;
const LS = "grubly:spin-prefs";

export default function SpinPage() {
  const { me, toast, refresh, showGuide } = useApp();
  const mine = me.profiles.find((p) => p.id === me.myProfileId) ?? me.profiles[0];

  // ---- Spin settings (remembered per device) ----
  const [saved] = useState<{ party?: string[]; mode?: DiningMode } | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(LS) ?? "null");
    } catch {
      return null;
    }
  });
  const [rawParty, setParty] = useState<string[]>(() => saved?.party ?? []);
  // Only ever spin with people who still exist for you (someone may have left a crew,
  // unfriended you, or the page may be older than your account). Falls back to just you.
  const party = useMemo(() => {
    const valid = rawParty.filter((id) => me.profiles.some((p) => p.id === id));
    return valid.length ? valid : [me.myProfileId];
  }, [rawParty, me.profiles, me.myProfileId]);
  const [mode, setMode] = useState<DiningMode>(saved?.mode ?? mine?.baseline.favoriteModes[0] ?? "delivery");
  const [moodIds, setMoodIds] = useState<string[]>([]);
  const [craving, setCraving] = useState("");
  const cravingParse = useMemo(() => parseCraving(craving), [craving]);
  const [dials, setDials] = useState<Dials>(me.settings.dials);
  const [showMore, setShowMore] = useState(false);
  const [loc, setLoc] = useState<Loc | null>(
    me.settings.lat != null && me.settings.lng != null ? { lat: me.settings.lat, lng: me.settings.lng, label: me.settings.address ?? "Home" } : null,
  );
  const [locOpen, setLocOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(LS, JSON.stringify({ party, mode }));
  }, [party, mode]);

  // ---- Spin state ----
  const [slots, setSlots] = useState<Slot[]>(() => Array.from({ length: me.settings.dials.shortlistSize }, () => ({ phase: "idle", pick: null, spinId: null })));
  const [pool, setPool] = useState<ReelItem[]>([]);
  const [stage, setStage] = useState<Stage | null>(null);
  const [status, setStatus] = useState<string>("");
  const [teaser, setTeaser] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ usedAI: boolean; demo: boolean } | null>(null);
  const [accepted, setAccepted] = useState<Record<number, boolean>>({});
  const [burst, setBurst] = useState(false);
  const shown = useRef(new Set<string>());

  const [orderFor, setOrderFor] = useState<Pick | null>(null);
  const [vetoFor, setVetoFor] = useState<number | null>(null);

  const partyProfiles = me.profiles.filter((p) => party.includes(p.id));
  const busy = slots.some((s) => s.phase === "spinning" || s.phase === "landing");

  const buildInput = useCallback(
    (l: Loc, count: number, exclude: string[]) => {
      const now = new Date();
      return {
        profileIds: party,
        moodIds,
        mode,
        dials: { ...dials, shortlistSize: count },
        lat: l.lat,
        lng: l.lng,
        locationLabel: l.label,
        craving: craving.trim() || undefined,
        excludePlaceIds: exclude.slice(-200),
        clientHour: now.getHours(),
        clientDay: now.getDay(),
        clientTime: now.toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" }),
      };
    },
    [party, moodIds, mode, dials, craving],
  );

  const stream = useCallback(
    async (count: number, exclude: string[], onResult: (picks: Pick[], spinId: string) => void) => {
      if (!loc) {
        setLocOpen(true);
        return false;
      }
      const started = Date.now();
      setStage("scout");
      setStatus("Warming up…");
      try {
        const res = await fetch("/api/spin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildInput(loc, count, exclude)),
        });
        if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? "Spin failed");
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            const ev = JSON.parse(line) as SpinEvent;
            if (ev.type === "status") {
              setStage(ev.stage);
              setStatus(ev.message);
            } else if (ev.type === "candidates") {
              setPool(ev.items);
            } else if (ev.type === "result") {
              const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - started));
              await new Promise((r) => setTimeout(r, wait));
              setTeaser(ev.teaser);
              setMeta({ usedAI: ev.usedAI, demo: ev.demo });
              ev.picks.forEach((p) => shown.current.add(p.place.id));
              onResult(ev.picks, ev.spinId);
            } else if (ev.type === "error") {
              throw new Error(ev.message);
            }
          }
        }
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Spin failed";
        if (/can't spin with someone/i.test(msg)) {
          // Our list of people is out of date: reload it (stale picks drop out automatically).
          await refresh();
          toast("Your people list changed, so it's refreshed. Spin again!");
        } else toast(msg);
        setStage(null);
        return false;
      }
    },
    [loc, buildInput, toast, refresh],
  );

  // Remote Together mode: everyone in the party votes from their own phone.
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const othersWithLogins = partyProfiles.filter((p) => p.userId && p.userId !== me.user.id);
  const startGroup = async () => {
    if (!loc) return setLocOpen(true);
    setStarting(true);
    try {
      const { id } = await api<{ id: string }>("/api/sessions", { body: { ...buildInput(loc, dials.shortlistSize, []), crewId: activeCrew?.id ?? null } });
      router.push(`/together/${id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't start a group spin");
      setStarting(false);
    }
  };

  const spinAll = async () => {
    if (busy) return;
    // Spinning again without choosing is a (weak) signal against what was shown.
    const unchosen = slots.filter((s, i) => s.phase === "done" && s.pick && !accepted[i]);
    const bySpin = new Map<string, string[]>();
    for (const s of unchosen) bySpin.set(s.spinId!, [...(bySpin.get(s.spinId!) ?? []), s.pick!.place.id]);
    bySpin.forEach((ids, spinId) => api("/api/feedback", { body: { spinId, kind: "reroll", shownPlaceIds: ids } }).catch(() => {}));

    const n = dials.shortlistSize;
    setAccepted({});
    setTeaser(null);
    setBurst(false);
    setSlots(Array.from({ length: n }, () => ({ phase: "spinning", pick: null, spinId: null })));
    const ok = await stream(n, [...shown.current], (picks, spinId) => {
      setSlots(Array.from({ length: n }, (_, i) => (picks[i] ? { phase: "landing", pick: picks[i], spinId } : { phase: "vetoed", pick: null, spinId: null })));
    });
    if (!ok) setSlots(Array.from({ length: n }, () => ({ phase: "idle", pick: null, spinId: null })));
  };

  const respinSlot = async (i: number) => {
    setSlots((s) => s.map((x, j) => (j === i ? { phase: "spinning", pick: null, spinId: null } : x)));
    const others = slots.filter((_, j) => j !== i).map((s) => s.pick?.place.id).filter(Boolean) as string[];
    const ok = await stream(1, [...shown.current, ...others], (picks, spinId) => {
      setSlots((s) => s.map((x, j) => (j === i ? (picks[0] ? { phase: "landing", pick: picks[0], spinId } : { phase: "vetoed", pick: null, spinId: null }) : x)));
    });
    if (!ok) setSlots((s) => s.map((x, j) => (j === i ? { phase: "vetoed", pick: null, spinId: null } : x)));
  };

  const onLanded = useCallback((i: number) => {
    setSlots((s) => s.map((x, j) => (j === i && x.phase === "landing" ? { ...x, phase: "done" as const } : x)));
  }, []);

  // Celebrate once every reel has stopped.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && slots.some((s) => s.phase === "done")) {
      setStage("done");
      setBurst(true);
      const t = setTimeout(() => setBurst(false), 1800);
      wasBusy.current = busy;
      return () => clearTimeout(t);
    }
    wasBusy.current = busy;
  }, [busy, slots]);

  const accept = async (i: number) => {
    const s = slots[i];
    if (!s.pick || !s.spinId) return;
    setAccepted((a) => ({ ...a, [i]: true }));
    setOrderFor(s.pick);
    try {
      await api("/api/feedback", { body: { spinId: s.spinId, kind: "accept", placeId: s.pick.place.id } });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save that");
    }
  };

  const veto = async (reason: string, profileIds: string[]) => {
    const i = vetoFor!;
    const s = slots[i];
    setVetoFor(null);
    if (s.pick && s.spinId) {
      api("/api/feedback", { body: { spinId: s.spinId, kind: "veto", placeId: s.pick.place.id, reason: reason || undefined, profileIds } })
        .then(() => reason && toast("Noted. Grubly will remember that 🧠"))
        .catch(() => {});
    }
    respinSlot(i);
  };

  // A crew chip selects exactly that crew's members; tapping it again goes back to just you.
  const activeCrew = me.crews.find((c) => {
    const ids = c.memberProfileIds.filter((id) => me.profiles.some((p) => p.id === id));
    return ids.length === party.length && ids.every((id) => party.includes(id));
  });
  const pickCrew = (crewId: string) => {
    const c = me.crews.find((x) => x.id === crewId);
    if (!c) return;
    if (activeCrew?.id === crewId) return setParty([me.myProfileId]);
    const ids = c.memberProfileIds.filter((id) => me.profiles.some((p) => p.id === id));
    if (ids.length) setParty(ids);
  };
  const toggleParty = (id: string) => setParty(party.includes(id) ? (party.length > 1 ? party.filter((x) => x !== id) : party) : [...party, id]);
  const toggleMood = (id: string) => setMoodIds((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const setCount = (n: number) => {
    setDials((d) => ({ ...d, shortlistSize: n }));
    if (!busy) setSlots(Array.from({ length: n }, () => ({ phase: "idle", pick: null, spinId: null })));
  };

  const idle = slots.every((s) => s.phase === "idle");
  const together = partyProfiles.length > 1;

  return (
    <div className="mx-auto max-w-[1400px]">
      {/* Top bar */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1 className="text-4xl sm:text-5xl">
            {greeting()}, <em>{me.user.name.split(" ")[0]}</em>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={showGuide}
            aria-label="How to use Grubly"
            className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2.5 text-sm font-semibold text-muted shadow-card hover:text-ink lg:hidden cursor-pointer"
          >
            <CircleHelp className="size-4" /> How to use
          </button>
          <button
            onClick={() => setLocOpen(true)}
            className="flex max-w-[260px] items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold shadow-card hover:shadow-pop cursor-pointer"
          >
            <MapPin className="size-4 shrink-0 text-accent" />
            <span className="truncate">{loc?.label ?? "Set your location"}</span>
          </button>
        </div>
      </header>

      {meta?.demo || (!me.features.places && idle) ? (
        <div className="mb-4 rounded-2xl bg-butter px-4 py-3 text-sm font-medium text-butter-ink">
          🧪 Demo mode: these are made-up restaurants. Add a <code className="font-bold">GOOGLE_PLACES_API_KEY</code> to see real places near you.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-12">
        {/* HERO */}
        <section className="xl:col-span-8">
          <div className="relative overflow-clip rounded-[28px] bg-ink p-4 text-white shadow-pop sm:p-6">
            <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-accent/40 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-32 -left-16 size-72 rounded-full bg-white/[0.06] blur-3xl" />
            <Burst show={burst} />

            <div className="relative mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
                  {together ? "💞 Together mode" : "🎯 Solo mode"} · {partyProfiles.map((p) => p.name).join(" + ")}
                </div>
                <h2 className="text-2xl font-extrabold sm:text-3xl">
                  <AnimatePresence mode="wait">
                    <motion.span key={teaser ?? "q"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="block">
                      {teaser && stage === "done" ? teaser : busy ? <>Spinning up something <em>good</em>…</> : <>Can&apos;t decide? Let&apos;s <em>spin</em>.</>}
                    </motion.span>
                  </AnimatePresence>
                </h2>
              </div>
              {/* Agent pipeline */}
              <div className="flex items-center gap-1.5">
                {STAGES.map((s, i) => {
                  const idx = stage ? STAGES.findIndex((x) => x.key === stage) : -1;
                  const doneStage = stage === "done" || idx > i;
                  const active = idx === i && busy;
                  return (
                    <div
                      key={s.key}
                      className={cx(
                        "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition",
                        doneStage ? "bg-mint text-mint-ink" : active ? "animate-pulse-soft bg-accent text-white" : "bg-white/10 text-white/50",
                      )}
                    >
                      <span>{doneStage ? "✓" : s.emoji}</span>
                      {s.label}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="relative">
              <SlotMachine slots={slots} pool={pool} onLanded={onLanded} spinning={busy} />
            </div>

            <div className="relative mt-4 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
              <p className="min-h-5 text-sm text-white/70">
                {busy ? status : stage === "done" && meta ? (meta.usedAI ? "✨ Shortlisted by the Curator agent" : "⚙️ Shortlisted by the taste engine") : "Pick who's eating and the vibe, then hit spin."}
              </p>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {together && othersWithLogins.length ? (
                <Button size="lg" variant="outline" onClick={startGroup} loading={starting} disabled={busy} className="w-full border-white/20 bg-white/10 text-white hover:bg-white/20 sm:w-auto">
                  📲 Vote on our phones
                </Button>
              ) : null}
              <Button size="lg" onClick={spinAll} disabled={busy} className="w-full min-w-[200px] text-lg sm:w-auto">
                {idle ? (
                  <>
                    <Sparkles className="size-5" /> Spin
                  </>
                ) : (
                  <>
                    <RotateCcw className="size-5" /> Spin again
                  </>
                )}
              </Button>
              </div>
            </div>
          </div>

          {/* Pick details under each reel */}
          <div className={cx("mt-4 grid gap-3", slots.length === 1 ? "mx-auto max-w-sm grid-cols-1" : slots.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
            {slots.map((s, i) => (
              <AnimatePresence key={i} mode="wait">
                {s.phase === "done" && s.pick ? (
                  <motion.div key={s.pick.place.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.1 }}>
                    <PickCard pick={s.pick} accepted={!!accepted[i]} onGo={() => (accepted[i] ? setOrderFor(s.pick) : accept(i))} onNope={() => setVetoFor(i)} />
                  </motion.div>
                ) : s.phase === "vetoed" && !busy ? (
                  <motion.div key="v" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <Card className="flex h-full flex-col items-center justify-center gap-2 p-5 text-center">
                      <div className="text-sm text-muted">Nothing else fits right now.</div>
                      <Button size="sm" variant="soft" onClick={() => respinSlot(i)}>
                        <RotateCcw className="size-4" /> Try this reel again
                      </Button>
                    </Card>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            ))}
          </div>
        </section>

        {/* CONTROLS */}
        <aside className="space-y-4 xl:col-span-4">
          <Card className="p-5">
            <h3 className="mb-3 text-xl">Who&apos;s eating?</h3>
            {me.crews.length ? (
              <div className="no-scrollbar -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1">
                {me.crews.map((c) => {
                  const ids = c.memberProfileIds.filter((id) => me.profiles.some((p) => p.id === id));
                  const active = activeCrew?.id === c.id;
                  return (
                    <Chip key={c.id} active={active} tone="lilac" onClick={() => pickCrew(c.id)} title={`Everyone in ${c.name}`}>
                      <span>{c.emoji}</span>
                      {c.name}
                      <span className="text-xs opacity-60">{ids.length}</span>
                    </Chip>
                  );
                })}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {me.profiles.map((p) => (
                <Chip key={p.id} active={party.includes(p.id)} tone="ink" onClick={() => toggleParty(p.id)}>
                  <Avatar emoji={p.emoji} color={p.color} size={24} />
                  {p.relation === "me" ? "Me" : p.name}
                </Chip>
              ))}
              <Link href="/people" className="inline-flex h-10 items-center rounded-full border border-dashed border-line px-4 text-sm font-semibold text-muted hover:text-ink">
                + Add people
              </Link>
            </div>
            {together ? (
              <p className="mt-2 text-xs text-muted">
                Together mode finds places everyone will be happy with, not just the average.
                {othersWithLogins.length ? " Tap “Vote on our phones” to let everyone vote from their own phone." : " Invite them from People so they can vote from their own phone."}
              </p>
            ) : null}

            <h3 className="mb-3 mt-5 text-xl">How are we eating?</h3>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "delivery", label: "🛵 Delivery" },
                { value: "pickup", label: "🥡 Pickup" },
                { value: "dinein", label: "🍽️ Out" },
              ]}
            />

            <div className="mb-3 mt-5 flex items-center justify-between">
              <h3 className="text-xl">What&apos;s the mood?</h3>
              <Link href="/tuner" className="text-xs font-semibold text-accent hover:underline">
                Edit moods
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {me.moods.map((m) => (
                <Chip key={m.id} active={moodIds.includes(m.id)} onClick={() => toggleMood(m.id)} title={m.description}>
                  <span>{m.emoji}</span>
                  {m.name}
                </Chip>
              ))}
            </div>

            <h3 className="mb-1 mt-5 text-xl">Craving anything?</h3>
            <p className="mb-2 text-xs text-muted">Just for this spin. For a vibe you&apos;ll reuse, make it a mood.</p>
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-cream px-4 focus-within:border-accent">
              <Wand2 className="size-4 shrink-0 text-accent" />
              <input
                value={craving}
                onChange={(e) => setCraving(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !busy && spinAll()}
                placeholder="e.g. “something soupy and spicy”"
                className="h-12 w-full bg-transparent text-sm outline-none"
              />
              {craving ? (
                <button onClick={() => setCraving("")} className="text-muted hover:text-ink cursor-pointer" aria-label="Clear craving">
                  <X className="size-4" />
                </button>
              ) : null}
            </div>
            <AnimatePresence initial={false}>
              {craving.trim() ? (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 text-xs">
                    {cravingParse.labels.length ? (
                      <>
                        <span className="font-semibold text-muted">Leaning toward</span>
                        {cravingParse.labels.map((l) => (
                          <span key={l} className="rounded-full bg-accent-soft px-2 py-1 font-semibold text-accent-dark">
                            {l}
                          </span>
                        ))}
                      </>
                    ) : me.features.claude ? (
                      <span className="text-muted">✨ The Curator will read this when you spin.</span>
                    ) : (
                      <span className="text-muted">Not sure what that means yet. Try words like soup, spicy, sweet, sushi, cheap or fancy.</span>
                    )}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <button onClick={() => setShowMore((s) => !s)} className="mt-4 flex w-full items-center justify-between text-sm font-semibold text-muted hover:text-ink cursor-pointer">
              Quick tweaks for this spin
              <ChevronDown className={cx("size-4 transition", showMore && "rotate-180")} />
            </button>
            <AnimatePresence>
              {showMore ? (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="space-y-4 pt-4">
                    <div>
                      <div className="mb-2 text-sm font-semibold">How many options?</div>
                      <Segmented
                        value={String(dials.shortlistSize) as "1" | "2" | "3"}
                        onChange={(v) => setCount(Number(v))}
                        options={[
                          { value: "1", label: "Just 1" },
                          { value: "2", label: "2" },
                          { value: "3", label: "3" },
                        ]}
                      />
                    </div>
                    <div>
                      <div className="mb-2 text-sm font-semibold">What can be picked?</div>
                      <KindPicker compact value={dials.placeKinds} onChange={(v) => setDials((d) => ({ ...d, placeKinds: v }))} />
                    </div>
                    <div>
                      <div className="mb-2 text-sm font-semibold">Budget</div>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4].map((n) => (
                          <Chip
                            key={n}
                            active={n >= dials.budgetMin && n <= dials.budgetMax}
                            className="flex-1 justify-center"
                            onClick={() =>
                              setDials((d) =>
                                n < d.budgetMin ? { ...d, budgetMin: n } : n > d.budgetMax ? { ...d, budgetMax: n } : n === d.budgetMin && n < d.budgetMax ? { ...d, budgetMin: n + 1 } : n === d.budgetMax && n > d.budgetMin ? { ...d, budgetMax: n - 1 } : d,
                              )
                            }
                          >
                            {"$".repeat(n)}
                          </Chip>
                        ))}
                      </div>
                    </div>
                    <label className="block">
                      <div className="mb-2 flex justify-between text-sm font-semibold">
                        <span>Max distance</span>
                        <span className="text-accent-dark">{fmtStep(distStep(dials.maxDistanceKm))}</span>
                      </div>
                      <input
                        type="range"
                        className="dial w-full"
                        min={0}
                        max={DIST_LAST}
                        step={1}
                        value={distStep(dials.maxDistanceKm)}
                        style={{ ["--fill" as string]: `${(distStep(dials.maxDistanceKm) / DIST_LAST) * 100}%` }}
                        onChange={(e) => setDials((d) => ({ ...d, maxDistanceKm: stepKm(Number(e.target.value)) }))}
                      />
                    </label>
                    <p className="text-xs text-muted">
                      These reset next time. To change the defaults, use the <Link href="/tuner" className="font-semibold text-accent">Tuner</Link>.
                    </p>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </Card>

          <RateRecent />
        </aside>
      </div>

      <LocationModal
        open={locOpen}
        onClose={() => setLocOpen(false)}
        onPicked={(l, saved) => {
          setLoc(l);
          setLocOpen(false);
          toast(saved ? "Home base saved 📍" : "Using your current location");
        }}
      />
      <OrderSheet
        key={`order-${orderFor?.place.id ?? "none"}`}
        place={orderFor?.place ?? null}
        mode={mode}
        partySize={partyProfiles.length}
        name={me.user.name.split(" ")[0]}
        open={!!orderFor}
        onClose={() => setOrderFor(null)}
      />
      <VetoSheet
        key={`veto-${vetoFor ?? "none"}`}
        place={vetoFor != null ? (slots[vetoFor]?.pick?.place ?? null) : null}
        party={partyProfiles}
        open={vetoFor != null}
        onClose={() => setVetoFor(null)}
        onSubmit={veto}
      />
    </div>
  );
}

function PickCard({ pick, accepted, onGo, onNope }: { pick: Pick; accepted: boolean; onGo: () => void; onNope: () => void }) {
  const p = pick.place;
  return (
    <Card className={cx("flex h-full flex-col p-4 transition", accepted && "ring-2 ring-mint-ink")}>
      <div className="mb-1 flex items-start gap-2">
        <span className="text-2xl leading-none">{pick.emoji}</span>
        <div className="min-w-0">
          <div className="font-display text-[17px] font-bold leading-tight">{pick.headline}</div>
          <div className="truncate text-xs font-semibold text-muted">{p.name}</div>
        </div>
      </div>
      <p className="mb-3 text-sm text-ink-soft">{pick.why}</p>
      <div className="mb-4 flex flex-wrap gap-1.5 text-xs font-semibold">
        {p.rating ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-butter px-2 py-1 text-butter-ink">
            <Star className="size-3 fill-current" /> {p.rating}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1 rounded-full bg-sky px-2 py-1 text-sky-ink">
          <Navigation className="size-3" /> {fmtMi(pick.distanceKm)}
        </span>
        {p.priceLevel ? <span className="rounded-full bg-mint px-2 py-1 text-mint-ink">{"$".repeat(p.priceLevel)}</span> : null}
        {p.closesLate ? <span className="rounded-full bg-lilac px-2 py-1 text-lilac-ink">🌙 Late</span> : null}
      </div>
      <div className="mt-auto flex gap-2">
        {!accepted ? (
          <Button variant="outline" size="sm" onClick={onNope} className="flex-1">
            <ThumbsDown className="size-4" /> Nope
          </Button>
        ) : null}
        <Button size="sm" onClick={onGo} className="flex-1" variant={accepted ? "dark" : "primary"}>
          {accepted ? (
            <>
              <Check className="size-4" /> Order / book
            </>
          ) : (
            "Let's go!"
          )}
        </Button>
      </div>
    </Card>
  );
}

/** Closes the learning loop: past "Let's go" picks that haven't been rated yet. */
function RateRecent() {
  const { me, toast } = useApp();
  const [visits, setVisits] = useState<Visit[]>([]);
  const load = useCallback(async () => {
    const from = new Date(Date.now() - 21 * 86400_000).toISOString();
    const { visits } = await api<{ visits: Visit[] }>(`/api/visits?from=${encodeURIComponent(from)}&to=${encodeURIComponent(new Date().toISOString())}`);
    const focus = new URLSearchParams(window.location.search).get("rate");
    setVisits(
      visits
        .filter((v) => v.status === "planned" && (v.id === focus || Date.now() - new Date(v.date).getTime() > 45 * 60000))
        .sort((a, b) => (a.id === focus ? 1 : b.id === focus ? -1 : 0))
        .slice(-3)
        .reverse(),
    );
    if (focus) setTimeout(() => document.getElementById("rate-recent")?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the await
    load().catch(() => {});
  }, [load]);
  const profiles = useMemo(() => Object.fromEntries(me.profiles.map((p) => [p.id, p])), [me.profiles]);

  if (!visits.length) return null;
  const rate = async (v: Visit, pid: string, stars: number) => {
    await api(`/api/visits/${v.id}`, { method: "PATCH", body: { ratings: { [pid]: stars } } });
    toast("Thanks! Taste profile updated ✨");
    load();
  };
  const skip = async (v: Visit) => {
    await api(`/api/visits/${v.id}`, { method: "PATCH", body: { status: "skipped" } });
    load();
  };
  return (
    <Card className="p-5" id="rate-recent">
      <h3 className="text-xl">How was it? 🍽️</h3>
      <p className="mb-3 text-sm text-muted">Rate your recent picks so Grubly gets smarter.</p>
      <div className="space-y-3">
        {visits.map((v) => (
          <div key={v.id} className="rounded-2xl bg-cream p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-bold">{v.placeName}</div>
                <div className="text-xs text-muted">{new Date(v.date).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</div>
              </div>
              <button onClick={() => skip(v)} className="text-xs font-semibold text-muted hover:text-ink cursor-pointer">
                Didn&apos;t go
              </button>
            </div>
            <div className="mt-2 space-y-1">
              {v.profileIds.map((pid) =>
                profiles[pid] ? (
                  <div key={pid} className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <Avatar emoji={profiles[pid].emoji} color={profiles[pid].color} size={22} /> {profiles[pid].name}
                    </span>
                    <Stars value={v.ratings[pid] ?? 0} onChange={profiles[pid].editable ? (n) => rate(v, pid, n) : undefined} size={18} />
                  </div>
                ) : null,
              )}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
