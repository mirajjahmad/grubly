import { after } from "next/server";
import { z } from "zod";
import { handle, HttpError, requireUser } from "@/lib/auth";
import { usableProfiles } from "@/lib/data";
import { createSession, runRound } from "@/lib/group";
import { SpinInput } from "@/lib/spin";

const Body = SpinInput.extend({ crewId: z.string().nullable().optional() });

/** Start a remote Together-mode spin. Everyone in the party with an account gets a push. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, "Invalid spin");
    const { crewId, ...input } = parsed.data;
    if (input.profileIds.length < 2) throw new HttpError(400, "Pick at least two people for a group spin");
    await usableProfiles(user.id, input.profileIds);

    const id = await createSession({
      hostUserId: user.id,
      hostName: user.name.split(" ")[0],
      crewId: crewId ?? null,
      input: { ...input, excludePlaceIds: [] },
      profileIds: input.profileIds,
    });
    after(() => runRound(id));
    return Response.json({ id });
  });
}
