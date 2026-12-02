"use client";

import { motion } from "framer-motion";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Pick } from "@/lib/types";
import { cx, PlaceImage } from "./ui";

export interface ReelItem {
  id: string;
  name: string;
  photo: string | null;
  label: string;
  emoji: string;
}

export type SlotPhase = "idle" | "spinning" | "landing" | "done" | "vetoed";

export interface Slot {
  phase: SlotPhase;
  pick: Pick | null;
  spinId: string | null;
}

const PLACEHOLDER: ReelItem[] = ["🍕", "🍣", "🌮", "🍜", "🍔", "🥗", "🍨", "🥟", "🍛", "🥐"].map((e, i) => ({
  id: `ph-${i}`,
  name: "",
  photo: null,
  label: "",
  emoji: e,
}));

function Face({ item, final }: { item: ReelItem; final?: boolean }) {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[16px]">
      <PlaceImage photo={item.photo} emoji={item.emoji} name={item.name || item.emoji} className="absolute inset-0 h-full w-full" />
      {item.name ? (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2.5 pt-10 sm:p-4 sm:pt-12">
          <div className={cx("font-display font-bold leading-tight text-white", final ? "text-sm sm:text-xl" : "text-sm sm:text-lg")}>{item.name}</div>
          <div className="hidden text-xs font-medium text-white/80 sm:block">{item.label}</div>
        </div>
      ) : null}
    </div>
  );
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function Reel({ slot, pool, index, onLanded }: { slot: Slot; pool: ReelItem[]; index: number; onLanded: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(260);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const source = pool.length >= 4 ? pool : PLACEHOLDER;
  // Each reel gets its own shuffled loop so they don't spin in lockstep.
  const loop = useMemo(() => shuffle(source).slice(0, 10), [source]);

  const final: ReelItem | null = slot.pick
    ? { id: slot.pick.place.id, name: slot.pick.place.name, photo: slot.pick.place.photo, label: slot.pick.place.primaryLabel, emoji: slot.pick.emoji }
    : null;
  const landing = slot.phase === "landing";
  const finalId = final?.id;
  const landingStrip = useMemo(
    () => (final && landing ? [...shuffle(source.filter((s) => s.id !== final.id)).slice(0, 9 + index * 3), final] : []),
    // Rebuild only when a new pick starts landing, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finalId, landing],
  );

  return (
    <div ref={ref} className="reel-mask relative h-[clamp(190px,34vw,300px)] overflow-clip rounded-[20px] bg-[#1b1b1d] shadow-[inset_0_1px_12px_rgba(0,0,0,0.6)]">
      {slot.phase === "spinning" ? (
        <div className="animate-reel" style={{ animationDuration: `${0.5 + index * 0.08}s` }}>
          {[...loop, ...loop].map((it, i) => (
            <div key={i} style={{ height: h }} className="p-2 blur-[1.5px]">
              <Face item={it} />
            </div>
          ))}
        </div>
      ) : slot.phase === "landing" && final ? (
        <motion.div
          key={`landing-${final.id}`}
          initial={{ y: 0 }}
          animate={{ y: -(landingStrip.length - 1) * h }}
          transition={{ duration: 1.1 + index * 0.45, ease: [0.15, 0.85, 0.3, 1.04] }}
          onAnimationComplete={() => onLanded(index)}
        >
          {landingStrip.map((it, i) => (
            <div key={i} style={{ height: h }} className="p-2">
              <Face item={it} final={i === landingStrip.length - 1} />
            </div>
          ))}
        </motion.div>
      ) : slot.phase === "done" && final ? (
        <motion.div key={`done-${final.id}`} className="h-full p-2" initial={{ scale: 0.96 }} animate={{ scale: 1 }} transition={{ type: "spring", bounce: 0.5 }}>
          <Face item={final} final />
        </motion.div>
      ) : slot.phase === "vetoed" ? (
        <div className="grid h-full place-items-center p-2">
          <div className="text-center text-white/60">
            <div className="text-4xl">🙅</div>
            <div className="mt-1 text-sm font-semibold">Vetoed</div>
          </div>
        </div>
      ) : (
        <div className="grid h-full place-items-center p-2">
          <motion.div
            className="grid size-24 place-items-center rounded-full bg-white/5 text-5xl"
            animate={{ rotate: [0, -8, 8, 0] }}
            transition={{ repeat: Infinity, duration: 2.4, delay: index * 0.3 }}
          >
            {["🍕", "🍜", "🍨"][index % 3]}
          </motion.div>
        </div>
      )}
      {/* glass shine */}
      <div className="pointer-events-none absolute inset-0 rounded-[24px] bg-gradient-to-b from-white/10 via-transparent to-black/20" />
    </div>
  );
}

export function SlotMachine({
  slots,
  pool,
  onLanded,
  spinning,
}: {
  slots: Slot[];
  pool: ReelItem[];
  onLanded: (i: number) => void;
  spinning: boolean;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), spinning ? 120 : 700);
    return () => clearInterval(t);
  }, [spinning]);
  return (
    <div className="relative rounded-[26px] bg-gradient-to-b from-[#232325] to-[#121214] p-3 ring-1 ring-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-4">
      {/* marquee lights */}
      <div className="mb-3 flex justify-between px-2">
        {Array.from({ length: 14 }).map((_, i) => (
          <span
            key={i}
            className={cx("size-2 rounded-full transition-colors duration-150", (i + tick) % 3 === 0 ? "bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" : "bg-white/15")}
          />
        ))}
      </div>
      <div className={cx("grid gap-3", slots.length === 1 ? "grid-cols-1 mx-auto max-w-sm" : slots.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
        {slots.map((s, i) => (
          <Reel key={i} slot={s} pool={pool} index={i} onLanded={onLanded} />
        ))}
      </div>
    </div>
  );
}
