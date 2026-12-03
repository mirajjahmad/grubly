import { after } from "next/server";
import { handle, requireUser } from "@/lib/auth";
import { hasClaude } from "@/lib/agents";
import { getMoods, people, settingsOf } from "@/lib/data";
import { hasPlacesKey } from "@/lib/places";
import { hasPush, pushPublicKey, sendDueNudges } from "@/lib/push";
import { emailDelivers } from "@/lib/email";
import { emailAvailable, mfaHint, mfaOn, smsAvailable } from "@/lib/mfa";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    // Cheap fallback for nudges when no cron is configured.
    after(() => sendDueNudges().catch(() => {}));
    const [p, moods] = await Promise.all([people(user.id), getMoods(user.id)]);
    return Response.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: !!user.emailVerifiedAt,
        twoFactor: mfaOn(user) ? { method: user.mfaMethod!, hint: mfaHint(user) ?? "" } : null,
        tutorialSeen: !!user.tutorialSeenAt,
        recoveryCodesLeft: mfaOn(user) ? (user.recoveryCodes?.length ?? 0) : null,
      },
      settings: settingsOf(user),
      profiles: p.profiles,
      crews: p.crews,
      friends: p.friends,
      moods,
      myProfileId: p.me.id,
      features: { places: hasPlacesKey(), claude: hasClaude(), push: hasPush(), sms: smsAvailable(), email: emailAvailable(), emailDelivers: emailDelivers() },
      pushKey: pushPublicKey(),
    });
  });
}
