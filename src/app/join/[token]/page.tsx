"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { CenterCard } from "@/components/CenterCard";
import { Button } from "@/components/ui";
import { api, ApiError } from "@/lib/client";

interface Preview {
  valid: boolean;
  reason?: string;
  kind?: "friend" | "crew";
  inviterName?: string;
  crew?: { name: string; emoji: string } | null;
}

export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<Preview>(`/api/invites/${token}`).then(setPreview).catch(() => setPreview({ valid: false, reason: "This invite link isn't valid." }));
    api("/api/me").then(() => setSignedIn(true)).catch((e) => setSignedIn(!(e instanceof ApiError && e.status === 401)));
  }, [token]);

  const accept = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/invites/${token}/accept`, { method: "POST" });
      router.replace("/people");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't accept the invite");
      setBusy(false);
    }
  };

  if (!preview || signedIn === null) return <CenterCard><div className="animate-wiggle text-5xl">💌</div></CenterCard>;
  if (!preview.valid)
    return (
      <CenterCard>
        <div className="mb-3 text-5xl">🫥</div>
        <h1 className="text-2xl font-extrabold">Invite unavailable</h1>
        <p className="mt-2 text-sm text-muted">{preview.reason}</p>
        <Link href="/" className="mt-5 inline-block font-semibold text-tangerine">Go to Grubly</Link>
      </CenterCard>
    );

  const next = `/join/${token}`;
  return (
    <CenterCard>
      <div className="mb-3 text-5xl">{preview.kind === "crew" ? preview.crew?.emoji : "🤝"}</div>
      <h1 className="text-2xl font-extrabold">
        {preview.kind === "crew" ? (
          <>
            {preview.inviterName} invited you to <span className="text-tangerine">{preview.crew?.name}</span>
          </>
        ) : (
          <>{preview.inviterName} wants to be food friends</>
        )}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {preview.kind === "crew"
          ? "Join the crew to spin for places together and vote from your own phone."
          : "You'll be able to add each other to crews and spin together."}
      </p>
      {err ? <p className="mt-4 rounded-xl bg-rose px-4 py-2.5 text-sm font-medium text-rose-ink">{err}</p> : null}
      {signedIn ? (
        <Button size="lg" className="mt-6 w-full" onClick={accept} loading={busy}>
          {preview.kind === "crew" ? "Join crew" : "Accept"}
        </Button>
      ) : (
        <div className="mt-6 space-y-2">
          <Button size="lg" className="w-full" onClick={() => router.push(`/login?next=${encodeURIComponent(next)}`)}>
            Create an account to join
          </Button>
          <button onClick={() => router.push(`/login?next=${encodeURIComponent(next)}`)} className="text-sm font-semibold text-muted hover:text-ink cursor-pointer">
            I already have an account
          </button>
        </div>
      )}
    </CenterCard>
  );
}
