"use client";

import { Check, Copy, MapPin, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { LocationModal } from "@/components/LocationModal";
import { NotificationSettings } from "@/components/Notifications";
import { Avatar, Button, Card, cx, Modal, SectionTitle } from "@/components/ui";
import { api } from "@/lib/client";
import { PROFILE_COLORS_CLIENT } from "@/lib/colors";

export default function CrewPage() {
  const { me, refresh, toast } = useApp();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [locOpen, setLocOpen] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [crewName, setCrewName] = useState(me.household.name);

  const copy = () => {
    navigator.clipboard.writeText(me.household.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const add = async () => {
    const { id } = await api<{ id: string }>("/api/profiles", { body: { name: newName } });
    setAdding(false);
    setNewName("");
    await refresh();
    router.push(`/onboarding?profile=${id}`);
  };
  const editing = me.profiles.find((p) => p.id === edit);

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Your crew 👯</h1>
        <p className="mt-1 text-muted">Everyone you eat with. Pick several on the Spin tab for Together mode.</p>
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <SectionTitle
            title="Profiles"
            action={
              <Button size="sm" onClick={() => setAdding(true)}>
                <Plus className="size-4" /> Add someone
              </Button>
            }
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {me.profiles.map((p) => (
              <div key={p.id} className="rounded-3xl bg-cream p-4">
                <div className="flex items-center gap-3">
                  <Avatar emoji={p.emoji} color={p.color} size={52} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-lg font-bold">{p.name}</div>
                    <div className="text-xs text-muted">
                      {p.userId === me.user.id ? "You" : p.userId ? "Has their own login" : "Uses this account"} · {p.baseline.loves.length} loves
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/onboarding?profile=${p.id}`} className="rounded-full bg-white px-3 py-1.5 text-xs font-bold hover:bg-line">
                    {p.onboarded ? "Retake survey" : "✨ Take the survey"}
                  </Link>
                  <button onClick={() => setEdit(p.id)} className="rounded-full bg-white px-3 py-1.5 text-xs font-bold hover:bg-line cursor-pointer">
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="relative bg-ink p-6 text-white">
              <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-tangerine/50 blur-2xl" />
              <div className="relative">
                <div className="text-sm font-semibold text-white/70">Invite code</div>
                <div className="my-2 font-display text-4xl font-extrabold tracking-[0.2em]">{me.household.inviteCode}</div>
                <p className="mb-4 text-sm text-white/70">Share it so your partner or friends can sign up on their own phone and join this crew.</p>
                <Button size="sm" onClick={copy}>
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy code"}
                </Button>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 p-6">
            <SectionTitle title="Settings" />
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">Crew name</span>
              <input
                value={crewName}
                onChange={(e) => setCrewName(e.target.value)}
                onBlur={async () => {
                  if (crewName.trim() && crewName !== me.household.name) {
                    await api("/api/household", { method: "PATCH", body: { name: crewName.trim() } });
                    refresh();
                  }
                }}
                className="h-11 w-full rounded-2xl border border-line bg-cream px-4 outline-none focus:border-tangerine"
              />
            </label>
            <div>
              <span className="mb-1.5 block text-sm font-semibold">Home base</span>
              <button onClick={() => setLocOpen(true)} className="flex w-full items-center gap-2 rounded-2xl border border-line bg-cream px-4 py-3 text-left text-sm hover:border-ink/20 cursor-pointer">
                <MapPin className="size-4 shrink-0 text-tangerine" />
                <span className="truncate">{me.household.address ?? "Not set"}</span>
              </button>
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-semibold">Notifications</span>
              <NotificationSettings />
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-semibold">Integrations</span>
              <div className="space-y-2 text-sm">
                <Status on={me.features.places} label="Google Places" hint="Real restaurants, hours & photos" env="GOOGLE_PLACES_API_KEY" />
                <Status on={me.features.claude} label="Claude agents" hint="Curator + Memory agents" env="ANTHROPIC_API_KEY" />
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add someone">
        <p className="mb-4 text-sm text-muted">
          For someone who&apos;ll use your phone. If they want their own login, share the invite code instead.
        </p>
        <input
          autoFocus
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Their name"
          className="mb-4 h-12 w-full rounded-2xl border border-line bg-cream px-4 outline-none focus:border-tangerine"
        />
        <Button className="w-full" disabled={!newName.trim()} onClick={add}>
          <Sparkles className="size-4" /> Add & take their survey
        </Button>
      </Modal>

      {editing ? (
        <EditProfile
          key={editing.id}
          profile={editing}
          canDelete={!editing.userId}
          onClose={() => setEdit(null)}
          onSaved={async () => {
            setEdit(null);
            await refresh();
            toast("Saved ✓");
          }}
        />
      ) : null}

      <LocationModal
        open={locOpen}
        onClose={() => setLocOpen(false)}
        onPicked={async () => {
          setLocOpen(false);
          await refresh();
          toast("Home base updated 📍");
        }}
      />
    </div>
  );
}

function Status({ on, label, hint, env }: { on: boolean; label: string; hint: string; env: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-cream px-3 py-2.5">
      <span className={cx("mt-1 size-2.5 shrink-0 rounded-full", on ? "bg-mint-ink" : "bg-muted/40")} />
      <div>
        <div className="font-semibold">
          {label} <span className={cx("text-xs", on ? "text-mint-ink" : "text-muted")}>{on ? "connected" : "off"}</span>
        </div>
        <div className="text-xs text-muted">{on ? hint : <>Set <code>{env}</code> on the server to enable</>}</div>
      </div>
    </div>
  );
}

const EMOJIS = ["😋", "🤤", "🦊", "🐻", "🐼", "🐸", "🦄", "🐙", "🌶️", "🍓", "🌮", "🍩"];

function EditProfile({
  profile,
  canDelete,
  onClose,
  onSaved,
}: {
  profile: { id: string; name: string; emoji: string; color: string };
  canDelete: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(profile.name);
  const [emoji, setEmoji] = useState(profile.emoji);
  const [color, setColor] = useState(profile.color);
  const save = async () => {
    await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { name, emoji, color } });
    onSaved();
  };
  const del = async () => {
    await api(`/api/profiles/${profile.id}`, { method: "DELETE" });
    onSaved();
  };
  return (
    <Modal open onClose={onClose} title={`Edit ${profile.name}`}>
      <div className="mb-4 flex justify-center">
        <Avatar emoji={emoji} color={color} size={84} />
      </div>
      <input value={name} onChange={(e) => setName(e.target.value)} className="mb-4 h-12 w-full rounded-2xl border border-line bg-cream px-4 font-semibold outline-none focus:border-tangerine" />
      <div className="mb-4 grid grid-cols-6 gap-2">
        {EMOJIS.map((e) => (
          <button key={e} onClick={() => setEmoji(e)} className={cx("grid aspect-square place-items-center rounded-xl text-2xl cursor-pointer", emoji === e ? "bg-tangerine-soft ring-2 ring-tangerine" : "bg-cream")}>
            {e}
          </button>
        ))}
      </div>
      <div className="mb-6 flex gap-2">
        {PROFILE_COLORS_CLIENT.map((c) => (
          <button key={c} onClick={() => setColor(c)} className={cx("size-9 rounded-full cursor-pointer", color === c && "ring-2 ring-ink ring-offset-2")} style={{ background: c }} aria-label={c} />
        ))}
      </div>
      <div className="flex gap-2">
        {canDelete ? (
          <Button variant="ghost" className="text-rose-ink" onClick={del}>
            <Trash2 className="size-4" /> Remove
          </Button>
        ) : null}
        <Button className="ml-auto" onClick={save} disabled={!name.trim()}>
          Save
        </Button>
      </div>
    </Modal>
  );
}
