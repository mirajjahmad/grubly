"use client";

import { Check, Copy, Download, KeyRound, LogOut, MailCheck, MapPin, MonitorSmartphone, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { LocationModal } from "@/components/LocationModal";
import { NotificationSettings } from "@/components/Notifications";
import { Button, Card, cx, Modal, SectionTitle } from "@/components/ui";
import { api } from "@/lib/client";
import { resendVerification } from "@/lib/verify-email";

const input = "h-12 w-full rounded-2xl border border-line bg-cream px-4 outline-none focus:border-tangerine";

export default function AccountPage() {
  const { me, refresh, toast } = useApp();
  const router = useRouter();
  const [name, setName] = useState(me.user.name);
  const [locOpen, setLocOpen] = useState(false);
  const [modal, setModal] = useState<"2fa-on" | "2fa-off" | "password" | "delete" | null>(null);

  const saveName = async () => {
    if (!name.trim() || name === me.user.name) return;
    await api("/api/account/settings", { method: "PATCH", body: { name: name.trim() } });
    await refresh();
    toast("Name updated");
  };
  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  };

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Account ⚙️</h1>
        <p className="mt-1 text-muted">Your login, security and app settings.</p>
      </header>

      <div className="space-y-5">
        <Card className="space-y-4 p-6">
          <SectionTitle title="You" />
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} className={input} />
          </label>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">Email</span>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-cream px-4 py-3 text-sm">
              <span className="truncate">{me.user.email}</span>
              {me.user.emailVerified ? (
                <span className="flex shrink-0 items-center gap-1 font-semibold text-mint-ink">
                  <MailCheck className="size-4" /> Verified
                </span>
              ) : (
                <button
                  className="shrink-0 font-semibold text-tangerine hover:underline cursor-pointer"
                  onClick={async () => {
                    toast(await resendVerification());
                  }}
                >
                  Verify email
                </button>
              )}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">Home base</span>
            <button onClick={() => setLocOpen(true)} className="flex w-full items-center gap-2 rounded-2xl border border-line bg-cream px-4 py-3 text-left text-sm hover:border-ink/20 cursor-pointer">
              <MapPin className="size-4 shrink-0 text-tangerine" />
              <span className="truncate">{me.settings.address ?? "Not set"}</span>
            </button>
          </div>
        </Card>

        <Card className="space-y-3 p-6">
          <SectionTitle title="Security" />
          <Row
            icon={me.user.twoFactor ? <ShieldCheck className="size-5 text-mint-ink" /> : <ShieldOff className="size-5 text-muted" />}
            title="Two-factor authentication"
            hint={
              me.user.twoFactor
                ? `On. Codes go to ${me.user.twoFactor.hint}. ${me.user.recoveryCodesLeft ?? 0} recovery codes left.`
                : "Add a second code to every sign-in, by text, email or an authenticator app."
            }
            action={
              me.user.twoFactor ? (
                <Button size="sm" variant="outline" onClick={() => setModal("2fa-off")}>
                  Turn off
                </Button>
              ) : (
                <Button size="sm" onClick={() => setModal("2fa-on")}>
                  Turn on
                </Button>
              )
            }
          />
          <Row
            icon={<KeyRound className="size-5 text-muted" />}
            title="Password"
            hint="Changing it signs you out on your other devices."
            action={
              <Button size="sm" variant="outline" onClick={() => setModal("password")}>
                Change
              </Button>
            }
          />
          <Row
            icon={<MonitorSmartphone className="size-5 text-muted" />}
            title="Other devices"
            hint="Lost a phone? Sign out everywhere except here."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await api("/api/account/signout-all", { method: "POST" });
                  toast("Signed out of all other devices");
                }}
              >
                Sign out others
              </Button>
            }
          />
        </Card>

        <Card className="space-y-3 p-6">
          <SectionTitle title="Notifications" />
          <NotificationSettings />
        </Card>

        <Card className="space-y-3 p-6">
          <SectionTitle title="Integrations" hint="Set on the server by whoever runs this Grubly." />
          <Status on={me.features.places} label="Google Places" hint="Real restaurants, hours & photos" />
          <Status on={me.features.claude} label="Claude agents" hint="Curator + Memory agents" />
          <Status on={me.features.push} label="Push notifications" hint="Meal nudges and group-spin invites" />
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <Button variant="dark" onClick={logout}>
            <LogOut className="size-4" /> Log out
          </Button>
          <button onClick={() => setModal("delete")} className="text-sm font-semibold text-muted hover:text-rose-ink cursor-pointer">
            Delete my account
          </button>
        </div>
      </div>

      <LocationModal
        open={locOpen}
        onClose={() => setLocOpen(false)}
        onPicked={async () => {
          setLocOpen(false);
          await refresh();
          toast("Home base updated 📍");
        }}
      />
      {modal === "2fa-on" ? <EnableTwoFactor onClose={() => setModal(null)} /> : null}
      {modal === "2fa-off" ? <DisableTwoFactor onClose={() => setModal(null)} /> : null}
      {modal === "password" ? <ChangePassword onClose={() => setModal(null)} /> : null}
      {modal === "delete" ? <DeleteAccount onClose={() => setModal(null)} /> : null}
    </div>
  );
}

function Row({ icon, title, hint, action }: { icon: React.ReactNode; title: string; hint: string; action: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-cream p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{title}</div>
        <div className="text-xs text-muted">{hint}</div>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function Status({ on, label, hint }: { on: boolean; label: string; hint: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2.5 text-sm">
      <span className={cx("size-2.5 shrink-0 rounded-full", on ? "bg-mint-ink" : "bg-muted/40")} />
      <span className="font-semibold">{label}</span>
      <span className="text-xs text-muted">{on ? hint : "off"}</span>
    </div>
  );
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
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
  return { busy, err, go };
}

type Method = "totp" | "sms" | "email";

const METHODS: { key: Method; icon: string; title: string; hint: string }[] = [
  { key: "totp", icon: "🔐", title: "Authenticator app", hint: "Most secure. Google Authenticator, 1Password, Authy…" },
  { key: "sms", icon: "💬", title: "Text message", hint: "We text a code to your phone." },
  { key: "email", icon: "📧", title: "Email", hint: "We email a code to you." },
];

/** A code box plus, for text/email methods, a "send code" button. */
function CodeField({ value, onChange, method, hint }: { value: string; onChange: (v: string) => void; method: Method; hint: string }) {
  const { toast } = useApp();
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const send = async () => {
    setSending(true);
    try {
      await api("/api/account/2fa/send-code", { method: "POST" });
      setSent(true);
      toast(`Code sent to ${hint}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't send a code");
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="mb-3">
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\da-zA-Z-]/g, "").slice(0, 11))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={method === "totp" ? "Code from your app" : "6-digit code"}
          className={cx(input, "flex-1")}
        />
        {method !== "totp" ? (
          <Button type="button" variant="outline" className="h-12" onClick={send} loading={sending}>
            {sent ? "Resend" : "Send code"}
          </Button>
        ) : null}
      </div>
      <p className="mt-1.5 text-xs text-muted">{method === "totp" ? "Or use one of your recovery codes." : `Sends to ${hint}. A recovery code also works.`}</p>
    </div>
  );
}

function EnableTwoFactor({ onClose }: { onClose: () => void }) {
  const { me, refresh } = useApp();
  const [method, setMethod] = useState<Method | null>(null);
  const [phone, setPhone] = useState("");
  const [setup, setSetup] = useState<{ qr?: string; secret?: string; sentTo?: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const { busy, err, go } = useAction();

  const available = (m: Method) => (m === "sms" ? me.features.sms : m === "email" ? me.features.email : true);
  const start = (m: Method) => go(async () => setSetup(await api("/api/account/2fa/setup", { body: { method: m, phone: m === "sms" ? phone : undefined } })));
  const confirm = () =>
    go(async () => {
      const r = await api<{ recoveryCodes: string[] }>("/api/account/2fa/enable", { body: { method, code } });
      setCodes(r.recoveryCodes);
      await refresh();
    });
  const download = () => {
    const blob = new Blob([`Grubly recovery codes\nEach works once if you can't get your normal code.\n\n${codes!.join("\n")}\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "grubly-recovery-codes.txt";
    a.click();
  };

  if (codes)
    return (
      <Modal open onClose={onClose} title="Save your recovery codes">
        <p className="mb-4 text-sm text-muted">
          If you can&apos;t get a code (lost phone, no signal), each of these gets you in <b>once</b>. Store them somewhere safe, like a password manager. You won&apos;t see them again.
        </p>
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-cream p-4 font-mono text-sm">
          {codes.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              navigator.clipboard.writeText(codes.join("\n"));
              setCopied(true);
            }}
          >
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} Copy
          </Button>
          <Button variant="outline" className="flex-1" onClick={download}>
            <Download className="size-4" /> Download
          </Button>
        </div>
        <Button className="mt-3 w-full" onClick={onClose}>
          I saved them
        </Button>
      </Modal>
    );

  return (
    <Modal open onClose={onClose} title="Turn on two-factor">
      {!method ? (
        <>
          <p className="mb-4 text-sm text-muted">How do you want to get your sign-in codes?</p>
          <div className="space-y-2">
            {METHODS.map((m) => (
              <button
                key={m.key}
                disabled={!available(m.key)}
                onClick={() => setMethod(m.key)}
                className="flex w-full items-center gap-3 rounded-2xl border border-line bg-white p-3 text-left transition hover:border-tangerine disabled:opacity-40 disabled:hover:border-line cursor-pointer disabled:cursor-not-allowed"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cream text-2xl">{m.icon}</span>
                <span>
                  <span className="block font-semibold">
                    {m.title} {m.key === "totp" ? <span className="ml-1 rounded-full bg-mint px-2 py-0.5 text-[10px] font-bold text-mint-ink">RECOMMENDED</span> : null}
                  </span>
                  <span className="block text-xs text-muted">{available(m.key) ? m.hint : "Not set up on this server yet"}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      ) : !setup ? (
        <>
          {method === "sms" ? (
            <>
              <p className="mb-3 text-sm text-muted">What&apos;s your mobile number? We&apos;ll text a code to confirm it.</p>
              <input
                autoFocus
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                autoComplete="tel"
                placeholder="(555) 123-4567"
                className={cx(input, "mb-1")}
              />
              <p className="mb-4 text-xs text-muted">US numbers can skip the +1. Elsewhere, start with + and your country code. Message & data rates may apply.</p>
            </>
          ) : method === "email" ? (
            <p className="mb-4 text-sm text-muted">We&apos;ll email a code to {me.user.email} each time you sign in. Make sure only you can get into that inbox.</p>
          ) : (
            <p className="mb-4 text-sm text-muted">You&apos;ll scan a QR code with an authenticator app such as Google Authenticator, Microsoft Authenticator, 1Password or Authy.</p>
          )}
          {err ? <p className="mb-3 text-sm text-rose-ink">{err}</p> : null}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setMethod(null)}>
              Back
            </Button>
            <Button className="flex-1" onClick={() => start(method)} loading={busy} disabled={method === "sms" && phone.replace(/\D/g, "").length < 8}>
              {method === "totp" ? "Show QR code" : "Send code"}
            </Button>
          </div>
        </>
      ) : (
        <>
          {method === "totp" && setup.qr ? (
            <>
              <p className="mb-3 text-sm text-muted">1. Scan this with your authenticator app.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={setup.qr} alt="QR code for your authenticator app" className="mx-auto mb-3 size-48 rounded-2xl border border-line" />
              <details className="mb-4 text-xs text-muted">
                <summary className="cursor-pointer font-semibold">Can&apos;t scan? Enter this key instead</summary>
                <code className="mt-2 block break-all rounded-xl bg-cream p-2 text-ink">{setup.secret}</code>
              </details>
              <p className="mb-2 text-sm text-muted">2. Enter the 6-digit code it shows.</p>
            </>
          ) : (
            <p className="mb-3 text-sm text-muted">
              We sent a 6-digit code to <b>{setup.sentTo}</b>. It expires in 10 minutes.{" "}
              <button className="font-semibold text-tangerine hover:underline cursor-pointer" onClick={() => start(method)}>
                Resend
              </button>
            </p>
          )}
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            className={cx(input, "mb-3 text-center font-mono text-2xl tracking-[0.4em]")}
          />
          {err ? <p className="mb-3 text-sm text-rose-ink">{err}</p> : null}
          <Button className="w-full" onClick={confirm} loading={busy} disabled={code.length !== 6}>
            Turn on two-factor
          </Button>
        </>
      )}
    </Modal>
  );
}

function DisableTwoFactor({ onClose }: { onClose: () => void }) {
  const { me, refresh, toast } = useApp();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const { busy, err, go } = useAction();
  const tf = me.user.twoFactor!;
  return (
    <Modal open onClose={onClose} title="Turn off two-factor?">
      <p className="mb-4 text-sm text-muted">Your account will only be protected by your password. To switch methods, turn it off here and on again.</p>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoComplete="current-password" className={cx(input, "mb-3")} />
      <CodeField value={code} onChange={setCode} method={tf.method} hint={tf.hint} />
      {err ? <p className="mb-3 text-sm text-rose-ink">{err}</p> : null}
      <Button
        variant="dark"
        className="w-full"
        loading={busy}
        disabled={!password || code.length < 6}
        onClick={() =>
          go(async () => {
            await api("/api/account/2fa/disable", { body: { password, code } });
            await refresh();
            toast("Two-factor is off");
            onClose();
          })
        }
      >
        Turn off
      </Button>
    </Modal>
  );
}

function ChangePassword({ onClose }: { onClose: () => void }) {
  const { toast } = useApp();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { busy, err, go } = useAction();
  return (
    <Modal open onClose={onClose} title="Change password">
      <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Current password" autoComplete="current-password" className={cx(input, "mb-3")} />
      <input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="New password (10+ characters)" autoComplete="new-password" className={cx(input, "mb-3")} />
      {err ? <p className="mb-3 text-sm text-rose-ink">{err}</p> : null}
      <Button
        className="w-full"
        loading={busy}
        disabled={!current || next.length < 10}
        onClick={() =>
          go(async () => {
            await api("/api/account/password", { body: { current, next } });
            toast("Password changed. Other devices were signed out.");
            onClose();
          })
        }
      >
        Change password
      </Button>
    </Modal>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { me } = useApp();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const { busy, err, go } = useAction();
  return (
    <Modal open onClose={onClose} title="Delete your account?">
      <p className="mb-4 text-sm text-muted">
        This permanently deletes your login, your taste profile, guests and moods, and removes you from your crews. Crews you own pass to another member. This can&apos;t be undone.
      </p>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoComplete="current-password" className={cx(input, "mb-3")} />
      {me.user.twoFactor ? <CodeField value={code} onChange={setCode} method={me.user.twoFactor.method} hint={me.user.twoFactor.hint} /> : null}
      {err ? <p className="mb-3 text-sm text-rose-ink">{err}</p> : null}
      <Button
        variant="dark"
        className="w-full bg-rose-ink hover:bg-rose-ink/90"
        loading={busy}
        disabled={!password || (!!me.user.twoFactor && code.length < 6)}
        onClick={() =>
          go(async () => {
            await api("/api/account", { method: "DELETE", body: { password, code } });
            router.replace("/login");
          })
        }
      >
        <Trash2 className="size-4" /> Delete forever
      </Button>
    </Modal>
  );
}
