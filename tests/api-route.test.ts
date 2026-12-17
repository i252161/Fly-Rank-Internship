/**
 * @vitest-environment node
 * Integration test: the real API route handler, with the AI swapped for the
 * offline mock (MOCK_AI=1) or with no key configured.
 */
import { POST } from "@/app/api/analyze/route";
import { resetRateLimit, RATE_LIMIT } from "@/lib/rateLimit";
import { checkRateLimit } from "@/lib/rateLimit";

const post = (body: unknown, ip = "1.1.1.1") =>
  POST(
    new Request("http://test/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const LOAD_TEXT = "Load SF-1 Dallas TX to Atlanta GA, 781 miles, $1450 all in, reefer 34F";

beforeEach(() => {
  resetRateLimit();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.unstubAllEnvs();
});

describe("POST /api/analyze", () => {
  it("returns 200 with an analysis in mock mode", async () => {
    vi.stubEnv("MOCK_AI", "1");
    const res = await post({ text: LOAD_TEXT });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.metrics.rpm).toBe(1.86);
    expect(Array.isArray(json.flags)).toBe(true);
  });

  it("rejects too-short input with 400 INVALID_INPUT", async () => {
    const res = await post({ text: "hi" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_INPUT");
  });

  it("rejects a non-JSON body with 400", async () => {
    const res = await post("not json");
    expect(res.status).toBe(400);
  });

  it("returns 503 MISSING_KEY (not a crash) when no API key is set", async () => {
    vi.stubEnv("MOCK_AI", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    const res = await post({ text: LOAD_TEXT });
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error.code).toBe("MISSING_KEY");
    expect(JSON.stringify(json)).not.toMatch(/api[_ ]?key/i);
  });

  it("returns 429 after too many requests from one IP", async () => {
    for (let i = 0; i < RATE_LIMIT; i++) checkRateLimit("9.9.9.9");
    const res = await post({ text: LOAD_TEXT }, "9.9.9.9");
    expect(res.status).toBe(429);
  });
});
