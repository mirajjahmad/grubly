"use client";

import { CalendarHeart, CircleHelp, CircleUser, Dices, Heart, LogOut, MailWarning, SlidersHorizontal, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AppProvider, useMe } from "@/components/AppProvider";
import { Logo } from "@/components/Logo";
import { GroupBanner } from "@/components/GroupBanner";
import { Guide } from "@/components/Guide";
import { InstallBanner } from "@/components/InstallBanner";
import { registerSW } from "@/components/Notifications";
import { cx, Toast } from "@/components/ui";
import { api } from "@/lib/client";
import { resendVerification } from "@/lib/verify-email";

const NAV = [
  { href: "/", label: "Spin", icon: Dices },
  { href: "/tuner", label: "Tuner", icon: SlidersHorizontal },
  { href: "/calendar", label: "Calendar", icon: CalendarHeart },
  { href: "/taste", label: "Taste", icon: Heart },
  { href: "/people", label: "People", icon: Users },
  { href: "/account", label: "You", icon: CircleUser },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { me, refresh } = useMe({ requireOnboarded: true });
  const pathname = usePathname();
  const router = useRouter();
  const [toastMsg, setToast] = useState<string | null>(null);
  const [hideVerify, setHideVerify] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const showGuide = useCallback(() => setGuideOpen(true), []);
  // First visit after sign-up (or the first since the guide shipped): show it once, and remember that.
  const onboarded = Boolean(me?.profiles.find((p) => p.id === me.myProfileId)?.onboarded);
  const needsGuide = Boolean(me && onboarded && !me.user.tutorialSeen);
  useEffect(() => {
    if (!needsGuide) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time open driven by server state
    setGuideOpen(true);
    api("/api/account/tutorial", { method: "POST" })
      .then(() => refresh())
      .catch(() => {});
  }, [needsGuide, refresh]);
  const clearToast = useCallback(() => setToast(null), []);
  const doRefresh = useCallback(async () => {
    await refresh();
  }, [refresh]);
  useEffect(() => {
    // Keep the service worker installed so pushes can be shown.
    registerSW()?.catch(() => {});
  }, []);

  if (!me) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-wiggle text-5xl">🎰</div>
          <div className="animate-pulse-soft font-display font-bold text-muted">Warming up the wheel…</div>
        </div>
      </div>
    );
  }

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  };

  return (
    <AppProvider me={me} refresh={doRefresh} toast={setToast} showGuide={showGuide}>
      <div className="flex min-h-dvh">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh w-[92px] shrink-0 flex-col items-center gap-2 py-6 lg:flex">
          <Link href="/" className="mb-6">
            <Logo size={48} />
          </Link>
          <nav className="flex flex-1 flex-col items-center gap-2">
            {NAV.map((n) => {
              const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cx(
                    "group flex w-[72px] flex-col items-center gap-1 rounded-2xl py-3 text-[11px] font-semibold transition",
                    active ? "bg-ink text-white shadow-card" : "text-muted hover:bg-white hover:text-ink",
                  )}
                >
                  <n.icon className="size-5" strokeWidth={2.2} />
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <button onClick={showGuide} className="flex w-[72px] flex-col items-center gap-1 rounded-2xl py-3 text-[11px] font-semibold text-muted hover:bg-white hover:text-ink cursor-pointer">
            <CircleHelp className="size-5" />
            How to use
          </button>
          <button onClick={logout} className="flex w-[72px] flex-col items-center gap-1 rounded-2xl py-3 text-[11px] font-semibold text-muted hover:bg-white hover:text-ink cursor-pointer">
            <LogOut className="size-5" />
            Log out
          </button>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-28 pt-4 sm:px-6 lg:py-6 lg:pl-2 lg:pr-8">
          <GroupBanner />
          {!me.user.emailVerified && !hideVerify ? (
            <div className="mx-auto mb-4 flex max-w-[1400px] items-center justify-between gap-3 rounded-2xl bg-sky px-4 py-3 text-sm text-sky-ink">
              <span className="flex items-center gap-2">
                <MailWarning className="size-4 shrink-0" /> Please confirm your email address. It&apos;s how you reset a forgotten password (separate from two-factor).
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <button
                  className="font-semibold hover:underline cursor-pointer"
                  onClick={async () => {
                    setToast(await resendVerification());
                  }}
                >
                  Resend
                </button>
                <button onClick={() => setHideVerify(true)} aria-label="Dismiss" className="cursor-pointer">
                  <X className="size-4" />
                </button>
              </span>
            </div>
          ) : null}
          {children}
        </main>

        {/* Mobile tab bar */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/90 backdrop-blur-lg lg:hidden">
          <div className="mx-auto flex max-w-md justify-around px-2 pt-2 pb-2">
            {NAV.map((n) => {
              const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} className={cx("flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold", active ? "text-accent" : "text-muted")}>
                  <n.icon className="size-[22px]" strokeWidth={active ? 2.5 : 2} />
                  {n.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
      <Guide open={guideOpen} onClose={() => setGuideOpen(false)} />
      <InstallBanner hidden={guideOpen || needsGuide} />
      <Toast message={toastMsg} onDone={clearToast} />
    </AppProvider>
  );
}
