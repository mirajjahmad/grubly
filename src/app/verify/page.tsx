"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CenterCard } from "@/components/CenterCard";
import { api } from "@/lib/client";

export default function VerifyPage() {
  return (
    <Suspense>
      <Verify />
    </Suspense>
  );
}

function Verify() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"working" | "ok" | "bad">("working");
  useEffect(() => {
    api("/api/auth/verify", { body: { token } })
      .then(() => setState("ok"))
      .catch(() => setState("bad"));
  }, [token]);
  return (
    <CenterCard>
      <div className="mb-3 text-5xl">{state === "ok" ? "✅" : state === "bad" ? "🫥" : "📬"}</div>
      <h1 className="text-2xl font-extrabold">{state === "ok" ? "Email confirmed" : state === "bad" ? "Link expired" : "Confirming…"}</h1>
      {state === "bad" ? <p className="mt-2 text-sm text-muted">That link has expired or was already used. You can send a new one from your account page.</p> : null}
      {state !== "working" ? (
        <Link href="/" className="mt-5 inline-block font-semibold text-tangerine">
          Go to Grubly
        </Link>
      ) : null}
    </CenterCard>
  );
}
