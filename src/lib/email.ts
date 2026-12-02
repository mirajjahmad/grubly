import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { Resend } from "resend";
import { randomToken, sha256 } from "./auth";

/** True when emails actually leave the server (Resend configured), not just printed to the console. */
export const emailDelivers = () => Boolean(process.env.RESEND_API_KEY);

// Until a domain is verified in Resend, this test sender can only deliver to your own Resend address.
const FROM = () => process.env.EMAIL_FROM || "Grubly <onboarding@resend.dev>";

let _resend: Resend | null = null;
const resend = () => (_resend ??= new Resend(process.env.RESEND_API_KEY));

// Temporary problems worth retrying; everything else (bad key, bad address, quota) won't fix itself.
const RETRYABLE = new Set(["rate_limit_exceeded", "application_error", "internal_server_error", "concurrent_idempotent_requests"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends one email through Resend. `idempotencyKey` (unique per attempt, e.g. "password-reset/<id>")
 * makes retries safe: Resend won't send the same key twice within 24h.
 * Never throws: email problems are logged so sign-up/sign-in flows are never blocked by them.
 * Without RESEND_API_KEY (local dev) the message is printed to the server console instead.
 */
export async function sendEmail(args: { to: string; subject: string; text: string; html: string; idempotencyKey: string }): Promise<boolean> {
  if (!emailDelivers()) {
    console.log(`
📧 [dev email] to=${args.to}
   ${args.subject}
   ${args.text}
`);
    return false;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const { data, error } = await resend().emails.send(
        { from: FROM(), to: [args.to], subject: args.subject, text: args.text, html: args.html },
        { idempotencyKey: args.idempotencyKey },
      );
      if (!error) {
        console.log(`Email sent: ${args.subject} -> id ${data?.id}`);
        return true;
      }
      const retry = RETRYABLE.has(error.name) || (error.statusCode ?? 0) >= 500;
      console.error(`Resend error (${error.statusCode} ${error.name}): ${error.message}${retry ? " — retrying" : ""}`);
      if (!retry) return false;
    } catch (e) {
      // Network-level failure (the SDK only throws for these).
      console.error("Resend network error — retrying", e);
    }
    await sleep(500 * 2 ** attempt);
  }
  return false;
}

export async function issueEmailToken(userId: string, kind: "verify" | "reset") {
  const token = randomToken(32);
  const hours = kind === "verify" ? 48 : 1;
  const tokenHash = sha256(token);
  await db.insert(schema.emailTokens).values({
    tokenHash,
    userId,
    kind,
    expiresAt: new Date(Date.now() + hours * 3600_000).toISOString(),
  });
  return { token, tokenHash };
}

/** Marks the token used and returns its user id, or null if invalid/expired/used. */
export async function consumeEmailToken(token: string, kind: "verify" | "reset") {
  const rows = await db
    .update(schema.emailTokens)
    .set({ usedAt: new Date().toISOString() })
    .where(
      and(
        eq(schema.emailTokens.tokenHash, sha256(token)),
        eq(schema.emailTokens.kind, kind),
        isNull(schema.emailTokens.usedAt),
        gt(schema.emailTokens.expiresAt, new Date().toISOString()),
      ),
    )
    .returning({ userId: schema.emailTokens.userId });
  return rows[0]?.userId ?? null;
}

const wrap = (body: string) =>
  `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px;color:#141414">
    <div style="font-family:Georgia,serif;font-size:26px;margin-bottom:16px">grubly</div>${body}
    <p style="color:#8a817a;font-size:12px;margin-top:24px">If you didn't ask for this, you can ignore this email.</p></div>`;
const button = (href: string, label: string) =>
  `<p><a href="${href}" style="display:inline-block;background:#c8141f;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:500">${label}</a></p>`;

export async function sendVerifyEmail(origin: string, user: { id: string; email: string; name: string }) {
  const { token, tokenHash } = await issueEmailToken(user.id, "verify");
  const url = `${origin}/verify?token=${token}`;
  return sendEmail({
    to: user.email,
    subject: "Confirm your Grubly email",
    text: `Hi ${user.name}, confirm your email: ${url}`,
    html: wrap(`<p>Hi ${user.name}! Tap below to confirm your email.</p>${button(url, "Confirm email")}`),
    idempotencyKey: `verify-email/${tokenHash.slice(0, 32)}`,
  });
}

export async function sendResetEmail(origin: string, user: { id: string; email: string; name: string }) {
  const { token, tokenHash } = await issueEmailToken(user.id, "reset");
  const url = `${origin}/reset?token=${token}`;
  return sendEmail({
    to: user.email,
    subject: "Reset your Grubly password",
    text: `Reset your password (valid for 1 hour): ${url}`,
    html: wrap(`<p>Someone asked to reset the password for this account. The link works for 1 hour.</p>${button(url, "Choose a new password")}`),
    idempotencyKey: `password-reset/${tokenHash.slice(0, 32)}`,
  });
}

export function originOf(req: Request) {
  return process.env.APP_URL?.replace(/\/$/, "") ?? new URL(req.url).origin;
}
