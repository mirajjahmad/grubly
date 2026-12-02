"use client";

import { Check, Copy, Crown, Link2, LogOut, Pencil, Plus, Share2, Sparkles, Trash2, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Avatar, Button, Card, Chip, cx, Empty, Modal, SectionTitle } from "@/components/ui";
import { api } from "@/lib/client";
import { PROFILE_COLORS_CLIENT } from "@/lib/colors";
import type { Crew, Profile } from "@/lib/types";

const CREW_EMOJIS = ["🍽️", "💞", "🍕", "🍣", "🌮", "🍻", "🏠", "🎉", "💼", "🎓", "⚽", "🌙"];
const EMOJIS = ["😋", "🤤", "🦊", "🐻", "🐼", "🐸", "🦄", "🐙", "🌶️", "🍓", "🌮", "🍩"];

export default function PeoplePage() {
  const { me, refresh, toast } = useApp();
  const router = useRouter();
  const [invite, setInvite] = useState<{ title: string; url: string } | null>(null);
  const [crewEdit, setCrewEdit] = useState<Partial<Crew> | null>(null);
  const [addingTo, setAddingTo] = useState<Crew | null>(null);
  const [guestOpen, setGuestOpen] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [editProfile, setEditProfile] = useState<Profile | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: string; action: string; run: () => Promise<void> } | null>(null);

  const byId = Object.fromEntries(me.profiles.map((p) => [p.id, p]));
  const guests = me.profiles.filter((p) => p.relation === "guest");

  const makeInvite = async (kind: "friend" | "crew", crew?: Crew) => {
    try {
      const { url } = await api<{ url: string }>("/api/invites", { body: { kind, crewId: crew?.id } });
      setInvite({ title: crew ? `Invite people to ${crew.emoji} ${crew.name}` : "Invite a friend", url });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't create a link");
    }
  };
  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    try {
      await fn();
      await refresh();
      if (msg) toast(msg);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong");
    }
  };
  const addGuest = async () => {
    const { id } = await api<{ id: string }>("/api/profiles", { body: { name: guestName } });
    setGuestOpen(false);
    setGuestName("");
    await refresh();
    router.push(`/onboarding?profile=${id}`);
  };

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">People 👯</h1>
          <p className="mt-1 text-muted">Crews for every kind of gathering, friends you can add to any of them, and guests without accounts.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => makeInvite("friend")}>
            <UserPlus className="size-4" /> Invite a friend
          </Button>
          <Button onClick={() => setCrewEdit({ name: "", emoji: "🍽️" })}>
            <Plus className="size-4" /> New crew
          </Button>
        </div>
      </header>

      {/* CREWS */}
      <section className="mb-8">
        <SectionTitle title="Crews" hint="Tap a crew on the Spin tab to select everyone in it." />
        {me.crews.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {me.crews.map((c) => {
              const members = c.memberProfileIds.map((id) => byId[id]).filter(Boolean) as Profile[];
              return (
                <Card key={c.id} className="p-5">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-12 place-items-center rounded-2xl bg-lilac text-2xl">{c.emoji}</span>
                      <div>
                        <div className="font-display text-xl font-bold">{c.name}</div>
                        <div className="text-xs text-muted">
                          {members.length} {members.length === 1 ? "person" : "people"}
                          {c.isOwner ? " · you own this crew" : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {c.isOwner ? (
                        <button onClick={() => setCrewEdit(c)} className="grid size-9 place-items-center rounded-full bg-cream text-muted hover:text-ink cursor-pointer" aria-label="Edit crew">
                          <Pencil className="size-4" />
                        </button>
                      ) : null}
                      <button
                        onClick={() =>
                          setConfirm({
                            title: c.isOwner ? `Delete ${c.name}?` : `Leave ${c.name}?`,
                            body: c.isOwner
                              ? "Everyone is removed from this crew and its invite links stop working. Visits on the calendar stay."
                              : "You'll stop seeing this crew. You can rejoin with an invite link.",
                            action: c.isOwner ? "Delete crew" : "Leave crew",
                            run: () =>
                              run(
                                () => (c.isOwner ? api(`/api/crews/${c.id}`, { method: "DELETE" }) : api(`/api/crews/${c.id}/members/${me.myProfileId}`, { method: "DELETE" })),
                                c.isOwner ? "Crew deleted" : "You left the crew",
                              ),
                          })
                        }
                        className="grid size-9 place-items-center rounded-full bg-cream text-muted hover:text-rose-ink cursor-pointer"
                        aria-label={c.isOwner ? "Delete crew" : "Leave crew"}
                      >
                        {c.isOwner ? <Trash2 className="size-4" /> : <LogOut className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="mb-4 flex flex-wrap gap-2">
                    {members.map((p) => {
                      const canRemove = p.relation !== "me" && (c.isOwner || p.editable);
                      return (
                        <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-cream py-1 pl-1 pr-3 text-sm font-semibold">
                          <Avatar emoji={p.emoji} color={p.color} size={26} />
                          {p.relation === "me" ? "You" : p.name}
                          {p.userId && p.userId === c.ownerUserId ? <Crown className="size-3.5 text-butter-ink" /> : null}
                          {p.relation === "guest" ? <span className="text-[10px] font-bold uppercase text-muted">guest</span> : null}
                          {canRemove ? (
                            <button
                              onClick={() => run(() => api(`/api/crews/${c.id}/members/${p.id}`, { method: "DELETE" }), `Removed ${p.name}`)}
                              className="-mr-1 text-muted hover:text-rose-ink cursor-pointer"
                              aria-label={`Remove ${p.name}`}
                            >
                              <X className="size-3.5" />
                            </button>
                          ) : null}
                        </span>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="soft" onClick={() => setAddingTo(c)}>
                      <Plus className="size-4" /> Add friends or guests
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => makeInvite("crew", c)}>
                      <Link2 className="size-4" /> Invite link
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card>
            <Empty emoji="🍽️" title="No crews yet" hint="Make one for each group you eat with: your partner, roommates, the work lunch crew, family…">
              <Button onClick={() => setCrewEdit({ name: "", emoji: "🍽️" })}>
                <Plus className="size-4" /> Create your first crew
              </Button>
            </Empty>
          </Card>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* FRIENDS */}
        <Card className="p-5">
          <SectionTitle
            title="Friends"
            hint="People with their own Grubly account. Add them to any crew."
            action={
              <Button size="sm" variant="soft" onClick={() => makeInvite("friend")}>
                <UserPlus className="size-4" /> Invite
              </Button>
            }
          />
          {me.friends.length ? (
            <div className="space-y-2">
              {me.friends.map((f) => (
                <div key={f.userId} className="flex items-center justify-between rounded-2xl bg-cream px-3 py-2">
                  <span className="flex items-center gap-2 font-semibold">
                    <Avatar emoji={f.emoji} color={f.color} size={32} /> {f.name}
                  </span>
                  <button
                    onClick={() =>
                      setConfirm({
                        title: `Remove ${f.name} as a friend?`,
                        body: "You'll still see each other in any crews you share.",
                        action: "Remove friend",
                        run: () => run(() => api(`/api/friends/${f.userId}`, { method: "DELETE" }), "Friend removed"),
                      })
                    }
                    className="text-xs font-semibold text-muted hover:text-rose-ink cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No friends yet. Send someone an invite link; once they sign up, they&apos;ll show up here.</p>
          )}
        </Card>

        {/* GUESTS */}
        <Card className="p-5">
          <SectionTitle
            title="Guests"
            hint="People without an account who use your phone. You manage their tastes."
            action={
              <Button size="sm" variant="soft" onClick={() => setGuestOpen(true)}>
                <Plus className="size-4" /> Add guest
              </Button>
            }
          />
          {guests.length ? (
            <div className="space-y-2">
              {guests.map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2 rounded-2xl bg-cream px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2 font-semibold">
                    <Avatar emoji={g.emoji} color={g.color} size={32} /> <span className="truncate">{g.name}</span>
                  </span>
                  <span className="flex shrink-0 gap-3 text-xs font-semibold">
                    <Link href={`/onboarding?profile=${g.id}`} className="text-tangerine hover:underline">
                      {g.onboarded ? "Survey" : "✨ Take survey"}
                    </Link>
                    <button onClick={() => setEditProfile(g)} className="text-muted hover:text-ink cursor-pointer">
                      Edit
                    </button>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No guests. Add someone who doesn&apos;t want their own account.</p>
          )}
        </Card>
      </div>

      <InviteModal invite={invite} onClose={() => setInvite(null)} />
      <CrewModal
        key={`crew-${crewEdit?.id ?? (crewEdit ? "new" : "none")}`}
        crew={crewEdit}
        onClose={() => setCrewEdit(null)}
        onSaved={async (msg) => {
          setCrewEdit(null);
          await refresh();
          toast(msg);
        }}
      />
      <AddMembersModal
        key={`add-${addingTo?.id ?? "none"}`}
        crew={addingTo}
        onClose={() => setAddingTo(null)}
        onInvite={() => {
          const c = addingTo;
          setAddingTo(null);
          if (c) makeInvite("crew", c);
        }}
      />
      <Modal open={guestOpen} onClose={() => setGuestOpen(false)} title="Add a guest">
        <p className="mb-4 text-sm text-muted">For someone who&apos;ll use your phone. If they want their own account, send a friend invite instead.</p>
        <input
          autoFocus
          value={guestName}
          onChange={(e) => setGuestName(e.target.value)}
          placeholder="Their name"
          className="mb-4 h-12 w-full rounded-2xl border border-line bg-cream px-4 outline-none focus:border-tangerine"
        />
        <Button className="w-full" disabled={!guestName.trim()} onClick={addGuest}>
          <Sparkles className="size-4" /> Add & take their survey
        </Button>
      </Modal>
      {editProfile ? (
        <EditGuest
          key={editProfile.id}
          profile={editProfile}
          onClose={() => setEditProfile(null)}
          onSaved={async (msg) => {
            setEditProfile(null);
            await refresh();
            toast(msg);
          }}
        />
      ) : null}
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm?.title}>
        <p className="mb-5 text-sm text-muted">{confirm?.body}</p>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant="dark"
            className="flex-1"
            onClick={async () => {
              const c = confirm;
              setConfirm(null);
              await c?.run();
            }}
          >
            {confirm?.action}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function InviteModal({ invite, onClose }: { invite: { title: string; url: string } | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  if (!invite) return null;
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <Modal open onClose={onClose} title={invite.title}>
      <p className="mb-4 text-sm text-muted">Anyone with this link can sign up (or sign in) and join. It works for 7 days, for up to 25 people.</p>
      <div className="mb-4 flex items-center gap-2 rounded-2xl border border-line bg-cream p-2 pl-4">
        <span className="flex-1 truncate text-sm font-medium">{invite.url}</span>
        <Button
          size="sm"
          variant="dark"
          onClick={() => {
            navigator.clipboard.writeText(invite.url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      {canShare ? (
        <Button className="w-full" onClick={() => navigator.share({ title: "Join me on Grubly", text: "Let's stop arguing about where to eat 🎰", url: invite.url }).catch(() => {})}>
          <Share2 className="size-4" /> Share…
        </Button>
      ) : null}
    </Modal>
  );
}

function CrewModal({ crew, onClose, onSaved }: { crew: Partial<Crew> | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(crew?.name ?? "");
  const [emoji, setEmoji] = useState(crew?.emoji ?? "🍽️");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!crew) return null;
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (crew.id) await api(`/api/crews/${crew.id}`, { method: "PATCH", body: { name, emoji } });
      else await api("/api/crews", { body: { name, emoji } });
      onSaved(crew.id ? "Crew updated" : "Crew created 🎉");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={crew.id ? "Edit crew" : "New crew"}>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Date nights, Roommates, Work lunch"
        className="mb-4 h-12 w-full rounded-2xl border border-line bg-cream px-4 font-display text-lg font-bold outline-none focus:border-tangerine"
      />
      <div className="mb-5 grid grid-cols-6 gap-2">
        {CREW_EMOJIS.map((e) => (
          <button key={e} onClick={() => setEmoji(e)} className={cx("grid aspect-square place-items-center rounded-xl text-2xl cursor-pointer", emoji === e ? "bg-lilac ring-2 ring-lilac-ink" : "bg-cream")}>
            {e}
          </button>
        ))}
      </div>
      {err ? <p className="mb-3 text-sm text-rose-ink">{err}</p> : null}
      <Button className="w-full" onClick={save} loading={busy} disabled={!name.trim()}>
        {crew.id ? "Save" : "Create crew"}
      </Button>
    </Modal>
  );
}

function AddMembersModal({ crew, onClose, onInvite }: { crew: Crew | null; onClose: () => void; onInvite: () => void }) {
  const { me, refresh, toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  if (!crew) return null;
  const candidates = me.profiles.filter((p) => (p.relation === "friend" || p.relation === "guest") && !crew.memberProfileIds.includes(p.id));
  const add = async (p: Profile) => {
    setBusy(p.id);
    try {
      await api(`/api/crews/${crew.id}/members`, { body: { profileId: p.id } });
      await refresh();
      toast(`${p.name} added to ${crew.name}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't add them");
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal open onClose={onClose} title={`Add to ${crew.emoji} ${crew.name}`}>
      {candidates.length ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {candidates.map((p) => (
            <Chip key={p.id} onClick={() => add(p)} className={busy === p.id ? "opacity-50" : undefined}>
              <Avatar emoji={p.emoji} color={p.color} size={24} /> {p.name}
              <span className="text-[10px] font-bold uppercase text-muted">{p.relation}</span>
              <Plus className="size-3.5" />
            </Chip>
          ))}
        </div>
      ) : (
        <p className="mb-4 text-sm text-muted">All your friends and guests are already in this crew.</p>
      )}
      <Button variant="outline" className="w-full" onClick={onInvite}>
        <Link2 className="size-4" /> Invite someone new with a link
      </Button>
    </Modal>
  );
}

function EditGuest({ profile, onClose, onSaved }: { profile: Profile; onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(profile.name);
  const [emoji, setEmoji] = useState(profile.emoji);
  const [color, setColor] = useState(profile.color);
  const save = async () => {
    await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { name, emoji, color } });
    onSaved("Saved ✓");
  };
  const del = async () => {
    await api(`/api/profiles/${profile.id}`, { method: "DELETE" });
    onSaved(`${profile.name} removed`);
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
        <Button variant="ghost" className="text-rose-ink" onClick={del}>
          <Trash2 className="size-4" /> Remove guest
        </Button>
        <Button className="ml-auto" onClick={save} disabled={!name.trim()}>
          Save
        </Button>
      </div>
    </Modal>
  );
}
