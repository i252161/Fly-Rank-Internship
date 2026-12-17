import { AnalyzeError } from "./errors";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";

/**
 * Google Gemini provider (free tier available at aistudio.google.com).
 * Used when GEMINI_API_KEY is set. Calls the REST API directly with fetch,
 * so no extra dependency is needed.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const str = { type: "STRING", nullable: true };
const num = { type: "NUMBER", nullable: true };
const stop = { type: "OBJECT", properties: { location: str, date: str }, required: ["location", "date"] };

/** Same shape as RECORD_LOAD_TOOL, in Gemini's OpenAPI-style schema. */
export const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    broker: str,
    loadNumber: str,
    pickup: stop,
    delivery: stop,
    equipment: str,
    temperature: str,
    weightLbs: num,
    rateUsd: num,
    loadedMiles: num,
    deadheadMiles: num,
    detention: str,
    lumper: str,
    paymentTerms: str,
    aiFlags: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { severity: { type: "STRING", enum: ["high", "medium", "low"] }, message: { type: "STRING" } },
        required: ["severity", "message"],
      },
    },
  },
  required: [
    "broker", "loadNumber", "pickup", "delivery", "equipment", "temperature", "weightLbs",
    "rateUsd", "loadedMiles", "deadheadMiles", "detention", "lumper", "paymentTerms", "aiFlags",
  ],
};

const GEMINI_SYSTEM = SYSTEM_PROMPT.replace(
  "Always answer by calling the record_load tool.",
  "Always answer with a single JSON object that matches the response schema.",
);

/** Returns the parsed (not yet validated) JSON object, or null if the reply wasn't JSON. */
export async function geminiExtract(
  text: string,
  opts: { apiKey: string; model: string; timeoutMs: number; fetchImpl?: typeof fetch },
): Promise<unknown> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(`${BASE}/${encodeURIComponent(opts.model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": opts.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: GEMINI_SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: buildUserMessage(text) }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
      signal: controller.signal,
    });
  } catch (err) {
    const name = (err as Error)?.name;
    console.error("[analyze] gemini network error", { name, message: (err as Error)?.message });
    if (name === "AbortError") {
      throw new AnalyzeError("TIMEOUT", 504, "The AI took too long to respond. Please try again.");
    }
    throw new AnalyzeError("UPSTREAM", 502, "The AI service is having trouble. Please try again in a moment.");
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[analyze] gemini upstream error", { status: res.status, detail: detail.slice(0, 500) });
    if (res.status === 429) {
      throw new AnalyzeError("RATE_LIMITED", 429, "Too many requests right now. Wait a minute and try again.");
    }
    if (res.status === 401 || res.status === 403 || /API_KEY_INVALID|API key not valid/i.test(detail)) {
      throw new AnalyzeError("MISSING_KEY", 503, "The AI service isn't configured right now. Please try again later.");
    }
    throw new AnalyzeError("UPSTREAM", 502, "The AI service is having trouble. Please try again in a moment.");
  }

  const data = (await res.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  } | null;
  const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
