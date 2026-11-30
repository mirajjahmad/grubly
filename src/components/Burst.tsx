"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo } from "react";

const DEFAULT_EMOJIS = ["🎉", "✨", "🍕", "🌮", "🍜", "🍨", "⭐"];

// Cheap deterministic hash in [0, 1) so renders stay pure.
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** A little celebratory emoji burst when the reels land. */
export function Burst({ show, emojis = DEFAULT_EMOJIS }: { show: boolean; emojis?: string[] }) {
  const bits = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        e: emojis[i % emojis.length],
        x: (rand(i, 1) - 0.5) * 700,
        y: -120 - rand(i, 2) * 260,
        r: (rand(i, 3) - 0.5) * 540,
        d: rand(i, 4) * 0.15,
      })),
    [emojis],
  );
  return (
    <AnimatePresence>
      {show ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-1/3 z-20 flex justify-center">
          {bits.map((b, i) => (
            <motion.span
              key={i}
              className="absolute text-3xl"
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
              animate={{ x: b.x, y: [0, b.y, b.y + 380], opacity: [1, 1, 0], rotate: b.r, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.6, delay: b.d, ease: "easeOut" }}
            >
              {b.e}
            </motion.span>
          ))}
        </div>
      ) : null}
    </AnimatePresence>
  );
}
