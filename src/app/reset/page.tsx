"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CenterCard } from "@/components/CenterCard";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";

export default function ResetPage() {
  return (
    <Suspense>
      <Reset />
    </Suspense>
  );
}

function Reset() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setErr("Those passwords don't match");
    setBusy(true);
    setErr(null);
    try {
      await api("/api/auth/reset", { body: { token, password } });
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't reset");
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <CenterCard>
        <div className="mb-3 text-5xl">🔐</div>
        <h1 className="text-2xl font-extrabold">Password updated</h1>
        <p className="mt-2 text-sm text-muted">You were signed out everywhere. Sign in with your new password.</p>
        <Link href="/login" className="mt-5 inline-block font-semibold text-tangerine">Sign in</Link>
      </CenterCard>
    );

  const input = "h-12 w-full rounded-2xl border border-line bg-cream px-4 outline-none focus:border-tangerine";
  return (
    <CenterCard>
      <h1 className="mb-1 text-2xl font-extrabold">Choose a new password</h1>
      <p className="mb-5 text-sm text-muted">At least 10 characters.</p>
      <form onSubmit={submit} className="space-y-3 text-left">
        <input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password" autoComplete="new-password" className={input} />
        <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Type it again" autoComplete="new-password" className={input} />
        {err ? <p className="rounded-xl bg-rose px-4 py-2.5 text-sm font-medium text-rose-ink">{err}</p> : null}
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={password.length < 10 || !token}>
          Save new password
        </Button>
      </form>
    </CenterCard>
  );
}
