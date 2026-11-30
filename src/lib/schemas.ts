import { z } from "zod";

export const MoodBody = z.object({
  name: z.string().trim().min(1).max(30),
  emoji: z.string().min(1).max(8),
  description: z.string().trim().max(200),
  boosts: z.record(z.string(), z.number().min(-3).max(3)),
});
