import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { and, eq, gte, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { jwtVerify, SignJWT } from "jose";
import { db, schema } from "@/db";

const SESSION = "grubly_session";
const MFA = "grubly_mfa"; // short-lived: password ok, waiting for the 2FA code
const SESSION_DAYS = 30;

function rawSecret() {
  const s = process.env.AUTH_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
    return "grubly-dev-secret-change-me";
  }
  return s;
}
const jwtKey = () => new TextEncoder().encode(rawSecret());
const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

// ---------------------------------------------------------------- errors & wrapper

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

/**
 * Wraps a route handler body, turning HttpErrors into JSON responses.
 * Every API route is per-user, so it's always rendered at request time (never prerendered at
 * build), and Next.js's own control-flow errors are passed through untouched.
 */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  await connection();
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof HttpError) return Response.json({ error: e.message, code: e.code }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Something went wrong" }, { status: 500 });
  }
}

// ---------------------------------------------------------------- sessions

export async function createSession(userId: string, sessionVersion: number) {
  const token = await new SignJWT({ sv: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(jwtKey());
  const jar = await cookies();
  jar.set(SESSION, token, cookieOpts(SESSION_DAYS * 86400));
  jar.delete(MFA);
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION);
  jar.delete(MFA);
}

/** The signed-in user, or null. A session dies when the user's sessionVersion is bumped. */
export async function getUser() {
  const token = (await cookies()).get(SESSION)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, jwtKey());
    if (!payload.sub) return null;
    const user = await db.query.users.findFirst({ where: eq(schema.users.id, payload.sub) });
    if (!user || user.sessionVersion !== payload.sv) return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireUser() {
  const user = await getUser();
  if (!user) throw new HttpError(401, "Not signed in");
  return user;
}
export type User = NonNullable<Awaited<ReturnType<typeof getUser>>>;

// ---------------------------------------------------------------- 2FA pending step

export async function startMfa(userId: string) {
  const token = await new SignJWT({ mfa: true }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setExpirationTime("10m").sign(jwtKey());
  (await cookies()).set(MFA, token, cookieOpts(600));
}

export async function pendingMfaUserId(): Promise<string | null> {
  const token = (await cookies()).get(MFA)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, jwtKey());
    return payload.mfa === true && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- rate limiting

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** Throws 429 if `key` has had `max` attempts in the last `windowMin` minutes; otherwise records one. */
export async function rateLimit(key: string, max: number, windowMin: number) {
  const since = new Date(Date.now() - windowMin * 60_000).toISOString();
  const recent = await db
    .select({ id: schema.authAttempts.id })
    .from(schema.authAttempts)
    .where(and(eq(schema.authAttempts.key, key), gte(schema.authAttempts.at, since)));
  if (recent.length >= max) throw new HttpError(429, `Too many attempts. Try again in ${windowMin} minutes.`);
  await db.insert(schema.authAttempts).values({ id: crypto.randomUUID(), key, at: new Date().toISOString() });
  // Opportunistic cleanup of old rows.
  if (Math.random() < 0.05) await db.delete(schema.authAttempts).where(lt(schema.authAttempts.at, new Date(Date.now() - 86400_000).toISOString()));
}

export async function clearRateLimit(key: string) {
  await db.delete(schema.authAttempts).where(eq(schema.authAttempts.key, key));
}

// ---------------------------------------------------------------- secrets at rest

function aesKey() {
  return createHash("sha256").update(`grubly-totp:${rawSecret()}`).digest();
}

/** AES-256-GCM, so a leaked database alone doesn't reveal 2FA secrets. */
export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", aesKey(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(payload: string) {
  const [iv, tag, enc] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", aesKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const randomToken = (bytes = 24) => randomBytes(bytes).toString("base64url");
