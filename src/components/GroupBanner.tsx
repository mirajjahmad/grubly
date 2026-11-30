"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

interface Active {
  id: string;
  hostName: string;
  isHost: boolean;
  status: string;
  needsMyVote: boolean;
}

/** "Alex started a group spin — vote now", polled so it works even without push. */
export function GroupBanner() {
  const pathname = usePathname();
  const [sessions, setSessions] = useState<Active[]>([]);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await api<{ sessions: Active[] }>("/api/sessions/active").catch(() => null);
      if (!stop && r) setSessions(r.sessions);
    };
    tick();
    const t = setInterval(tick, 12000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const s = sessions.find((x) => !pathname.startsWith(`/together/${x.id}`) && (x.needsMyVote || x.isHost || x.status === "spinning"));
  return (
    <AnimatePresence>
      {s ? (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="mx-auto mb-4 max-w-[1400px]">
          <Link
            href={`/together/${s.id}`}
            className="flex items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-white shadow-pop hover:bg-ink-soft"
          >
            <span>
              🎰 {s.isHost ? "Your group spin is live" : `${s.hostName} started a group spin`}
              <span className="ml-2 font-normal text-white/70">{s.needsMyVote ? "Your vote is needed" : "Tap to follow along"}</span>
            </span>
            <ArrowRight className="size-4 shrink-0" />
          </Link>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
