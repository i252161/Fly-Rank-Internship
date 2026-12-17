import Anthropic from "@anthropic-ai/sdk";
import { buildUserMessage, RECORD_LOAD_TOOL, SYSTEM_PROMPT } from "./prompt";
import { computeMetrics, mergeFlags, ruleFlags } from "./metrics";
import { type ErrorCode, type LoadAnalysis, LoadExtractionSchema } from "./schema";

export const DEFAULT_MODEL = "claude-haiku-5-5";
export const TIMEOUT_MS = 25_000;
export const MAX_ATTEMPTS = 2; // 1 try + 1 retry on malformed output

export class AnalyzeError extends Error {
  constructor(
    public code: ErrorCode,
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "AnalyzeError";
  }
}

/** The one method we use from the SDK — lets tests pass a fake client. */
export interface MessagesClient {
  messages: {
    create: (body: Anthropic.MessageCreateParamsNonStreaming, opts?: { timeout?: number }) => Promise<Anthropic.Message>;
  };
}

interface Options {
  client?: MessagesClient;
  apiKey?: string;
  model?: string;
  minRpm?: number;
}

export async function analyzeLoad(text: string, opts: Options = {}): Promise<LoadAnalysis> {
  const model = opts.model || process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  const minRpm = opts.minRpm ?? parseMinRpm(process.env.MIN_RPM);

  let client = opts.client;
  if (!client) {
    const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new AnalyzeError("MISSING_KEY", 503, "The AI service isn't configured right now. Please try again later.");
    }
    client = new Anthropic({ apiKey, maxRetries: 1 });
  }

  let lastIssue = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const message = await callClaude(client, model, text);
    const toolUse = message.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    const parsed = LoadExtractionSchema.safeParse(toolUse?.input);
    if (parsed.success) {
      const load = parsed.data;
      const metrics = computeMetrics(load);
      const flags = mergeFlags(
        ruleFlags(load, metrics, minRpm),
        load.aiFlags.map((f) => ({ ...f, source: "ai" as const })),
      );
      return { load, metrics, flags, model };
    }
    lastIssue = toolUse ? parsed.error.issues.map((i) => i.path.join(".")).join(", ") : "no tool call";
    console.warn(`[analyze] malformed output on attempt ${attempt}: ${lastIssue}`);
  }

  throw new AnalyzeError(
    "BAD_OUTPUT",
    502,
    "The AI couldn't read this load clearly. Try pasting just the load details, or try again.",
  );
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
    return new AnalyzeError("MISSING_KEY", 503, "The AI service isn't configured right now. Please try again later.");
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
