import { analyzeLoad, resolveProvider } from "@/lib/analyze";
import { geminiExtract } from "@/lib/gemini";
import { SAMPLE_EXTRACTION } from "@/lib/mockClient";

const geminiReply = (obj: unknown) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("resolveProvider", () => {
  it("uses Gemini when its key is set, else Anthropic, and respects AI_PROVIDER", () => {
    expect(resolveProvider({ GEMINI_API_KEY: "x" })).toBe("gemini");
    expect(resolveProvider({ ANTHROPIC_API_KEY: "x" })).toBe("anthropic");
    expect(resolveProvider({ GEMINI_API_KEY: "x", AI_PROVIDER: "anthropic" })).toBe("anthropic");
  });
});

describe("Gemini provider", () => {
  it("sends the key in a header (not the URL) and returns a full analysis", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(geminiReply(SAMPLE_EXTRACTION));
    const res = await analyzeLoad("load text", { provider: "gemini", apiKey: "k", model: "gemini-test", fetchImpl, minRpm: 2 });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toContain("/models/gemini-test:generateContent");
    expect(url).not.toContain("k=");
    expect(init.headers["x-goog-api-key"]).toBe("k");
    expect(res.metrics.rpm).toBe(1.86);
    expect(res.model).toBe("gemini-test");
  });

  it("treats omitted fields as null instead of failing", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(geminiReply({ rateUsd: 2000, loadedMiles: 1000 }));
    const res = await analyzeLoad("t", { provider: "gemini", apiKey: "k", fetchImpl, minRpm: 1 });
    expect(res.load.broker).toBeNull();
    expect(res.load.pickup).toEqual({ location: null, date: null });
    expect(res.metrics.rpm).toBe(2);
  });

  it("retries once on non-JSON output, then reports BAD_OUTPUT", async () => {
    const bad = () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }), { status: 200 });
    const fetchImpl = vi.fn().mockImplementation(async () => bad());
    await expect(analyzeLoad("t", { provider: "gemini", apiKey: "k", fetchImpl })).rejects.toMatchObject({
      code: "BAD_OUTPUT",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    [429, "", "RATE_LIMITED"],
    [400, "API key not valid", "MISSING_KEY"],
    [403, "", "MISSING_KEY"],
    [500, "", "UPSTREAM"],
  ])("maps HTTP %i to %s", async (status, body, code) => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(body || "{}", { status }));
    await expect(geminiExtract("t", { apiKey: "k", model: "m", timeoutMs: 1000, fetchImpl })).rejects.toMatchObject({
      code,
    });
  });

  it("maps network failures and timeouts", async () => {
    const down = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(geminiExtract("t", { apiKey: "k", model: "m", timeoutMs: 1000, fetchImpl: down })).rejects.toMatchObject({
      code: "UPSTREAM",
    });
    const slow = vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "AbortError" }));
    await expect(geminiExtract("t", { apiKey: "k", model: "m", timeoutMs: 1000, fetchImpl: slow })).rejects.toMatchObject({
      code: "TIMEOUT",
    });
  });

  it("fails safely when the Gemini key is missing", async () => {
    await expect(analyzeLoad("t", { provider: "gemini", apiKey: "" })).rejects.toMatchObject({ code: "MISSING_KEY" });
  });
});
