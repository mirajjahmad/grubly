"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "@/components/Logo";
import { Button, cx, Segmented } from "@/components/ui";
import { api } from "@/lib/client";

const FLOATERS = ["🍕", "🍣", "🌮", "🍜", "🍔", "🥗", "🍨", "🥟", "🍛", "🧋", "🥐", "🍩"];
const input = "h-12 w-full rounded-2xl border border-line bg-cream px-4 outline-none transition focus:border-tangerine focus:bg-white";

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

/** Only allow redirects back into this app. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const invited = next.startsWith("/join/");
  const [step, setStep] = useState<"form" | "mfa" | "forgot" | "forgot-sent">("form");
  const [mode, setMode] = useState<"signup" | "login">(invited ? "signup" : "login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [mfa, setMfa] = useState<{ method: "totp" | "sms" | "email"; hint: string } | null>(null);
  const [resent, setResent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    go(async () => {
      if (mode === "signup") {
        await api("/api/auth/signup", { body: form });
        router.replace(next === "/" ? "/onboarding" : next);
        return;
      }
      const r = await api<{ ok?: boolean; mfa?: boolean; method?: "totp" | "sms" | "email"; hint?: string }>("/api/auth/login", {
        body: { email: form.email, password: form.password },
      });
      if (r.mfa) {
        setMfa({ method: r.method ?? "totp", hint: r.hint ?? "" });
        setStep("mfa");
        return;
      }
      router.replace(next);
    });
  };

  const submitMfa = (e: React.FormEvent) => {
    e.preventDefault();
    go(async () => {
      try {
        await api("/api/auth/mfa", { body: { code } });
        router.replace(next);
      } catch (e) {
        if (e instanceof Error && /timed out/i.test(e.message)) {
          setStep("form");
          setCode("");
        }
        throw e;
      }
    });
  };

  const submitForgot = (e: React.FormEvent) => {
    e.preventDefault();
    go(async () => {
      await api("/api/auth/forgot", { body: { email: form.email } });
      setStep("forgot-sent");
    });
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 -top-32 size-[28rem] rounded-full bg-tangerine/50 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 size-96 rounded-full bg-[#FFC857]/25 blur-3xl" />
        <div className="relative">
          <Logo size={44} withText />
        </div>
        <div className="relative">
          <h1 className="text-6xl font-extrabold leading-[1.02]">
            Stop deciding.
            <br />
            <span className="text-tangerine">Start eating.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-white/70">
            Grubly learns what you like, when you like it, and spins up 1–3 places worth going to. No more endless scrolling.
          </p>
        </div>
        <div className="relative grid grid-cols-6 gap-4 text-4xl">
          {FLOATERS.map((f, i) => (
            <motion.span key={i} animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 2.5 + (i % 4) * 0.4, delay: i * 0.15 }}>
              {f}
            </motion.span>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo size={44} withText />
            <h1 className="mt-6 text-4xl font-extrabold leading-tight">
              Stop deciding. <span className="text-tangerine">Start eating.</span>
            </h1>
          </div>

          {invited && step === "form" ? (
            <p className="mb-4 rounded-2xl bg-lilac px-4 py-3 text-sm font-semibold text-lilac-ink">
              💌 You&apos;ve been invited! {mode === "signup" ? "Create an account" : "Sign in"} to accept.
            </p>
          ) : null}

          {step === "form" ? (
            <>
              <Segmented
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setErr(null);
                }}
                className="mb-6"
                options={[
                  { value: "login", label: "Sign in" },
                  { value: "signup", label: "Create account" },
                ]}
              />
              <form onSubmit={submit} className="space-y-4">
                {mode === "signup" ? (
                  <Field label="What should we call you?">
                    <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="First name" required autoComplete="given-name" />
                  </Field>
                ) : null}
                <Field label="Email">
                  <input className={input} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="email" />
                </Field>
                <Field
                  label="Password"
                  action={
                    mode === "login" ? (
                      <button type="button" onClick={() => { setStep("forgot"); setErr(null); }} className="text-xs font-semibold text-tangerine hover:underline cursor-pointer">
                        Forgot password?
                      </button>
                    ) : (
                      <span className="text-xs text-muted">10+ characters</span>
                    )
                  }
                >
                  <input
                    className={input}
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                    minLength={mode === "signup" ? 10 : undefined}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  />
                </Field>
                {err ? <Err>{err}</Err> : null}
                <Button type="submit" size="lg" className="w-full" loading={busy}>
                  {mode === "signup" ? "Create account" : "Sign in"}
                </Button>
              </form>
            </>
          ) : step === "mfa" ? (
            <form onSubmit={submitMfa} className="space-y-4">
              <div className="mb-2 flex items-center gap-3">
                <span className="grid size-12 place-items-center rounded-2xl bg-mint">
                  <ShieldCheck className="size-6 text-mint-ink" />
                </span>
                <div>
                  <h2 className="text-2xl font-extrabold">Two-factor check</h2>
                  <p className="text-sm text-muted">
                    {useRecovery
                      ? "Enter one of your recovery codes."
                      : mfa?.method === "sms"
                        ? `We texted a 6-digit code to ${mfa.hint}.`
                        : mfa?.method === "email"
                          ? `We emailed a 6-digit code to ${mfa.hint}.`
                          : "Enter the 6-digit code from your authenticator app."}
                  </p>
                </div>
              </div>
              <input
                autoFocus
                className={cx(input, "text-center font-mono text-2xl", !useRecovery && "tracking-[0.4em]")}
                value={code}
                onChange={(e) => setCode(useRecovery ? e.target.value.slice(0, 20) : e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode={useRecovery ? "text" : "numeric"}
                autoComplete="one-time-code"
                placeholder={useRecovery ? "xxxxx-xxxxx" : "123456"}
              />
              {err ? <Err>{err}</Err> : null}
              <Button type="submit" size="lg" className="w-full" loading={busy} disabled={useRecovery ? code.length < 8 : code.length !== 6}>
                Verify
              </Button>
              {mfa && mfa.method !== "totp" && !useRecovery ? (
                <p className="text-center text-sm text-muted">
                  Didn&apos;t get it?{" "}
                  <button
                    type="button"
                    disabled={resent}
                    onClick={() =>
                      go(async () => {
                        await api("/api/auth/mfa/resend", { method: "POST" });
                        setResent(true);
                        setTimeout(() => setResent(false), 30000);
                      })
                    }
                    className="font-semibold text-tangerine hover:underline disabled:text-muted disabled:no-underline cursor-pointer"
                  >
                    {resent ? "Sent! Wait a moment" : "Send a new code"}
                  </button>
                </p>
              ) : null}
              <div className="flex justify-between text-sm">
                <button type="button" onClick={() => { setStep("form"); setCode(""); setErr(null); }} className="flex items-center gap-1 font-semibold text-muted hover:text-ink cursor-pointer">
                  <ArrowLeft className="size-4" /> Back
                </button>
                <button type="button" onClick={() => { setUseRecovery((u) => !u); setCode(""); setErr(null); }} className="font-semibold text-tangerine hover:underline cursor-pointer">
                  {useRecovery ? "Use my normal code" : "Can't get a code? Use a recovery code"}
                </button>
              </div>
            </form>
          ) : step === "forgot" ? (
            <form onSubmit={submitForgot} className="space-y-4">
              <h2 className="text-2xl font-extrabold">Reset your password</h2>
              <p className="text-sm text-muted">We&apos;ll email you a link to choose a new one.</p>
              <Field label="Email">
                <input autoFocus className={input} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="email" />
              </Field>
              {err ? <Err>{err}</Err> : null}
              <Button type="submit" size="lg" className="w-full" loading={busy}>
                Send reset link
              </Button>
              <button type="button" onClick={() => setStep("form")} className="flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink cursor-pointer">
                <ArrowLeft className="size-4" /> Back to sign in
              </button>
            </form>
          ) : (
            <div className="space-y-4 text-center">
              <div className="text-5xl">📬</div>
              <h2 className="text-2xl font-extrabold">Check your email</h2>
              <p className="text-sm text-muted">If there&apos;s an account for {form.email}, a reset link is on its way. It works for 1 hour.</p>
              <Button variant="outline" onClick={() => setStep("form")}>
                Back to sign in
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, action, children }: { label: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-sm font-semibold">
        {label}
        {action}
      </span>
      {children}
    </label>
  );
}

function Err({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-rose px-4 py-2.5 text-sm font-medium text-rose-ink">{children}</p>;
}
