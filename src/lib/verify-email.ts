"use client";

import { api } from "./client";

/** Sends (or re-sends) the verification email and returns a message saying what really happened. */
export async function resendVerification(): Promise<string> {
  try {
    const r = await api<{ delivered?: boolean }>("/api/auth/resend-verify", { method: "POST" });
    return r.delivered ? "Sent! Check your inbox (and spam) 📬" : "Email isn't set up on this server yet, so the link was printed in the server terminal.";
  } catch (e) {
    return e instanceof Error ? e.message : "Couldn't send it";
  }
}
