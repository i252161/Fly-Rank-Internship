import Anthropic from "@anthropic-ai/sdk";
import { buildUserMessage, RECORD_LOAD_TOOL, SYSTEM_PROMPT } from "./prompt";
import { computeMetrics, mergeFlags, ruleFlags } from "./metrics";
import { AnalyzeError } from "./errors";
import { DEFAULT_GEMINI_MODEL, geminiExtract } from "./gemini";
import { type LoadAnalysis, LoadExtractionSchema } from "./schema";

export { AnalyzeError };

export const DEFAULT_MODEL = "claude-haiku-5-5";
export const TIMEOUT_MS = 25_000;
export const MAX_ATTEMPTS = 2; // 1 try + 1 retry on malformed output

export type Provider = "anthropic" | "gemini";

/** The one method we use from the Anthropic SDK — lets tests pass a fake client. */
export interface MessagesClient {
  messages: {
    create: (body: Anthropic.MessageCreateParamsNonStreaming, opts?: { timeout?: number }) => Promise<Anthropic.Message>;
  };
}

interface Options {
  /** Anthropic client override (tests and MOCK_AI). Forces the Anthropic path. */
  client?: MessagesClient;
  provider?: Provider;
  apiKey?: string;
  model?: string;
  minRpm?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Which LLM to use. Explicit AI_PROVIDER wins; otherwise Gemini if its key is
 * set (free tier), else Anthropic Claude.
 */
export function resolveProvider(env: Record<string, string | undefined> = process.env): Provider {
  const explicit = env.AI_PROVIDER?.toLowerCase();
  if (explicit === "gemini" || explicit === "anthropic") return explicit;
  return env.GEMINI_API_KEY ? "gemini" : "anthropic";
}

export async function analyzeLoad(text: string, opts: Options = {}): Promise<LoadAnalysis> {
  const provider: Provider = opts.client ? "anthropic" : (opts.provider ?? resolveProvider());
  const minRpm = opts.minRpm ?? parseMinRpm(process.env.MIN_RPM);
  const { extract, model } = makeExtractor(provider, opts);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const raw = await extract(text);
    const parsed = LoadExtractionSchema.safeParse(raw);
    if (parsed.success) {
      const load = parsed.data;
      const metrics = computeMetrics(load);
      const flags = mergeFlags(
        ruleFlags(load, metrics, minRpm),
        load.aiFlags.map((f) => ({ ...f, source: "ai" as const })),
      );
      return { load, metrics, flags, model };
    }
    const issue = raw == null ? "no structured output" : parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    console.warn(`[analyze] malformed output on attempt ${attempt}: ${issue}`);
  }

  throw new AnalyzeError(
    "BAD_OUTPUT",
    502,
    "The AI couldn't read this load clearly. Try pasting just the load details, or try again.",
  );
}

const NOT_CONFIGURED = "The AI service isn't configured right now. Please try again later.";

function makeExtractor(provider: Provider, opts: Options): { extract: (t: string) => Promise<unknown>; model: string } {
  if (provider === "gemini") {
    const apiKey = opts.apiKey ?? process.env.GEMINI_API_KEY;
    if (!apiKey) throw new AnalyzeError("MISSING_KEY", 503, NOT_CONFIGURED);
    const model = opts.model || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
    return {
      model,
      extract: (t) => geminiExtract(t, { apiKey, model, timeoutMs: TIMEOUT_MS, fetchImpl: opts.fetchImpl }),
    };
  }

  const model = opts.model || process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  let client = opts.client;
  if (!client) {
    const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new AnalyzeError("MISSING_KEY", 503, NOT_CONFIGURED);
    client = new Anthropic({ apiKey, maxRetries: 1 });
  }
  const c = client;
  return {
    model,
    extract: async (t) => {
      const message = await callClaude(c, model, t);
      const toolUse = message.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      return toolUse?.input ?? null;
    },
  };
}

async function callClaude(client: MessagesClient, model: string, text: string): Promise<Anthropic.Message> {
  try {
    return await client.messages.create(
      {
        model,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        tools: [RECORD_LOAD_TOOL],
        tool_choice: { type: "tool", name: RECORD_LOAD_TOOL.name },
        messages: [{ role: "user", content: buildUserMessage(text) }],
      },
      { timeout: TIMEOUT_MS },
    );
  } catch (err) {
    throw toAnalyzeError(err);
  }
}

/** Map SDK / network errors to safe, user-facing errors. Details stay in server logs. */
export function toAnalyzeError(err: unknown): AnalyzeError {
  if (err instanceof AnalyzeError) return err;
  const status = (err as { status?: number })?.status;
  const name = (err as { name?: string })?.name ?? "";
  console.error("[analyze] upstream error", { status, name, message: (err as Error)?.message });

  if (name.includes("Timeout") || name === "AbortError") {
    return new AnalyzeError("TIMEOUT", 504, "The AI took too long to respond. Please try again.");
  }
  if (status === 401 || status === 403) {
    return new AnalyzeError("MISSING_KEY", 503, NOT_CONFIGURED);
  }
  if (status === 429) {
    return new AnalyzeError("RATE_LIMITED", 429, "Too many requests right now. Wait a minute and try again.");
  }
  return new AnalyzeError("UPSTREAM", 502, "The AI service is having trouble. Please try again in a moment.");
}

export function parseMinRpm(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 2;
}
