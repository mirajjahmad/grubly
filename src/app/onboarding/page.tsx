"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, MapPin } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useMe, type Me } from "@/components/AppProvider";
import { LocationModal } from "@/components/LocationModal";
import { Logo } from "@/components/Logo";
import { BudgetPicker, CuisinePicker, DietaryPicker, HabitsPicker } from "@/components/PrefEditors";
import { Button, cx } from "@/components/ui";
import { api } from "@/lib/client";
import type { Baseline, Profile } from "@/lib/types";

const EMOJIS = ["😋", "🤤", "🦊", "🐻", "🐼", "🐸", "🦄", "🐙", "🌶️", "🍓", "🌮", "🍩"];

export default function OnboardingPage() {
  return (
    <Suspense>
      <Onboarding />
    </Suspense>
  );
}

function Onboarding() {
  const params = useSearchParams();
  const { me, refresh } = useMe();
  const profile = me?.profiles.find((p) => p.id === (params.get("profile") ?? me.myProfileId));
  if (!me || !profile) {
    return <div className="grid min-h-dvh place-items-center text-5xl animate-wiggle">🍽️</div>;
  }
  return <Survey key={profile.id} me={me} profile={profile} refresh={refresh} />;
}

function Survey({ me, profile, refresh }: { me: Me; profile: Profile; refresh: () => Promise<unknown> }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [baseline, setBaseline] = useState<Baseline>(profile.baseline);
  const [emoji, setEmoji] = useState(profile.emoji);
  const [notes, setNotes] = useState("");
  const [locOpen, setLocOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // Decided once, so the step list doesn't shift after the address gets saved.
  const [askLocation] = useState(me.household.lat == null);

  const isGuest = profile.userId !== me.user.id;
    const name = profile.name;

  const steps = [
    {
      key: "hello",
      title: isGuest ? `Let's set up ${name}'s taste` : `Hey ${name}! Let's learn your taste.`,
      hint: "Takes about two minutes. You can change anything later in the Taste tab.",
      body: (
        <div>
          <div className="mb-3 font-semibold">Pick an avatar</div>
          <div className="grid grid-cols-6 gap-2">
            {EMOJIS.map((e) => (
              <button
                key={e}
                onClick={() => setEmoji(e)}
                className={cx("grid aspect-square place-items-center rounded-2xl text-3xl transition cursor-pointer", emoji === e ? "bg-tangerine-soft ring-2 ring-tangerine" : "bg-white shadow-card hover:bg-line")}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ),
    },
    ...(askLocation
      ? [
          {
            key: "where",
            title: "Where's home base?",
            hint: "Grubly searches around here by default. You can use your live location any time.",
            body: (
              <div className="rounded-3xl bg-white p-6 text-center shadow-card">
                <div className="mb-3 text-5xl">📍</div>
                <p className="mb-4 font-semibold">{me.household.address ?? "No address yet"}</p>
                <Button onClick={() => setLocOpen(true)}>
                  <MapPin className="size-4" /> {me.household.address ? "Change address" : "Set address"}
                </Button>
              </div>
            ),
          },
        ]
      : []),
    {
      key: "cuisines",
      title: "What do you love?",
      hint: "Tap each one: once to like it, twice to love it, three times for “never”.",
      body: <CuisinePicker value={baseline} onChange={setBaseline} />,
    },
    {
      key: "diet",
      title: "Any food rules?",
      hint: "Allergies, diets, or things you just don't do.",
      body: <DietaryPicker value={baseline} onChange={setBaseline} />,
    },
    {
      key: "budget",
      title: "Budget & distance",
      hint: "Your usual range. You can splurge or go further on any spin.",
      body: <BudgetPicker value={baseline} onChange={setBaseline} />,
    },
    {
      key: "habits",
      title: "How do you like to eat?",
      hint: "This helps Grubly decide when to play it safe and when to surprise you.",
      body: <HabitsPicker value={baseline} onChange={setBaseline} />,
    },
    {
      key: "notes",
      title: "Anything else we should know?",
      hint: "Little rules help a lot. Write one per line.",
      body: (
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={"Ice cream is always a yes after 10pm\nSushi only from places rated 4.5+\nHates waiting in lines"}
          className="h-44 w-full resize-none rounded-3xl border border-line bg-white p-4 outline-none focus:border-tangerine"
        />
      ),
    },
  ];

  const current = steps[step];
  const last = step === steps.length - 1;

  const finish = async () => {
    setSaving(true);
    try {
      await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { baseline, emoji, onboarded: true } });
      for (const line of notes.split("\n").map((l) => l.trim()).filter((l) => l.length > 1)) {
        await api(`/api/profiles/${profile.id}`, { method: "PATCH", body: { addNote: line.slice(0, 200) } });
      }
      router.replace(isGuest ? "/crew" : "/");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pb-8 pt-6">
      <div className="mb-6 flex items-center justify-between">
        <Logo size={36} withText />
        <span className="text-sm font-semibold text-muted">
          {step + 1} / {steps.length}
        </span>
      </div>
      <div className="mb-8 h-2 overflow-hidden rounded-full bg-line">
        <motion.div className="h-full rounded-full bg-tangerine" animate={{ width: `${((step + 1) / steps.length) * 100}%` }} />
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={current.key} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }} className="flex-1">
          <h1 className="text-3xl font-extrabold sm:text-4xl">{current.title}</h1>
          <p className="mb-6 mt-2 text-muted">{current.hint}</p>
          {current.body}
        </motion.div>
      </AnimatePresence>

      <div className="sticky bottom-0 mt-8 flex gap-3 bg-cream/90 py-3 backdrop-blur">
        {step > 0 ? (
          <Button variant="outline" size="lg" onClick={() => setStep(step - 1)}>
            <ArrowLeft className="size-4" />
          </Button>
        ) : null}
        <Button size="lg" className="flex-1" loading={saving} onClick={() => (last ? finish() : setStep(step + 1))}>
          {last ? (isGuest ? `Save ${name}'s taste` : "Start spinning 🎰") : "Next"}
          {!last ? <ArrowRight className="size-4" /> : null}
        </Button>
      </div>

      <LocationModal
        open={locOpen}
        onClose={() => setLocOpen(false)}
        onPicked={async () => {
          setLocOpen(false);
          await refresh();
        }}
      />
    </div>
  );
}
