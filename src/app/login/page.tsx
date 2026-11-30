"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import { Button, Segmented } from "@/components/ui";
import { api } from "@/lib/client";

const FLOATERS = ["🍕", "🍣", "🌮", "🍜", "🍔", "🥗", "🍨", "🥟", "🍛", "🧋", "🥐", "🍩"];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [form, setForm] = useState({ name: "", email: "", password: "", inviteCode: "" });
  const [joining, setJoining] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (mode === "signup") {
        await api("/api/auth/signup", { body: { ...form, inviteCode: joining && form.inviteCode ? form.inviteCode : undefined } });
      } else {
        await api("/api/auth/login", { body: { email: form.email, password: form.password } });
      }
      router.replace("/");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const field = (k: keyof typeof form, label: string, type = "text", extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input
        {...extra}
        type={type}
        value={form[k]}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        className="h-12 w-full rounded-2xl border border-line bg-cream px-4 outline-none transition focus:border-tangerine focus:bg-white"
      />
    </label>
  );

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 -top-32 size-[28rem] rounded-full bg-tangerine/50 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 size-96 rounded-full bg-[#FFC857]/25 blur-3xl" />
        <div className="relative">
          <span className="inline-flex items-center gap-3 text-white">
            <Logo size={44} withText />
          </span>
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
          <Segmented
            value={mode}
            onChange={(m) => {
              setMode(m);
              setErr(null);
            }}
            className="mb-6"
            options={[
              { value: "signup", label: "I'm new here" },
              { value: "login", label: "Sign in" },
            ]}
          />
          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" ? field("name", "What should we call you?", "text", { placeholder: "First name", required: true, autoComplete: "given-name" }) : null}
            {field("email", "Email", "email", { required: true, autoComplete: "email" })}
            {field("password", "Password", "password", { required: true, minLength: mode === "signup" ? 8 : undefined, autoComplete: mode === "signup" ? "new-password" : "current-password" })}
            {mode === "signup" ? (
              <div className="rounded-2xl bg-white p-4 shadow-card">
                <label className="flex items-center gap-3 font-semibold cursor-pointer">
                  <input type="checkbox" checked={joining} onChange={(e) => setJoining(e.target.checked)} className="size-5 accent-tangerine" />
                  Joining someone&apos;s crew? 💞
                </label>
                {joining ? (
                  <div className="mt-3">
                    {field("inviteCode", "Their invite code (find it in Crew)", "text", { placeholder: "e.g. K7PQ2M", className: "uppercase" })}
                  </div>
                ) : (
                  <p className="mt-1 pl-8 text-xs text-muted">You can also invite your partner or friends later.</p>
                )}
              </div>
            ) : null}
            {err ? <p className="rounded-xl bg-rose px-4 py-2.5 text-sm font-medium text-rose-ink">{err}</p> : null}
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              {mode === "signup" ? "Let's get started" : "Sign in"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
