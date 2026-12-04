"use client";

import { useSyncExternalStore } from "react";

// "Add to home screen" support, shared by the guide and the install banner.
// Android Chrome and desktop Chrome/Edge fire `beforeinstallprompt` once, early, so it's
// captured here at load (before any component mounts) and replayed via the hook.
// iPhone Safari has no such event: people have to use Share → Add to Home Screen.

export type Platform = "ios" | "android" | "desktop";

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep Chrome's own mini-bar from popping up; we offer it ourselves
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The browser's one-tap install prompt, when it offers one (Android, desktop Chrome/Edge). */
export function useInstallPrompt() {
  const prompt = useSyncExternalStore(
    subscribe,
    () => deferred,
    () => null,
  );
  const install = async () => {
    if (!deferred) return false;
    const e = deferred;
    deferred = null;
    emit();
    await e.prompt();
    return (await e.userChoice).outcome === "accepted";
  };
  return { canPrompt: Boolean(prompt), install };
}

export function detectDevice(): { platform: Platform; installed: boolean; inAppBrowser: boolean } {
  if (typeof window === "undefined") return { platform: "desktop", installed: false, inAppBrowser: false };
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const installed =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  // Browsers built into other apps, where "Add to Home Screen" isn't available.
  const inAppBrowser = /Instagram|FBAN|FBAV|FB_IAB|Snapchat|TikTok|musical_ly|LinkedInApp|Line\/|GSA\/|Twitter/i.test(ua);
  return { platform: ios ? "ios" : android ? "android" : "desktop", installed, inAppBrowser };
}
