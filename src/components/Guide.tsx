"use client";

import { ArrowLeft, ArrowRight, Check, MoreVertical, PlusSquare, Share } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button, cx, Modal } from "./ui";

// The "how Grubly works" guide: shown once automatically (new and existing accounts),
// then any time from the "How to use" buttons.

type Platform = "ios" | "android" | "desktop";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function detect(): { platform: Platform; installed: boolean } {
  if (typeof window === "undefined") return { platform: "desktop", installed: false };
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const installed =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return { platform: ios ? "ios" : android ? "android" : "desktop", installed };
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{n}</span>
      <span className="pt-0.5 text-sm leading-relaxed">{children}</span>
    </li>
  );
}

function Point({ emoji, title, children }: { emoji: string; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3.5 rounded-2xl bg-cream px-4 py-3.5">
      <div className="text-2xl leading-none">{emoji}</div>
      <div>
        <div className="font-semibold">{title}</div>
        <div className="text-sm leading-relaxed text-muted">{children}</div>
      </div>
    </div>
  );
}

function HomeScreen() {
  const [{ platform, installed }] = useState(detect);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (installed)
    return (
      <Point emoji="✅" title="You're already on your home screen">
        Nice. Grubly opens full-screen and can send you notifications.
      </Point>
    );

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted">
        Grubly works like an app when it lives on your home screen: one tap to open, full-screen, and it can remind you to rate your meals.
      </p>
      {prompt ? (
        <Button
          className="w-full"
          onClick={async () => {
            await prompt.prompt();
            setPrompt(null);
          }}
        >
          <PlusSquare className="size-4" /> Add Grubly to this device
        </Button>
      ) : null}
      {platform === "ios" ? (
        <ol className="space-y-3">
          <Step n={1}>
            Open <b>eatgrubly.com</b> in <b>Safari</b>.
          </Step>
          <Step n={2}>
            Tap the <b>Share</b> button <Share className="inline size-4 -translate-y-0.5" /> at the bottom of the screen.
          </Step>
          <Step n={3}>
            Scroll down and tap <b>Add to Home Screen</b> <PlusSquare className="inline size-4 -translate-y-0.5" />, then <b>Add</b>.
          </Step>
          <Step n={4}>Open Grubly from your home screen, then turn on notifications under You.</Step>
        </ol>
      ) : platform === "android" ? (
        <ol className="space-y-3">
          <Step n={1}>
            Open <b>eatgrubly.com</b> in <b>Chrome</b>.
          </Step>
          <Step n={2}>
            Tap the menu <MoreVertical className="inline size-4 -translate-y-0.5" /> in the top-right corner.
          </Step>
          <Step n={3}>
            Tap <b>Add to Home screen</b> (or <b>Install app</b>), then <b>Install</b>.
          </Step>
        </ol>
      ) : (
        <ol className="space-y-3">
          <Step n={1}>
            <b>On your phone:</b> open eatgrubly.com. On iPhone use Safari → Share → <b>Add to Home Screen</b>. On Android use Chrome → ⋮ → <b>Add to Home screen</b>.
          </Step>
          <Step n={2}>
            <b>On this computer:</b> in Chrome or Edge, click the install icon at the right end of the address bar.
          </Step>
        </ol>
      )}
    </div>
  );
}

const SLIDES: { emoji: string; title: ReactNode; body: () => ReactNode }[] = [
  {
    emoji: "🎰",
    title: (
      <>
        Welcome to <em>Grubly</em>
      </>
    ),
    body: () => (
      <div className="space-y-4">
        <p className="leading-relaxed text-muted">Grubly ends the &ldquo;where should we eat?&rdquo; debate. Here&apos;s the whole loop in under a minute:</p>
        <div className="grid grid-cols-5 gap-1 text-center text-xs font-medium">
          {[
            ["⚙️", "Set up"],
            ["🎰", "Spin"],
            ["🗳️", "Pick"],
            ["🛵", "Go"],
            ["⭐", "Rate"],
          ].map(([e, l]) => (
            <div key={l} className="rounded-2xl bg-cream px-1 py-3">
              <div className="text-xl">{e}</div>
              {l}
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    emoji: "⚙️",
    title: (
      <>
        Set the <em>scene</em>
      </>
    ),
    body: () => (
      <div className="space-y-2.5">
        <Point emoji="📍" title="Where you are">
          Set your address once on the Spin tab. Grubly only suggests places nearby.
        </Point>
        <Point emoji="👥" title="Who's eating">
          Tap the people eating with you, or a whole crew. Add friends from the People tab.
        </Point>
        <Point emoji="💭" title="The mood">
          Choose a mood, type a craving (&ldquo;something soupy&rdquo;), and choose delivery, pickup or eating out.
        </Point>
      </div>
    ),
  },
  {
    emoji: "🎯",
    title: (
      <>
        Spin the <em>wheel</em>
      </>
    ),
    body: () => (
      <div className="space-y-2.5">
        <Point emoji="🎰" title="Hit Spin">Grubly scouts nearby places, scores them for everyone at the table, and lands on 1–3 picks.</Point>
        <Point emoji="👎" title="Not feeling one?">
          Tap <b>Nope</b> and say why. That place is swapped out, and Grubly remembers the reason.
        </Point>
        <Point emoji="🔄" title="Nothing hitting?">
          <b>Spin again</b> for a fresh set.
        </Point>
      </div>
    ),
  },
  {
    emoji: "🗳️",
    title: (
      <>
        Everyone <em>picks</em>
      </>
    ),
    body: () => (
      <div className="space-y-2.5">
        <Point emoji="📱" title="Eating together?">
          Choose your crew, then tap <b>Vote on our phones</b>. Everyone gets the same spin on their own phone and votes.
        </Point>
        <Point emoji="🤝" title="Grubly settles it">
          Picks are chosen so nobody gets stuck with something they hate. Once the votes are in, the winner is locked in for everyone.
        </Point>
        <p className="px-1 text-xs text-muted">Make sure everyone has joined and voted. The more people vote, the better the pick.</p>
      </div>
    ),
  },
  {
    emoji: "🛵",
    title: (
      <>
        Lock it <em>in</em>
      </>
    ),
    body: () => (
      <div className="space-y-2.5">
        <Point emoji="✅" title="Tap “Let's go!”">
          It goes straight onto your <b>Calendar</b>, so Grubly knows where you actually ate.
        </Point>
        <Point emoji="🛍️" title="Order or book">Open the place on DoorDash, Uber Eats or Grubhub, book a table, or call them.</Point>
        <Point emoji="📝" title="Ate somewhere else?">
          Log it from <b>Calendar → Log a meal</b> so your history stays complete.
        </Point>
      </div>
    ),
  },
  {
    emoji: "⭐",
    title: (
      <>
        Rate the <em>meal</em>
      </>
    ),
    body: () => (
      <div className="space-y-2.5">
        <Point emoji="🔔" title="“How was it?”">After you eat, Grubly asks how it was. Give it some stars and a quick note.</Point>
        <Point emoji="🧠" title="It learns your patterns">
          Grubly learns what each of you likes, and when: sweets late at night, something light for lunch, comfort food on a rainy Sunday.
        </Point>
        <Point emoji="🎛️" title="Fine-tune any time">
          Use <b>Tuner</b> to adjust budget, distance and adventurousness, and <b>Taste</b> to see what Grubly has learned.
        </Point>
      </div>
    ),
  },
  {
    emoji: "📲",
    title: (
      <>
        Add to your <em>home screen</em>
      </>
    ),
    body: () => <HomeScreen />,
  },
  {
    emoji: "✨",
    title: (
      <>
        The more you use it, the <em>better it gets</em>
      </>
    ),
    body: () => (
      <div className="space-y-3">
        <p className="leading-relaxed text-muted">
          Every spin, every nope and every rating teaches Grubly a little more about you. The more you use it, the better it gets at helping you decide, until
          deciding where to eat takes one tap.
        </p>
        <p className="text-sm text-muted">
          You can reopen this guide any time from <b>How to use</b>.
        </p>
      </div>
    ),
  },
];

export function Guide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;
  const slide = SLIDES[i];
  const close = () => {
    onClose();
    setI(0);
  };

  return (
    <Modal
      open={open}
      onClose={close}
      roomy
      title={
        // the step dots share the close button's row instead of adding a row of their own
        <div className="flex h-9 items-center gap-1.5" aria-label={`Step ${i + 1} of ${SLIDES.length}`}>
          {SLIDES.map((_, j) => (
            <button
              key={j}
              aria-label={`Go to step ${j + 1}`}
              onClick={() => setI(j)}
              className={cx("h-1.5 rounded-full transition-all cursor-pointer", j === i ? "w-6 bg-accent" : j < i ? "w-1.5 bg-ink/40" : "w-1.5 bg-line")}
            />
          ))}
        </div>
      }
    >
      <div key={i} className="min-h-[300px] pt-2">
        <div className="mb-4 text-4xl">{slide.emoji}</div>
        <h2 className="mb-5 text-3xl leading-tight">{slide.title}</h2>
        {slide.body()}
      </div>

      <div className="mt-8 flex gap-2">
        {i > 0 ? (
          <Button variant="outline" onClick={() => setI(i - 1)} aria-label="Back">
            <ArrowLeft className="size-4" />
          </Button>
        ) : null}
        <Button className="flex-1" onClick={() => (last ? close() : setI(i + 1))}>
          {last ? (
            <>
              <Check className="size-4" /> Start spinning
            </>
          ) : (
            <>
              Next <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </div>
    </Modal>
  );
}
