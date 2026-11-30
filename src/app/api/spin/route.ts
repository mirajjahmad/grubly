import { getUser } from "@/lib/auth";
import { runSpin, SpinInput } from "@/lib/spin";
import type { SpinEvent } from "@/lib/types";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const parsed = SpinInput.safeParse(await req.json());
  if (!parsed.success) return Response.json({ error: "Invalid spin" }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: SpinEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        const result = await runSpin(user, parsed.data, send);
        send({ type: "result", ...result });
      } catch (e) {
        console.error(e);
        send({ type: "error", message: e instanceof Error ? e.message : "Spin failed" });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
