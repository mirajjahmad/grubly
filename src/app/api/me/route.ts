import { after } from "next/server";
import { handle, requireUser } from "@/lib/auth";
import { hasPush, pushPublicKey, sendDueNudges } from "@/lib/push";
import { getHousehold, getMoods, getProfiles } from "@/lib/data";
import { hasClaude } from "@/lib/agents";
import { hasPlacesKey } from "@/lib/places";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    // Cheap fallback for nudges when no cron is configured.
    after(() => sendDueNudges().catch(() => {}));
    const [household, profiles, moods] = await Promise.all([
      getHousehold(user.householdId),
      getProfiles(user.householdId),
      getMoods(user.householdId),
    ]);
    return Response.json({
      user: { id: user.id, name: user.name, email: user.email },
      household: {
        id: household.id,
        name: household.name,
        inviteCode: household.inviteCode,
        address: household.address,
        lat: household.lat,
        lng: household.lng,
        dials: household.dials,
      },
      profiles,
      moods,
      myProfileId: profiles.find((p) => p.userId === user.id)?.id ?? null,
      features: { places: hasPlacesKey(), claude: hasClaude(), push: hasPush() },
      pushKey: pushPublicKey(),
    });
  });
}
