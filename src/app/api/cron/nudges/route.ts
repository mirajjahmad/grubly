import { sendDueNudges } from "@/lib/push";

// Hit this every few minutes (Vercel Cron on Pro, or any free external cron pinger).
// Protected by CRON_SECRET: send it as `Authorization: Bearer <secret>`.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const sent = await sendDueNudges();
  return Response.json({ sent });
}
