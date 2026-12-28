import { z } from "zod";
import { choices } from "@/lib/consequences";

const instant = z.iso.datetime({ offset: true });
const window = z.object({
  opens_at: instant.describe("Inclusive opening with explicit offset"),
  closes_at: instant.describe("Exclusive closing with explicit offset"),
});
const item = z.string().trim().min(3).max(300);
export const draftSchema = {
  goal: z.string().trim().min(1).max(500),
  criteria: z
    .array(item)
    .min(1)
    .max(10)
    .describe(
      "Measurable requirements explicitly agreed with the user. Every item must be satisfied.",
    ),
  exclusions: z
    .array(item)
    .max(5)
    .default([])
    .describe("What does not count as evidence."),
  mode: z.enum(["solo", "duo", "squad"]),
  consequence: z.enum([
    "private",
    "public_shame",
    "anti_charity",
    "social_ransom",
    "dare",
    "rematch",
    "squad_duty",
  ]),
  players: z
    .array(
      z
        .string()
        .trim()
        .regex(/^@?[A-Za-z0-9_]{3,24}$/),
    )
    .max(99)
    .optional(),
  cause: item.optional(),
  dare: item.max(200).optional(),
  message: z.string().trim().min(5).max(500).optional(),
  phone: z
    .string()
    .regex(/^\+?[0-9]{10,15}$/)
    .optional(),
  remind: z
    .boolean()
    .default(false)
    .describe(
      "Opt-in OATH inbox reminder in the final hour of each solo window.",
    ),
  timezone: z.string().max(80).describe("IANA timezone"),
  schedule: z
    .discriminatedUnion("frequency", [
      window.extend({ frequency: z.literal("once") }).strict(),
      window
        .extend({
          frequency: z.enum(["daily", "weekly"]),
          count: z.number().int().min(2).max(365),
        })
        .strict(),
      z
        .object({
          frequency: z.literal("custom"),
          windows: z
            .array(window.extend({ milestone: item.optional() }))
            .min(1)
            .max(365),
        })
        .strict(),
    ])
    .describe(
      "For daily/weekly supply first window and total submissions. For selected weekdays or milestones supply exact nonoverlapping custom windows.",
    ),
};

export function draftTerms({
  schedule,
  ...args
}: z.infer<z.ZodObject<typeof draftSchema>>) {
  const { mode, consequence, players = [], remind } = args;
  if (!(choices[mode] as readonly string[]).includes(consequence)) return null;
  if (
    (mode === "solo" && players.length) ||
    (mode === "duo" && players.length !== 1) ||
    (mode === "squad" && players.length < 2)
  )
    return null;
  if (
    new Set(players.map((p) => p.replace(/^@/, "").toLowerCase())).size !==
    players.length
  )
    return null;
  if (mode !== "solo" && (remind || schedule.frequency !== "once")) return null;
  if (
    consequence === "social_ransom"
      ? !args.phone || !args.message
      : args.phone || args.message
  )
    return null;
  if (
    (consequence === "dare") !== Boolean(args.dare) ||
    (consequence === "anti_charity") !== Boolean(args.cause)
  )
    return null;
  return {
    ...args,
    ...schedule,
    count:
      schedule.frequency === "once"
        ? 1
        : schedule.frequency === "custom"
          ? schedule.windows.length
          : schedule.count,
  };
}

export const findings = z
  .array(
    z.object({
      criterion: item.or(z.string().min(1).max(500)),
      result: z.enum(["met", "missing", "uncertain"]),
      reason: z.string().trim().min(3).max(500),
    }),
  )
  .min(1)
  .max(11)
  .describe(
    "Copy each criterion in order from inspect_proof. Cite what you actually observed. Request more for uncertainty.",
  );
export const links = z
  .array(
    z
      .string()
      .max(1024)
      .url()
      .refine((x) => {
        if (!URL.canParse(x)) return false;
        const u = new URL(x);
        return u.protocol === "https:" && !u.username && !u.password;
      }),
  )
  .max(5)
  .describe(
    "Public HTTPS evidence references only, including GitHub. Never supply credentials. A URL alone does not verify its contents.",
  );
