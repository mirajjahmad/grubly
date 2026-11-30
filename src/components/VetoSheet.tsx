"use client";

import { useState } from "react";
import type { Place, Profile } from "@/lib/types";
import { Avatar, Button, Chip, Modal } from "./ui";

const REASONS = [
  "Not feeling it",
  "Had it recently",
  "Too pricey",
  "Too far",
  "Too heavy right now",
  "Never liked this place",
  "Not this cuisine today",
];

export function VetoSheet({
  place,
  party,
  open,
  onClose,
  onSubmit,
}: {
  place: Place | null;
  party: Profile[];
  open: boolean;
  onClose: () => void;
  onSubmit: (reason: string, profileIds: string[]) => void;
}) {
  const [reasons, setReasons] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [who, setWho] = useState<string[]>(party.map((p) => p.id));
  const toggle = (r: string) => setReasons((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]));

  if (!place) return null;
  const submit = () => {
    const reason = [...reasons, text.trim()].filter(Boolean).join("; ");
    onSubmit(reason, who.length ? who : party.map((p) => p.id));
    setReasons([]);
    setText("");
  };

  return (
    <Modal open={open} onClose={onClose} title={<>Nope to {place.name}? 🙅</>}>
      <p className="mb-4 text-sm text-muted">Tell Grubly why and it&apos;ll learn. Skip it if you just want a different option.</p>
      {party.length > 1 ? (
        <div className="mb-4">
          <div className="mb-2 text-sm font-semibold">Who&apos;s vetoing?</div>
          <div className="flex flex-wrap gap-2">
            {party.map((p) => (
              <Chip key={p.id} active={who.includes(p.id)} tone="ink" onClick={() => setWho((w) => (w.includes(p.id) ? w.filter((x) => x !== p.id) : [...w, p.id]))}>
                <Avatar emoji={p.emoji} color={p.color} size={22} /> {p.name}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      <div className="mb-4 flex flex-wrap gap-2">
        {REASONS.map((r) => (
          <Chip key={r} active={reasons.includes(r)} tone="rose" onClick={() => toggle(r)}>
            {r}
          </Chip>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Anything else? e.g. “only want sweets after 10pm”"
        className="mb-4 h-20 w-full resize-none rounded-2xl border border-line bg-cream p-3 text-sm outline-none focus:border-tangerine"
      />
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={() => onSubmit("", who)}>
          Just swap it
        </Button>
        <Button className="flex-1" onClick={submit}>
          Veto & swap
        </Button>
      </div>
    </Modal>
  );
}
