"use client";

import { Bell, BellOff, Share } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useApp } from "./AppProvider";
import { Button } from "./ui";

type State = "unsupported" | "needs-install" | "denied" | "off" | "on" | "loading";

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export async function registerSW() {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

export function useNotifications() {
  const { me, toast } = useApp();
  const [state, setState] = useState<State>("loading");

  const check = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      // iOS Safari only exposes push once the app is on the home screen.
      return setState(isIOS() && !isStandalone() ? "needs-install" : "unsupported");
    }
    if (Notification.permission === "denied") return setState("denied");
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    setState(sub ? "on" : "off");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser APIs on mount
    check();
  }, [check]);

  const enable = async () => {
    if (!me.pushKey) return toast("Notifications aren't set up on the server yet");
    setState("loading");
    try {
      const reg = await registerSW();
      if (!reg) throw new Error("Service worker unavailable");
      await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(me.pushKey) });
      await api("/api/push/subscribe", { body: { ...sub.toJSON(), test: true } });
      setState("on");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't turn on notifications");
      check();
    }
  };

  const disable = async () => {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await api("/api/push/subscribe", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {});
      await sub.unsubscribe();
    }
    setState("off");
  };

  return { state, enable, disable, configured: me.features.push };
}

/** Settings block for the Crew tab. */
export function NotificationSettings() {
  const { state, enable, disable, configured } = useNotifications();
  if (!configured)
    return (
      <p className="text-xs text-muted">
        Set <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code> on the server to enable notifications.
      </p>
    );
  return (
    <div className="rounded-2xl bg-cream p-3 text-sm">
      {state === "on" ? (
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-semibold">
            <Bell className="size-4 text-mint-ink" /> On for this device
          </span>
          <Button size="sm" variant="ghost" onClick={disable}>
            <BellOff className="size-4" /> Turn off
          </Button>
        </div>
      ) : state === "needs-install" ? (
        <p className="flex items-start gap-2">
          <Share className="mt-0.5 size-4 shrink-0 text-tangerine" />
          On iPhone, first tap Share → <b>Add to Home Screen</b>, open Grubly from there, then turn notifications on.
        </p>
      ) : state === "denied" ? (
        <p>Notifications are blocked for this site. Re-enable them in your browser or phone settings.</p>
      ) : state === "unsupported" ? (
        <p>This browser doesn&apos;t support notifications.</p>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted">Get a nudge to rate meals, and when your crew starts a group spin.</span>
          <Button size="sm" className="shrink-0" onClick={enable} loading={state === "loading"}>
            <Bell className="size-4" /> Turn on
          </Button>
        </div>
      )}
    </div>
  );
}
