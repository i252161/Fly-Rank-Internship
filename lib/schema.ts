import { z } from "zod";

/**
 * Shape of what Claude must return. Every field is nullable on purpose:
 * rate confirmations are messy, and "I couldn't find it" (null) is far
 * more useful to a dispatcher than a confident guess.
 */
export const StopSchema = z.object({
  location: z.string().nullable(),
  date: z.string().nullable(),
});

export const AiFlagSchema = z.object({
  severity: z.enum(["high", "medium", "low"]),
  message: z.string().min(1),
});

export const LoadExtractionSchema = z.object({
  broker: z.string().nullable(),
  loadNumber: z.string().nullable(),
  pickup: StopSchema,
  delivery: StopSchema,
  equipment: z.string().nullable(),
  temperature: z.string().nullable(),
  weightLbs: z.number().nonnegative().nullable(),
  rateUsd: z.number().nonnegative().nullable(),
  loadedMiles: z.number().nonnegative().nullable(),
  deadheadMiles: z.number().nonnegative().nullable(),
  detention: z.string().nullable(),
  lumper: z.string().nullable(),
  paymentTerms: z.string().nullable(),
  aiFlags: z.array(AiFlagSchema).max(8),
});

export type LoadExtraction = z.infer<typeof LoadExtractionSchema>;
export type Severity = z.infer<typeof AiFlagSchema>["severity"];

export interface Flag {
  severity: Severity;
  message: string;
  source: "rule" | "ai";
}

export interface LoadMetrics {
  rpm: number | null;
  allInRpm: number | null;
}

export interface LoadAnalysis {
  load: LoadExtraction;
  metrics: LoadMetrics;
  flags: Flag[];
  model: string;
}

/** Input limits — enforced on both client and server. */
export const INPUT_MIN = 30;
export const INPUT_MAX = 8000;

export const AnalyzeRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(INPUT_MIN, `Paste at least ${INPUT_MIN} characters of load details.`)
    .max(INPUT_MAX, `Keep it under ${INPUT_MAX} characters.`),
});

export type ErrorCode =
  | "INVALID_INPUT"
  | "MISSING_KEY"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "BAD_OUTPUT"
  | "UPSTREAM";

export interface ApiError {
  error: { code: ErrorCode; message: string };
}
