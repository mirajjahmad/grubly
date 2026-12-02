"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { KindPicker } from "@/components/KindPicker";
import { Button, Card, Chip, cx, Dial, Modal, Segmented, SectionTitle, Toggle } from "@/components/ui";
import { api } from "@/lib/client";
import { MAX_MI, miToKm, sliderMi } from "@/lib/units";
import { CUISINES } from "@/lib/cuisines";
import type { Dials, Mood } from "@/lib/types";

const VIBE_FEATURES: { key: string; label: string }[] = [
  { key: "vibe:dessert", label: "🍨 Sweet stuff" },
  { key: "vibe:late", label: "🌙 Open late" },
  { key: "vibe:light", label: "🥗 Light" },
  { key: "vibe:indulgent", label: "🧈 Indulgent" },
  { key: "vibe:fast", label: "⚡ Quick & casual" },
  { key: "vibe:sitdown", label: "🍷 Sit-down" },
  { key: "vibe:toprated", label: "⭐ Top rated" },
  { key: "vibe:close", label: "📍 Really close" },
  { key: "vibe:new", label: "🧭 Never been" },
  { key: "vibe:regular", label: "🏠 Our regulars" },
];
const PRICE_FEATURES = [1, 2, 3, 4].map((n) => ({ key: `price:${n}`, label: "$".repeat(n) }));
const CUISINE_FEATURES = CUISINES.map((c) => ({ key: `c:${c.key}`, label: `${c.emoji} ${c.label}` }));

const CYCLE = [0, 1, 2, -1.5];
const BADGE: Record<string, string> = { "1": "+", "2": "++", "-1.5": "−" };

export default function TunerPage() {
  const { me, refresh, toast } = useApp();
  const [dials, setDials] = useState<Dials>(me.settings.dials);
  const [editing, setEditing] = useState<Partial<Mood> | null>(null);
  // Autosave dials (debounced), only when they differ from what's saved.
  const savedDials = JSON.stringify(me.settings.dials);
  useEffect(() => {
    if (JSON.stringify(dials) === savedDials) return;
    const t = setTimeout(async () => {
      await api("/api/account/settings", { method: "PATCH", body: { dials } });
      await refresh();
      toast("Wheel tuned ✓");
    }, 700);
    return () => clearTimeout(t);
  }, [dials, savedDials, refresh, toast]);

  const set = <K extends keyof Dials>(k: K, v: Dials[K]) => setDials((d) => ({ ...d, [k]: v }));

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Tune the wheel 🎛️</h1>
        <p className="mt-1 text-muted">Set how the spinner behaves by default, and build moods you can tap before a spin.</p>
      </header>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="space-y-7 p-6 lg:col-span-2">
          <SectionTitle title="Default dials" hint="Saved automatically" />
          <div>
            <div className="mb-2 font-semibold">How many options per spin?</div>
            <Segmented
              value={String(dials.shortlistSize) as "1" | "2" | "3"}
              onChange={(v) => set("shortlistSize", Number(v))}
              options={[
                { value: "1", label: "Just decide" },
                { value: "2", label: "2" },
                { value: "3", label: "3" },
              ]}
            />
          </div>
          <div>
            <div className="mb-2 font-semibold">Budget</div>
            <div className="flex gap-2">
              {[1, 2, 3, 4].map((n) => (
                <Chip
                  key={n}
                  className="flex-1 justify-center"
                  active={n >= dials.budgetMin && n <= dials.budgetMax}
                  onClick={() => {
                    if (n < dials.budgetMin) set("budgetMin", n);
                    else if (n > dials.budgetMax) set("budgetMax", n);
                    else if (n === dials.budgetMin && n < dials.budgetMax) set("budgetMin", n + 1);
                    else if (n === dials.budgetMax && n > dials.budgetMin) set("budgetMax", n - 1);
                  }}
                >
                  {"$".repeat(n)}
                </Chip>
              ))}
            </div>
          </div>
          <Dial label="Max distance" value={sliderMi(dials.maxDistanceKm)} min={1} max={MAX_MI} step={1} onChange={(v) => set("maxDistanceKm", miToKm(v))} format={(v) => `${v} mi`} />
          <Dial label="Familiar ↔ New" value={dials.adventure} onChange={(v) => set("adventure", v)} left="🏠 Our regulars" right="🧭 Somewhere new" />
          <Dial label="Light ↔ Indulgent" value={dials.indulgence} onChange={(v) => set("indulgence", v)} left="🥗 Keep it light" right="🍟 Go all in" />
          <Dial label="Predictable ↔ Chaos" value={dials.surprise} onChange={(v) => set("surprise", v)} left="🎯 Best match" right="🎲 Surprise me" />
          <div>
            <div className="mb-2 font-semibold">What can be picked?</div>
            <KindPicker value={dials.placeKinds} onChange={(v) => set("placeKinds", v)} />
          </div>
          <Toggle checked={dials.openNowOnly} onChange={(v) => set("openNowOnly", v)} label="Only places open right now" />
        </Card>

        <div className="lg:col-span-3">
          <Card className="p-6">
            <SectionTitle
              title="Moods"
              hint="Tap moods before a spin to steer it. The Curator agent reads the descriptions too."
              action={
                <Button size="sm" onClick={() => setEditing({ name: "", emoji: "✨", description: "", boosts: {} })}>
                  <Plus className="size-4" /> New mood
                </Button>
              }
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {me.moods.map((m) => (
                <div key={m.id} className="group rounded-3xl bg-cream p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="grid size-12 place-items-center rounded-2xl bg-white text-2xl shadow-card">{m.emoji}</span>
                      <div>
                        <div className="font-display text-lg font-bold">{m.name}</div>
                        <div className="text-xs text-muted">{Object.keys(m.boosts).length} boosts</div>
                      </div>
                    </div>
                    <button onClick={() => setEditing(m)} className="grid size-9 place-items-center rounded-full bg-white text-muted hover:text-ink cursor-pointer" aria-label="Edit mood">
                      <Pencil className="size-4" />
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-ink-soft">{m.description}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <MoodEditor
        key={editing?.id ?? (editing ? "new" : "none")}
        mood={editing}
        onClose={() => setEditing(null)}
        onSaved={async (msg) => {
          setEditing(null);
          await refresh();
          toast(msg);
        }}
      />
    </div>
  );
}

function MoodEditor({ mood, onClose, onSaved }: { mood: Partial<Mood> | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [m, setM] = useState<Partial<Mood>>(mood ?? {});
  const [busy, setBusy] = useState(false);
  if (!mood) return null;
  const boosts = m.boosts ?? {};
  const cycle = (k: string) => {
    const cur = boosts[k] ?? 0;
    const i = CYCLE.findIndex((c) => Math.abs(c - cur) < 0.01);
    const next = CYCLE[(i + 1) % CYCLE.length];
    const b = { ...boosts };
    if (next === 0) delete b[k];
    else b[k] = next;
    setM({ ...m, boosts: b });
  };
  const save = async () => {
    setBusy(true);
    try {
      const body = { name: m.name, emoji: m.emoji, description: m.description ?? "", boosts };
      if (mood.id) await api(`/api/moods/${mood.id}`, { method: "PATCH", body });
      else await api("/api/moods", { body });
      onSaved(mood.id ? "Mood updated" : "New mood added 🎉");
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!mood.id) return;
    await api(`/api/moods/${mood.id}`, { method: "DELETE" });
    onSaved("Mood deleted");
  };

  const group = (title: string, items: { key: string; label: string }[]) => (
    <div className="mb-4">
      <div className="mb-2 text-sm font-semibold text-muted">{title}</div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((f) => {
          const v = boosts[f.key] ?? 0;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => cycle(f.key)}
              className={cx(
                "relative rounded-full border px-3 py-1.5 text-sm font-semibold transition cursor-pointer",
                v > 0 ? "border-tangerine bg-tangerine-soft text-tangerine-dark" : v < 0 ? "border-rose-ink/30 bg-rose text-rose-ink" : "border-line bg-white text-ink-soft",
              )}
            >
              {f.label}
              {v ? <span className="ml-1 font-extrabold">{BADGE[String(v)]}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <Modal open={!!mood} onClose={onClose} title={mood.id ? "Edit mood" : "New mood"} wide>
      <div className="mb-4 flex gap-3">
        <input
          value={m.emoji ?? ""}
          onChange={(e) => setM({ ...m, emoji: e.target.value })}
          className="h-14 w-16 rounded-2xl border border-line bg-cream text-center text-3xl outline-none focus:border-tangerine"
          aria-label="Emoji"
        />
        <input
          value={m.name ?? ""}
          onChange={(e) => setM({ ...m, name: e.target.value })}
          placeholder="Mood name, e.g. Rainy day"
          className="h-14 flex-1 rounded-2xl border border-line bg-cream px-4 font-display text-lg font-bold outline-none focus:border-tangerine"
        />
      </div>
      <textarea
        value={m.description ?? ""}
        onChange={(e) => setM({ ...m, description: e.target.value })}
        placeholder="Describe the vibe in plain words. The Curator reads this, e.g. “something warm we can eat on the couch”"
        className="mb-5 h-20 w-full resize-none rounded-2xl border border-line bg-cream p-3 text-sm outline-none focus:border-tangerine"
      />
      <p className="mb-3 text-xs font-semibold text-muted">Tap to boost: + / ++ / − (avoid)</p>
      {group("Vibes", VIBE_FEATURES)}
      {group("Price", PRICE_FEATURES)}
      {group("Cuisines", CUISINE_FEATURES)}
      <div className="mt-6 flex gap-2">
        {mood.id ? (
          <Button variant="ghost" onClick={del} className="text-rose-ink">
            <Trash2 className="size-4" /> Delete
          </Button>
        ) : null}
        <Button className="ml-auto" onClick={save} loading={busy} disabled={!m.name?.trim() || !m.emoji?.trim()}>
          Save mood
        </Button>
      </div>
    </Modal>
  );
}
