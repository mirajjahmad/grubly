"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/client";
import type { Crew, Dials, Friend, Mood, Profile } from "@/lib/types";

export interface Me {
  user: { id: string; name: string; email: string; emailVerified: boolean; twoFactor: { method: "totp" | "sms" | "email"; hint: string } | null; recoveryCodesLeft: number | null; tutorialSeen: boolean };
  settings: { address: string | null; lat: number | null; lng: number | null; dials: Dials };
  profiles: Profile[]; // you, your guests, friends and crewmates
  crews: Crew[];
  friends: Friend[];
  moods: Mood[];
  myProfileId: string;
  features: { places: boolean; claude: boolean; push: boolean; sms: boolean; email: boolean; emailDelivers: boolean };
  pushKey: string | null;
}

interface Ctx {
  me: Me;
  refresh: () => Promise<void>;
  toast: (m: string) => void;
  /** Open the "how Grubly works" guide. */
  showGuide: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

export function useMe(opts: { requireOnboarded?: boolean } = {}) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const load = useCallback(async () => {
    try {
      const data = await api<Me>("/api/me");
      setMe(data);
      return data;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return null;
    }
  }, [router]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the await
    load().then((data) => {
      if (!data || !opts.requireOnboarded) return;
      const mine = data.profiles.find((p) => p.id === data.myProfileId);
      if (mine && !mine.onboarded) router.replace(`/onboarding?profile=${mine.id}`);
    });
  }, [load, opts.requireOnboarded, router]);
  return { me, refresh: load };
}

export function AppProvider({ me, refresh, toast, showGuide, children }: Ctx & { children: ReactNode }) {
  return <AppCtx.Provider value={{ me, refresh, toast, showGuide }}>{children}</AppCtx.Provider>;
}
