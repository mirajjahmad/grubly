import "server-only";
import bcrypt from "bcryptjs";
import { randomBytes, randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import type { MfaMethod } from "@/db/schema";
import { HttpError, sha256, type User } from "./auth";
import { emailDelivers, sendEmail } from "./email";
import { checkTotp } from "./totp";

type Purpose = "login" | "setup" | "confirm";
type Channel = "sms" | "email";

const CODE_MINUTES = 10;
const MAX_GUESSES = 5;
const dev = process.env.NODE_ENV !== "production";

// ---------------------------------------------------------------- what's available

const twilio = () => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const service = process.env.TWILIO_VERIFY_SERVICE_SID;
  return sid && token && service ? { sid, token, service } : null;
};
/** Text codes need Twilio in production; locally they're printed to the server console. */
export const smsAvailable = () => Boolean(twilio()) || dev;
/** Email codes need Resend in production; locally they're printed to the server console. */
export const emailAvailable = () => Boolean(process.env.RESEND_API_KEY) || dev;

export const mfaOn = (u: User) => Boolean(u.mfaMethod && u.mfaEnabledAt);

// ---------------------------------------------------------------- formatting

/** Accepts "+15551234567", "(555) 123-4567", "555-123-4567" (US default). Returns E.164 or null. */
export function normalizePhone(raw: string): string | null {
  const t = raw.trim();
  const digits = t.replace(/\D/g, "");
  if (t.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

export function maskPhone(p: string) {
  return `•••• ${p.slice(-4)}`;
}
export function maskEmail(e: string) {
  const [name, domain] = e.split("@");
  return `${name.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(6, name.length - 1)))}@${domain}`;
}

/** Where the current method sends codes, masked for display. */
export function mfaHint(u: User): string | null {
  if (u.mfaMethod === "sms" && u.phone) return maskPhone(u.phone);
  if (u.mfaMethod === "email") return maskEmail(u.email);
  if (u.mfaMethod === "totp") return "your authenticator app";
  return null;
}

// ---------------------------------------------------------------- Twilio Verify

async function twilioPost(path: string, body: Record<string, string>) {
  const t = twilio()!;
  const res = await fetch(`https://verify.twilio.com/v2/Services/${t.service}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${t.sid}:${t.token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
  });
  const json = (await res.json().catch(() => ({}))) as { status?: string; message?: string };
  if (!res.ok) {
    console.error("Twilio error", res.status, json.message);
    throw new HttpError(502, res.status === 400 ? "That phone number can't receive texts." : "Couldn't send a text right now. Try again in a minute.");
  }
  return json;
}

// ---------------------------------------------------------------- one-time codes

/** Send a fresh code by text or email. Earlier unused codes for the same purpose stop working. */
export async function sendCode(userId: string, purpose: Purpose, channel: Channel, target: string) {
  if (channel === "sms" && !smsAvailable()) throw new HttpError(400, "Text messages aren't set up on this server");
  if (channel === "email" && !emailAvailable()) throw new HttpError(400, "Email isn't set up on this server");

  await db
    .update(schema.otpCodes)
    .set({ consumedAt: new Date().toISOString() })
    .where(and(eq(schema.otpCodes.userId, userId), eq(schema.otpCodes.purpose, purpose), isNull(schema.otpCodes.consumedAt)));

  const expiresAt = new Date(Date.now() + CODE_MINUTES * 60_000).toISOString();
  const base = { id: crypto.randomUUID(), userId, purpose, channel, target, expiresAt };

  if (channel === "sms" && twilio()) {
    // Twilio generates and checks the code; we only track attempts and expiry.
    await twilioPost("Verifications", { To: target, Channel: "sms" });
    await db.insert(schema.otpCodes).values({ ...base, codeHash: "twilio-verify" });
    return;
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(schema.otpCodes).values({ ...base, codeHash: sha256(`${userId}:${code}`) });
  if (channel === "email") {
    const sent = await sendEmail({
      to: target,
      subject: `${code} is your Grubly code`,
      text: `Your Grubly code is ${code}. It expires in ${CODE_MINUTES} minutes. If you didn't try to sign in, change your password.`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;color:#141414">
        <div style="font-family:Georgia,serif;font-size:26px;margin-bottom:16px">grubly</div>
        <p>Your code is</p><p style="font-size:34px;font-weight:800;letter-spacing:6px;margin:8px 0">${code}</p>
        <p style="color:#8a817a;font-size:13px">It expires in ${CODE_MINUTES} minutes. If you didn't try to sign in, change your password.</p></div>`,
      idempotencyKey: `otp/${base.id}`,
    });
    if (!sent && emailDelivers()) throw new HttpError(502, "Couldn't send the email right now. Try again in a minute.");
  } else {
    console.log(`\n📱 [dev sms] to=${target}: Your Grubly code is ${code}\n`);
  }
}

/** Check a code for this user + purpose. Each code works once and allows 5 guesses. */
export async function checkCode(userId: string, purpose: Purpose, code: string): Promise<{ ok: boolean; target?: string }> {
  const row = await db.query.otpCodes.findFirst({
    where: and(
      eq(schema.otpCodes.userId, userId),
      eq(schema.otpCodes.purpose, purpose),
      isNull(schema.otpCodes.consumedAt),
      gt(schema.otpCodes.expiresAt, new Date().toISOString()),
    ),
    orderBy: desc(schema.otpCodes.expiresAt),
  });
  if (!row) throw new HttpError(400, "That code expired. Send a new one.");
  if (row.attempts >= MAX_GUESSES) throw new HttpError(429, "Too many wrong codes. Send a new one.");
  await db.update(schema.otpCodes).set({ attempts: row.attempts + 1 }).where(eq(schema.otpCodes.id, row.id));

  let ok: boolean;
  if (row.codeHash === "twilio-verify") {
    const r = await twilioPost("VerificationCheck", { To: row.target, Code: code });
    ok = r.status === "approved";
  } else {
    ok = row.codeHash === sha256(`${userId}:${code}`);
  }
  if (ok) await db.update(schema.otpCodes).set({ consumedAt: new Date().toISOString() }).where(eq(schema.otpCodes.id, row.id));
  return { ok, target: row.target };
}

// ---------------------------------------------------------------- second factor for an enabled account

/** For text/email methods, send the user a code (no-op for authenticator apps). */
export async function sendSecondFactor(user: User, purpose: "login" | "confirm") {
  if (user.mfaMethod === "sms" && user.phone) await sendCode(user.id, purpose, "sms", user.phone);
  else if (user.mfaMethod === "email") await sendCode(user.id, purpose, "email", user.email);
}

/**
 * Verify a second-factor code for an account with 2FA on. Accepts a 6-digit code from the
 * account's method, or a one-time recovery code (which is then used up).
 */
export async function verifySecondFactor(user: User, rawCode: string, purpose: "login" | "confirm"): Promise<boolean> {
  const clean = rawCode.replace(/[\s-]/g, "").toLowerCase();
  if (!/^\d{6}$/.test(clean)) {
    const hashes = user.recoveryCodes ?? [];
    for (let i = 0; i < hashes.length; i++) {
      if (await bcrypt.compare(clean, hashes[i])) {
        await db.update(schema.users).set({ recoveryCodes: hashes.filter((_, j) => j !== i) }).where(eq(schema.users.id, user.id));
        return true;
      }
    }
    return false;
  }
  if (user.mfaMethod === "totp") return Boolean(user.totpSecret && (await checkTotp(user.totpSecret, clean)));
  return (await checkCode(user.id, purpose, clean)).ok;
}

/** Ten fresh recovery codes: returned once in plain text, stored as bcrypt hashes. */
export async function newRecoveryCodes() {
  const codes = Array.from({ length: 10 }, () => {
    const r = randomBytes(5).toString("hex");
    return `${r.slice(0, 5)}-${r.slice(5)}`;
  });
  const hashes = await Promise.all(codes.map((c) => bcrypt.hash(c.replace("-", ""), 10)));
  return { codes, hashes };
}

export type { MfaMethod };
