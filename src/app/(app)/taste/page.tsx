"use client";

import { Bot, Brain, PenLine, RotateCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BudgetPicker, CuisinePicker, DietaryPicker, HabitsPicker } from "@/components/PrefEditors";
import { Avatar, Button, Card, Chip, cx, Empty, Modal, SectionTitle } from "@/components/ui";
import { api } from "@/lib/client";
import type { Baseline, Profile } from "@/lib/types";

interface Insight {
  label: string;
  when: string | null;
  weight: number;
}

export default function TastePage() {
  const { me } = useApp();
  const [pid, setPid] = useState(me.myProfileId ?? me.profiles[0]?.id);
  const profile = me.profiles.find((p) => p.id === pid && p.editable) ?? me.profiles.find((p) => p.relation === "me")!;
  // Keyed so switching profiles starts from that profile's saved baseline.
  return <TasteProfile key={profile.id} profile={profile} onSwitch={setPid} />;
}

function TasteProfile({ profile, onSwitch }: { profile: Profile; onSwitch: (id: string) => void }) {
  const { me, refresh, toast } = useApp();
  const setPid = onSwitch;
  const [baseline, setBaseline] = useState<Baseline>(profile.baseline);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<"cuisines" | "rules" | "budget" | "habits">("cuisines");
  const [insights, setInsights] = useState<{ loves: Insight[]; avoids: Insight[]; signals: number } | null>(null);
  const [note, setNote] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  const loadInsights = useCallback(async () => {
    setInsights(await api(`/api/insights?profileId=${profile.id}`));
  }, [profile.id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the await
    loadInsights().catch(() => {});
  }, [loadInsights]);

  const update = (b: Baseline) => {
    setBaseline(b);
    setDirty(true);
  };
  const save = async () => {
    await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { baseline } });
    await refresh();
    setDirty(false);
    toast("Taste profile saved ✓");
  };
  const addNote = async () => {
    if (note.trim().length < 2) return;
    await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { addNote: note.trim() } });
    setNote("");
    await refresh();
  };
  const removeNote = async (id: string) => {
    await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { removeNoteId: id } });
    await refresh();
  };
  const reset = async () => {
    await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { resetLearning: true } });
    setConfirmReset(false);
    await refresh();
    await loadInsights();
    toast("Learning reset. Fresh start!");
  };

  const max = Math.max(1, ...(insights ? [...insights.loves, ...insights.avoids].map((i) => Math.abs(i.weight)) : [1]));

  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">Taste profile 💛</h1>
          <p className="mt-1 text-muted">Your baseline, plus everything Grubly has picked up along the way.</p>
        </div>
        {me.profiles.filter((p) => p.editable).length > 1 ? (
          <div className="flex flex-wrap gap-2">
            {me.profiles.filter((p) => p.editable).map((p) => (
              <Chip key={p.id} tone="ink" active={p.id === profile.id} onClick={() => setPid(p.id)}>
                <Avatar emoji={p.emoji} color={p.color} size={24} /> {p.name}
              </Chip>
            ))}
          </div>
        ) : null}
      </header>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="p-5 sm:p-6 lg:col-span-3">
          <div className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1">
            {(
              [
                ["cuisines", "🍜 Cuisines"],
                ["rules", "🥕 Food rules"],
                ["budget", "💵 Budget & distance"],
                ["habits", "🧭 Habits"],
              ] as const
            ).map(([k, l]) => (
              <Chip key={k} active={tab === k} tone="ink" onClick={() => setTab(k)}>
                {l}
              </Chip>
            ))}
          </div>
          {tab === "cuisines" ? <CuisinePicker value={baseline} onChange={update} /> : null}
          {tab === "rules" ? <DietaryPicker value={baseline} onChange={update} /> : null}
          {tab === "budget" ? <BudgetPicker value={baseline} onChange={update} /> : null}
          {tab === "habits" ? <HabitsPicker value={baseline} onChange={update} /> : null}
          <div className={cx("sticky bottom-20 mt-6 flex justify-end transition lg:bottom-4", dirty ? "opacity-100" : "pointer-events-none opacity-0")}>
            <Button onClick={save}>Save changes</Button>
          </div>
        </Card>

        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <SectionTitle
              title="What Grubly has learned"
              hint={insights ? `${insights.signals} signals from spins, picks, vetoes and ratings` : "Loading…"}
              action={
                <button onClick={() => setConfirmReset(true)} className="text-muted hover:text-rose-ink cursor-pointer" title="Reset learning">
                  <RotateCcw className="size-4" />
                </button>
              }
            />
            {insights && (insights.loves.length || insights.avoids.length) ? (
              <div className="space-y-4">
                {[
                  { title: "Leaning into", items: insights.loves, color: "bg-tangerine" },
                  { title: "Steering away from", items: insights.avoids, color: "bg-rose-ink/60" },
                ].map((g) =>
                  g.items.length ? (
                    <div key={g.title}>
                      <div className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{g.title}</div>
                      <div className="space-y-2">
                        {g.items.map((i, k) => (
                          <div key={k}>
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                              <span className="font-semibold">
                                {i.label}
                                {i.when ? <span className="font-normal text-muted"> · {i.when}</span> : null}
                              </span>
                            </div>
                            <div className="mt-1 h-2 overflow-hidden rounded-full bg-cream">
                              <div className={cx("h-full rounded-full", g.color)} style={{ width: `${(Math.abs(i.weight) / max) * 100}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            ) : (
              <Empty emoji="🌱" title="Still learning" hint="Spin, pick, veto and rate a few meals. Patterns show up here, like what you want late at night." />
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle title="House rules & memories" hint="Notes the Curator always reads. Add your own or let the Memory agent write them from feedback." />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addNote();
              }}
              className="mb-3 flex gap-2"
            >
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Loves bubble tea on weekend afternoons"
                className="h-11 flex-1 rounded-2xl border border-line bg-cream px-4 text-sm outline-none focus:border-tangerine"
              />
              <Button size="sm" className="h-11" disabled={note.trim().length < 2}>
                Add
              </Button>
            </form>
            {profile.notes.length ? (
              <ul className="space-y-2">
                {[...profile.notes].reverse().map((n) => (
                  <li key={n.id} className="group flex items-start gap-2 rounded-2xl bg-cream px-3 py-2.5 text-sm">
                    {n.source === "agent" ? <Bot className="mt-0.5 size-4 shrink-0 text-lilac-ink" /> : <PenLine className="mt-0.5 size-4 shrink-0 text-tangerine" />}
                    <span className="flex-1">{n.text}</span>
                    <button onClick={() => removeNote(n.id)} className="text-muted opacity-60 hover:text-rose-ink group-hover:opacity-100 cursor-pointer" aria-label="Remove note">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Brain className="size-4" /> No notes yet.
              </p>
            )}
            {!me.features.claude ? <p className="mt-3 text-xs text-muted">Add an ANTHROPIC_API_KEY to turn on the Memory and Curator agents.</p> : null}
          </Card>
        </div>
      </div>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset what Grubly learned?">
        <p className="mb-5 text-sm text-muted">
          This wipes the learned patterns for {profile.name}. Survey answers, notes and the calendar stay. It can&apos;t be undone.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => setConfirmReset(false)}>
            Keep it
          </Button>
          <Button variant="dark" className="flex-1" onClick={reset}>
            Reset learning
          </Button>
        </div>
      </Modal>
    </div>
  );
}
