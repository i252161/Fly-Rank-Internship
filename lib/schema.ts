import { z } from "zod";

/**
 * Shape of what Claude must return. Every field is nullable on purpose:
 * rate confirmations are messy, and "I couldn't find it" (null) is far
 * more useful to a dispatcher than a confident guess.
 */
/** Missing keys are treated like null, so a model that omits a field doesn't fail validation. */
const nStr = z.string().nullable().default(null);
const nNum = z.number().nonnegative().nullable().default(null);

export const StopSchema = z
  .object({ location: nStr, date: nStr })
  .default({ location: null, date: null });

export const AiFlagSchema = z.object({
  severity: z.enum(["high", "medium", "low"]),
  message: z.string().min(1),
});

export const LoadExtractionSchema = z.object({
  broker: nStr,
  loadNumber: nStr,
  pickup: StopSchema,
  delivery: StopSchema,
  equipment: nStr,
  temperature: nStr,
  weightLbs: nNum,
  rateUsd: nNum,
  loadedMiles: nNum,
  deadheadMiles: nNum,
  detention: nStr,
  lumper: nStr,
  paymentTerms: nStr,
  aiFlags: z
    .array(AiFlagSchema)
    .default([])
    .transform((flags) => flags.slice(0, 5)),
});

export type LoadExtraction = z.output<typeof LoadExtractionSchema>;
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
