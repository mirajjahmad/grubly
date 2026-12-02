import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { CUISINE_BY_KEY } from "./cuisines";
import { BUCKET_LABEL, type EngineContext, type Scored } from "./engine";
import type { Mood, Profile, Visit } from "./types";
import { fmtMi } from "./units";

const MODEL = "claude-opus-5-5";

export const hasClaude = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic());

function describeProfile(p: Profile) {
  const b = p.baseline;
  const lab = (ks: string[]) => ks.map((k) => CUISINE_BY_KEY[k]?.label ?? k).join(", ") || "none";
  return [
    `${p.name}:`,
    `  loves: ${lab(b.loves)}; likes: ${lab(b.likes)}; dislikes: ${lab(b.dislikes)}`,
    `  dietary: ${b.dietary.join(", ") || "none"}; spice tolerance ${b.spice}/3; usual budget ${"$".repeat(b.priceMin)}-${"$".repeat(b.priceMax)}`,
    `  adventurousness ${Math.round(b.adventurousness * 100)}%, pickiness ${Math.round(b.pickiness * 100)}%`,
    p.notes.length ? `  things we've learned:\n${p.notes.map((n) => `   - ${n.text}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------------- Curator ----------------

const CuratorOutput = z.object({
  picks: z
    .array(
      z.object({
        id: z.string().describe("The candidate id, copied exactly"),
        headline: z.string().describe("Punchy 3-7 word hook, no place name"),
        why: z.string().describe("One friendly sentence, max 22 words, on why this fits right now"),
        emoji: z.string().describe("A single emoji"),
      }),
    )
    .describe("Ordered best first"),
  teaser: z.string().describe("One short playful line introducing the shortlist, max 14 words"),
});

const CURATOR_SYSTEM = `You are the Curator in Grubly, an app for people who can never decide where to eat.
A scoring model has already ranked nearby candidates using each person's learned tastes. Your job is to choose the final shortlist and sell each pick in one line.

How to choose:
- Respect hard constraints: dietary needs, dislikes, and anything in "things we've learned" (these are notes from past feedback and override the scores).
- Honour the current moods and craving; time of day matters (e.g. late night favours places that stay open late).
- Make the shortlist varied: different cuisines or vibes, so a veto of one still leaves real options.
- Prefer higher model scores unless the notes or craving give a clear reason not to. Avoid places visited in the last few days unless notes say they're a comfort pick.
- If you mention distance, use miles.
- Write like a fun friend, not a review site. No invented facts about menus or dishes you can't infer from the data.`;

export interface CuratorResult {
  picks: { id: string; headline: string; why: string; emoji: string }[];
  teaser: string;
}

export async function curate(args: {
  party: Profile[];
  moods: Mood[];
  ctx: EngineContext;
  craving?: string;
  candidates: Scored[];
  visits: Visit[];
  count: number;
  localTime: string;
}): Promise<CuratorResult> {
  const { party, moods, ctx, candidates, visits, count } = args;
  const active = moods.filter((m) => ctx.moodIds.includes(m.id));
  const recent = visits
    .filter((v) => v.status !== "skipped")
    .slice(0, 12)
    .map((v) => `- ${v.date.slice(0, 10)}: ${v.placeName}${Object.keys(v.ratings).length ? ` (rated ${Object.values(v.ratings).join("/")}★)` : ""}`)
    .join("\n");
  const list = candidates
    .map((c) => {
      const p = c.place;
      return [
        `id=${p.id}`,
        p.name,
        p.primaryLabel,
        p.cuisines.map((k) => CUISINE_BY_KEY[k]?.label ?? k).join("/") || "-",
        p.priceLevel ? "$".repeat(p.priceLevel) : "$?",
        p.rating ? `${p.rating}★ (${p.ratingCount})` : "no rating",
        fmtMi(c.distanceKm),
        p.closesLate ? "open late" : "",
        p.summary ? `"${p.summary}"` : "",
        `score=${c.score.toFixed(2)}`,
      ]
        .filter(Boolean)
        .join(" | ");
    })
    .join("\n");

  const user = `Who's eating:
${party.map(describeProfile).join("\n")}

Right now: ${args.localTime} (${BUCKET_LABEL[ctx.bucket]}, ${ctx.weekend ? "weekend" : "weekday"}), mode: ${ctx.mode}
Moods: ${active.length ? active.map((m) => `${m.emoji} ${m.name} — ${m.description}`).join("; ") : "none picked"}
Craving: ${args.craving?.trim() || "none stated"}

Recent visits:
${recent || "none yet"}

Candidates (ranked by the scoring model):
${list}

Pick exactly ${Math.min(count, candidates.length)} place(s).`;

  const response = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(CuratorOutput) },
    system: CURATOR_SYSTEM,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) throw new Error(`Curator returned no picks (${response.stop_reason})`);
  const ids = new Set(candidates.map((c) => c.place.id));
  const picks = response.parsed_output.picks.filter((p) => ids.has(p.id));
  if (!picks.length) throw new Error("Curator picked no valid candidates");
  return { picks: picks.slice(0, count), teaser: response.parsed_output.teaser };
}

// ---------------- Memory ----------------

const MemoryOutput = z.object({
  notes: z
    .array(z.string().describe("A durable preference, max 20 words, written in third person about the person"))
    .describe("New preferences worth remembering; empty if the feedback is a one-off"),
});

const MEMORY_SYSTEM = `You are the Memory agent in Grubly, a food-decision app. You turn a person's feedback about a restaurant suggestion into durable preference notes the app should remember.
- Only record things likely to hold in future (tastes, dislikes, conditions like time of day or mood). Skip one-offs like "we just had that yesterday".
- Keep conditions: "likes X late at night" is better than "likes X".
- Don't duplicate an existing note; if feedback refines one, write the refined version.
- Neutral, specific, no judgement. Max 2 notes.`;

export async function extractMemories(args: {
  profile: Profile;
  event: string; // e.g. 'Vetoed "Taco Libre" (Mexican, $) at Late night on a weekday'
  feedback: string; // free text from the user
}): Promise<string[]> {
  if (!hasClaude() || !args.feedback.trim()) return [];
  const existing = args.profile.notes.map((n) => `- ${n.text}`).join("\n") || "none";
  const response = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(MemoryOutput) },
    system: MEMORY_SYSTEM,
    messages: [
      {
        role: "user",
        content: `Person: ${args.profile.name}\nExisting notes:\n${existing}\n\nWhat happened: ${args.event}\nTheir words: "${args.feedback}"`,
      },
    ],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return [];
  return response.parsed_output.notes.map((n) => n.trim()).filter(Boolean).slice(0, 2);
}
