"use client";

import { motion } from "framer-motion";
import { CUISINES, DIETARY } from "@/lib/cuisines";
import type { Baseline, DiningMode } from "@/lib/types";
import { MAX_MI, miToKm, sliderMi } from "@/lib/units";
import { Chip, cx, Dial } from "./ui";

type Level = "love" | "like" | "none" | "dislike";
const CYCLE: Level[] = ["none", "like", "love", "dislike"];
const BADGE: Record<Level, string | null> = { none: null, like: "👍", love: "😍", dislike: "🚫" };

function levelOf(b: Baseline, key: string): Level {
  if (b.loves.includes(key)) return "love";
  if (b.likes.includes(key)) return "like";
  if (b.dislikes.includes(key)) return "dislike";
  return "none";
}

export function setLevel(b: Baseline, key: string, level: Level): Baseline {
  const strip = (xs: string[]) => xs.filter((x) => x !== key);
  const next = { ...b, loves: strip(b.loves), likes: strip(b.likes), dislikes: strip(b.dislikes) };
  if (level === "love") next.loves = [...next.loves, key];
  if (level === "like") next.likes = [...next.likes, key];
  if (level === "dislike") next.dislikes = [...next.dislikes, key];
  return next;
}

/** Tap a tile to cycle: nothing → like → love → nope. */
export function CuisinePicker({ value, onChange }: { value: Baseline; onChange: (b: Baseline) => void }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3 text-xs font-semibold text-muted">
        <span>Tap to cycle:</span>
        <span>👍 like</span>
        <span>😍 love</span>
        <span>🚫 nope</span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
        {CUISINES.map((c) => {
          const lvl = levelOf(value, c.key);
          return (
            <motion.button
              key={c.key}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => onChange(setLevel(value, c.key, CYCLE[(CYCLE.indexOf(lvl) + 1) % CYCLE.length]))}
              className={cx(
                "relative flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 text-center transition cursor-pointer",
                lvl === "love" && "border-tangerine bg-tangerine-soft",
                lvl === "like" && "border-mint-ink/40 bg-mint",
                lvl === "dislike" && "border-rose-ink/30 bg-rose opacity-70",
                lvl === "none" && "border-transparent bg-white shadow-card hover:border-line",
              )}
            >
              <span className={cx("text-3xl", lvl === "dislike" && "grayscale")}>{c.emoji}</span>
              <span className="text-xs font-bold leading-tight">{c.label}</span>
              {BADGE[lvl] ? (
                <motion.span key={lvl} initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-white text-sm shadow">
                  {BADGE[lvl]}
                </motion.span>
              ) : null}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

export function DietaryPicker({ value, onChange }: { value: Baseline; onChange: (b: Baseline) => void }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {DIETARY.map((d) => (
          <Chip
            key={d.key}
            tone="mint"
            active={value.dietary.includes(d.key)}
            onClick={() =>
              onChange({ ...value, dietary: value.dietary.includes(d.key) ? value.dietary.filter((x) => x !== d.key) : [...value.dietary, d.key] })
            }
          >
            {d.emoji} {d.label}
          </Chip>
        ))}
      </div>
      <Dial
        label="Spice tolerance"
        value={value.spice}
        min={0}
        max={3}
        step={1}
        onChange={(v) => onChange({ ...value, spice: v })}
        format={(v) => ["😇 None", "🌶️ Mild", "🌶️🌶️ Medium", "🔥 Bring it"][v]}
      />
    </div>
  );
}

export function BudgetPicker({ value, onChange }: { value: Baseline; onChange: (b: Baseline) => void }) {
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 font-semibold">Usual budget</div>
        <div className="flex gap-2">
          {[1, 2, 3, 4].map((n) => (
            <Chip
              key={n}
              className="flex-1 justify-center"
              active={n >= value.priceMin && n <= value.priceMax}
              onClick={() => {
                if (n < value.priceMin) onChange({ ...value, priceMin: n });
                else if (n > value.priceMax) onChange({ ...value, priceMax: n });
                else if (n === value.priceMin && n < value.priceMax) onChange({ ...value, priceMin: n + 1 });
                else if (n === value.priceMax && n > value.priceMin) onChange({ ...value, priceMax: n - 1 });
              }}
            >
              {"$".repeat(n)}
            </Chip>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">Tap to widen or shrink the range.</p>
      </div>
      <Dial
        label="How far will you go?"
        value={sliderMi(value.maxDistanceKm)}
        min={1}
        max={MAX_MI}
        step={1}
        onChange={(v) => onChange({ ...value, maxDistanceKm: miToKm(v) })}
        format={(v) => `${v} mi`}
        left="Around the corner"
        right="Road trip"
      />
    </div>
  );
}

const MODES: { value: DiningMode; label: string }[] = [
  { value: "delivery", label: "🛵 Delivery" },
  { value: "pickup", label: "🥡 Pickup" },
  { value: "dinein", label: "🍽️ Eating out" },
];

export function HabitsPicker({ value, onChange }: { value: Baseline; onChange: (b: Baseline) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 font-semibold">How do you usually eat?</div>
        <div className="flex flex-wrap gap-2">
          {MODES.map((m) => (
            <Chip
              key={m.value}
              active={value.favoriteModes.includes(m.value)}
              onClick={() => {
                const has = value.favoriteModes.includes(m.value);
                const next = has ? value.favoriteModes.filter((x) => x !== m.value) : [...value.favoriteModes, m.value];
                if (next.length) onChange({ ...value, favoriteModes: next });
              }}
            >
              {m.label}
            </Chip>
          ))}
        </div>
      </div>
      <Dial
        label="Adventure level"
        value={value.adventurousness}
        onChange={(v) => onChange({ ...value, adventurousness: v })}
        left="🏠 My usual spots"
        right="🧭 Always something new"
      />
      <Dial
        label="How picky are you, honestly?"
        value={value.pickiness}
        onChange={(v) => onChange({ ...value, pickiness: v })}
        left="😌 I'll eat anything"
        right="🧐 Very particular"
      />
    </div>
  );
}
