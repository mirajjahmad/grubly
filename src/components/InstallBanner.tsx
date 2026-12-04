"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, MoreVertical, PlusSquare, Share, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { detectDevice, useInstallPrompt } from "@/lib/install";
import { Logo } from "./Logo";
import { Button } from "./ui";

// A small "Add Grubly to your home screen" card. Safari can't be made to open its own
// Add to Home Screen sheet, so on iPhone this points people at Share; browsers that offer
// a real install prompt (Android Chrome, desktop Chrome/Edge) get a one-tap Install button.
//
// Polite by design: never on the first visit (the guide covers it then), never once
// installed, and a dismissal keeps it away for a few weeks.

const VISITS = "grubly:visits";
const COUNTED = "grubly:visit-counted";
const SNOOZE = "grubly:install-snoozed-until";
const SNOOZE_DAYS = 21;

function countVisit(): number {
  try {
    let n = Number(localStorage.getItem(VISITS) ?? 0);
    if (!sessionStorage.getItem(COUNTED)) {
      n += 1;
      localStorage.setItem(VISITS, String(n));
      sessionStorage.setItem(COUNTED, "1");
    }
    return n;
  } catch {
    return 0;
  }
}

function snoozed() {
  try {
    return Date.now() < Number(localStorage.getItem(SNOOZE) ?? 0);
  } catch {
    return false;
  }
}

export function InstallBanner({ hidden }: { hidden?: boolean }) {
  const [device] = useState(detectDevice);
  const { canPrompt, install } = useInstallPrompt();
  const [eligible, setEligible] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const visits = countVisit();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads localStorage once on mount
    setEligible(visits >= 2 && !snoozed());
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(SNOOZE, String(Date.now() + SNOOZE_DAYS * 86_400_000));
    } catch {}
    setClosed(true);
  };

  const { platform, installed, inAppBrowser } = device;
  // On desktop, only offer it when the browser can install in one click.
  const supported = platform === "ios" || platform === "android" || canPrompt;
  const show = eligible && !closed && !hidden && !installed && supported;

  let body: ReactNode;
  if (inAppBrowser) {
    body = (
      <>
        Open <b>eatgrubly.com</b> in {platform === "ios" ? "Safari" : "Chrome"} to add Grubly to your home screen. Look for <b>Open in browser</b> in this app&apos;s
        menu.
      </>
    );
  } else if (canPrompt) {
    body = <>One tap to open, full-screen, with reminders to rate your meals.</>;
  } else if (platform === "ios") {
    body = (
      <>
        Tap <Share className="inline size-4 -translate-y-0.5 text-accent" aria-label="Share" /> <b>Share</b> in Safari&apos;s toolbar (on newer iPhones it&apos;s under{" "}
        <b>···</b>), then <b>Add to Home Screen</b> <PlusSquare className="inline size-4 -translate-y-0.5" />.
      </>
    );
  } else {
    body = (
      <>
        Tap the browser menu <MoreVertical className="inline size-4 -translate-y-0.5" />, then <b>Add to Home screen</b> or <b>Install app</b>.
      </>
    );
  }

  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          role="dialog"
          aria-label="Add Grubly to your home screen"
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ type: "spring", bounce: 0.2, duration: 0.45 }}
          className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+80px)] z-30 mx-auto max-w-md rounded-3xl border border-line bg-white p-4 shadow-pop lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[380px]"
        >
          <div className="flex gap-3">
            <Logo size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold">Add Grubly to your home screen</div>
                <button onClick={dismiss} aria-label="Not now" className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-cream cursor-pointer">
                  <X className="size-4" />
                </button>
              </div>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">{body}</p>
              {canPrompt && !inAppBrowser ? (
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    onClick={async () => {
                      if (await install()) setClosed(true);
                    }}
                  >
                    <Download className="size-4" /> Install
                  </Button>
                  <Button size="sm" variant="ghost" onClick={dismiss}>
                    Not now
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
