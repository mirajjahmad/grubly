import { after } from "next/server";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { getProfiles } from "@/lib/data";
import { createSession, runRound } from "@/lib/group";
import { SpinInput } from "@/lib/spin";

/** Start a remote Together-mode spin. Everyone in the party with a login gets a push. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = SpinInput.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid spin");
    const input = parsed.data;
    if (input.profileIds.length < 2) throw new HttpError(400, "Pick at least two people for a group spin");
    const profiles = await getProfiles(user.householdId);
    if (!input.profileIds.every((id) => profiles.some((p) => p.id === id))) throw new HttpError(400, "Unknown profile");

    const id = await createSession({
      householdId: user.householdId,
      hostUserId: user.id,
      hostName: user.name.split(" ")[0],
      input: { ...input, excludePlaceIds: [] },
      profileIds: input.profileIds,
    });
    after(() => runRound(user.householdId, id));
    return Response.json({ id });
  });
}
