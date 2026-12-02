"use client";

import { motion } from "framer-motion";
import { Check, Crown, RotateCcw, ThumbsDown, ThumbsUp, X } from "lucide-react";
import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Burst } from "@/components/Burst";
import { OrderSheet } from "@/components/OrderSheet";
import { SlotMachine, type Slot } from "@/components/SlotMachine";
import { Avatar, Button, Card, cx, Empty } from "@/components/ui";
import { api } from "@/lib/client";
import type { DiningMode, Pick, Profile } from "@/lib/types";

interface View {
  id: string;
  status: "spinning" | "voting" | "decided" | "cancelled" | "failed";
  round: number;
  hostUserId: string;
  profileIds: string[];
  picks: Pick[];
  teaser: string | null;
  votes: Record<string, Record<string, number>>;
  winnerPlaceId: string | null;
  visitId: string | null;
  error: string | null;
  mode: DiningMode;
  deadlocked: boolean;
}

export default function TogetherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { me, toast } = useApp();
  const [view, setView] = useState<View | null>(null);
  const [missing, setMissing] = useState(false);
  const [landed, setLanded] = useState<Record<string, boolean>>({}); // `${round}:${i}` -> landed
  const [orderOpen, setOrderOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await api<View>(`/api/sessions/${id}`));
    } catch {
      setMissing(true);
    }
  }, [id]);

  // Poll while the session is live.
  const live = !view || view.status === "spinning" || view.status === "voting";
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the await
    load();
    if (!live) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(), 2000);
    return () => clearInterval(t);
  }, [load, live]);

  const isHost = view?.hostUserId === me.user.id;
  const party = useMemo(() => (view ? (view.profileIds.map((pid) => me.profiles.find((p) => p.id === pid)).filter(Boolean) as Profile[]) : []), [view, me.profiles]);
  // Profiles this device votes for: your own, plus login-less profiles if you're the host.
  const mine = party.filter((p) => p.userId === me.user.id || (!p.userId && p.ownerUserId === me.user.id));

  const count = view?.picks.length || 3;
  const slots: Slot[] = useMemo(() => {
    if (!view) return [];
    if (view.status === "spinning" || !view.picks.length) return Array.from({ length: 3 }, () => ({ phase: view.status === "spinning" ? "spinning" : "idle", pick: null, spinId: null }));
    return view.picks.map((p, i) => ({ phase: landed[`${view.round}:${i}`] ? "done" : "landing", pick: p, spinId: null }));
  }, [view, landed]);
  const allLanded = view ? view.picks.every((_, i) => landed[`${view.round}:${i}`]) : false;

  const prevStatus = useRef<string | null>(null);
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    if (view?.status === "decided" && prevStatus.current && prevStatus.current !== "decided") {
      setBurst(true);
      const t = setTimeout(() => setBurst(false), 1800);
      prevStatus.current = view.status;
      return () => clearTimeout(t);
    }
    prevStatus.current = view?.status ?? null;
  }, [view?.status]);

  const vote = async (profileId: string, placeId: string, value: 1 | -1) => {
    // Optimistic update so taps feel instant.
    setView((v) => (v ? { ...v, votes: { ...v.votes, [profileId]: { ...(v.votes[profileId] ?? {}), [placeId]: value } } } : v));
    try {
      setView(await api<View>(`/api/sessions/${id}/vote`, { body: { profileId, placeId, value } }));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Vote failed");
      load();
    }
  };
  const hostAction = async (path: "respin" | "decide", body?: unknown) => {
    setBusy(true);
    try {
      setView(await api<View>(`/api/sessions/${id}/${path}`, { body: body ?? {} }));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    await api(`/api/sessions/${id}`, { method: "DELETE" });
    load();
  };

  if (missing) return <Empty emoji="🫥" title="This group spin is gone" hint="It may have been cancelled."><Link href="/" className="font-semibold text-tangerine">Back to Spin</Link></Empty>;
  if (!view) return <div className="grid min-h-[50vh] place-items-center text-5xl animate-wiggle">🎰</div>;

  const winner = view.picks.find((p) => p.place.id === view.winnerPlaceId) ?? null;
  const waitingOn = party.filter((p) => view.picks.some((pk) => view.votes[p.id]?.[pk.place.id] == null));

  const headline =
    view.status === "spinning"
      ? "Spinning for the whole crew…"
      : view.status === "decided"
        ? `It's ${winner?.place.name}! 🎉`
        : view.status === "cancelled"
          ? "This group spin was cancelled"
          : view.status === "failed"
            ? "The spin hit a snag"
            : view.deadlocked
              ? "Everything got a veto 😅"
              : (view.teaser ?? "Vote on the shortlist");

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-5">
        <p className="text-sm font-semibold text-muted">Together mode · round {view.round}</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Group spin 💞</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          {party.map((p) => {
            const done = view.picks.length > 0 && view.picks.every((pk) => view.votes[p.id]?.[pk.place.id] != null);
            return (
              <span key={p.id} className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold shadow-card", done ? "bg-mint text-mint-ink" : "bg-white")}>
                <Avatar emoji={p.emoji} color={p.color} size={22} /> {p.name}
                {p.userId === view.hostUserId ? <Crown className="size-3.5 text-butter-ink" /> : null}
                {view.status === "voting" ? done ? <Check className="size-3.5" /> : <span className="animate-pulse-soft text-xs text-muted">voting…</span> : null}
              </span>
            );
          })}
        </div>
      </header>

      <div className="relative overflow-clip rounded-[34px] bg-ink p-4 text-white shadow-pop sm:p-6">
        <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-tangerine/40 blur-3xl" />
        <Burst show={burst} />
        <h2 className="relative mb-4 text-2xl font-extrabold sm:text-3xl">{headline}</h2>
        {view.status === "failed" ? (
          <p className="relative mb-4 text-sm text-white/70">{view.error}</p>
        ) : null}
        {view.status === "decided" && winner ? (
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative mx-auto max-w-sm">
            <SlotMachine slots={[{ phase: "done", pick: winner, spinId: null }]} pool={[]} onLanded={() => {}} spinning={false} />
            <p className="mt-3 text-center text-white/80">{winner.why}</p>
            <div className="mt-4 flex justify-center">
              <Button size="lg" onClick={() => setOrderOpen(true)}>Order / book it</Button>
            </div>
          </motion.div>
        ) : view.status !== "cancelled" ? (
          <div className="relative">
            <SlotMachine
              slots={slots}
              pool={[]}
              spinning={view.status === "spinning"}
              onLanded={(i) => setLanded((l) => ({ ...l, [`${view.round}:${i}`]: true }))}
            />
          </div>
        ) : null}

        {isHost && (view.status === "voting" || view.status === "failed") ? (
          <div className="relative mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" className="text-white/70 hover:bg-white/10" onClick={cancel}>
              <X className="size-4" /> Cancel
            </Button>
            <Button variant={view.deadlocked || view.status === "failed" ? "primary" : "outline"} onClick={() => hostAction("respin")} loading={busy}>
              <RotateCcw className="size-4" /> Spin a new shortlist
            </Button>
          </div>
        ) : null}
      </div>

      {view.status === "voting" && allLanded ? (
        <>
          {waitingOn.length && !view.deadlocked ? (
            <p className="mt-4 text-center text-sm text-muted">
              Waiting on {waitingOn.map((p) => p.name).join(", ")}. It locks in automatically once everyone has voted.
            </p>
          ) : view.deadlocked ? (
            <p className="mt-4 text-center text-sm text-muted">
              {isHost ? "Spin a new shortlist, or pick one anyway below." : "The host can spin a new shortlist."}
            </p>
          ) : null}
          <div className={cx("mt-4 grid gap-3", count === 1 ? "mx-auto max-w-sm" : count === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
            {view.picks.map((pick) => (
              <VoteCard
                key={pick.place.id}
                pick={pick}
                party={party}
                mine={mine}
                votes={view.votes}
                onVote={vote}
                onPick={isHost ? () => hostAction("decide", { placeId: pick.place.id }) : undefined}
              />
            ))}
          </div>
        </>
      ) : null}

      <OrderSheet
        key={`order-${winner?.place.id ?? "none"}`}
        place={winner?.place ?? null}
        mode={view.mode}
        partySize={party.length}
        name={me.user.name.split(" ")[0]}
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
      />
    </div>
  );
}

function VoteCard({
  pick,
  party,
  mine,
  votes,
  onVote,
  onPick,
}: {
  pick: Pick;
  party: Profile[];
  mine: Profile[];
  votes: Record<string, Record<string, number>>;
  onVote: (profileId: string, placeId: string, value: 1 | -1) => void;
  onPick?: () => void;
}) {
  const id = pick.place.id;
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="flex h-full flex-col p-4">
        <div className="mb-1 flex items-start gap-2">
          <span className="text-2xl leading-none">{pick.emoji}</span>
          <div className="min-w-0">
            <div className="font-display text-[17px] font-bold leading-tight">{pick.headline}</div>
            <div className="truncate text-xs font-semibold text-muted">{pick.place.name}</div>
          </div>
        </div>
        <p className="mb-3 text-sm text-ink-soft">{pick.why}</p>

        {/* Everyone's votes */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {party.map((p) => {
            const v = votes[p.id]?.[id];
            return (
              <span
                key={p.id}
                title={p.name}
                className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold", v === 1 ? "bg-mint text-mint-ink" : v === -1 ? "bg-rose text-rose-ink" : "bg-cream text-muted")}
              >
                {p.emoji} {v === 1 ? "yes" : v === -1 ? "no" : "…"}
              </span>
            );
          })}
        </div>

        <div className="mt-auto space-y-2">
          {mine.map((p) => {
            const v = votes[p.id]?.[id];
            return (
              <div key={p.id} className="flex items-center gap-2">
                {mine.length > 1 ? <span className="w-16 truncate text-xs font-semibold text-muted">{p.name}</span> : null}
                <Button size="sm" variant={v === -1 ? "dark" : "outline"} className="flex-1" onClick={() => onVote(p.id, id, -1)}>
                  <ThumbsDown className="size-4" /> No
                </Button>
                <Button size="sm" variant={v === 1 ? "primary" : "soft"} className="flex-1" onClick={() => onVote(p.id, id, 1)}>
                  <ThumbsUp className="size-4" /> Yes
                </Button>
              </div>
            );
          })}
          {onPick ? (
            <button onClick={onPick} className="w-full pt-1 text-center text-xs font-semibold text-muted hover:text-tangerine cursor-pointer">
              Host: just pick this one
            </button>
          ) : null}
        </div>
      </Card>
    </motion.div>
  );
}
