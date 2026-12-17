import type { ApiError, ErrorCode, LoadAnalysis } from "./schema";

export class ClientError extends Error {
  constructor(
    public code: ErrorCode | "OFFLINE",
    message: string,
  ) {
    super(message);
    this.name = "ClientError";
  }
}

const CLIENT_TIMEOUT_MS = 45_000;

/** Browser-side call to our own API route. Never talks to Anthropic directly. */
export async function requestAnalysis(text: string, fetchImpl: typeof fetch = fetch): Promise<LoadAnalysis> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ClientError("OFFLINE", "You're offline. Check your connection and try again.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchImpl("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      throw new ClientError("TIMEOUT", "The request took too long. Please try again.");
    }
    throw new ClientError("OFFLINE", "Couldn't reach the server. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  const data = (await res.json().catch(() => null)) as LoadAnalysis | ApiError | null;
  if (!res.ok || !data || "error" in data) {
    const apiErr = data && "error" in data ? data.error : null;
    throw new ClientError(apiErr?.code ?? "UPSTREAM", apiErr?.message ?? "Something went wrong. Please try again.");
  }
  return data;
}
