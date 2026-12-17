import type Anthropic from "@anthropic-ai/sdk";
import { analyzeLoad, AnalyzeError, parseMinRpm, toAnalyzeError, type MessagesClient } from "@/lib/analyze";
import { createMockClient, SAMPLE_EXTRACTION } from "@/lib/mockClient";

function clientReturning(...inputs: unknown[]): MessagesClient & { calls: number } {
  const c = {
    calls: 0,
    messages: {
      create: async () => {
        const input = inputs[Math.min(c.calls, inputs.length - 1)];
        c.calls++;
        return { content: [{ type: "tool_use", id: "t", name: "record_load", input }] } as unknown as Anthropic.Message;
      },
    },
  };
  return c;
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("analyzeLoad", () => {
  it("returns extraction + code-computed metrics + merged flags", async () => {
    const res = await analyzeLoad("x".repeat(40), { client: createMockClient(0), model: "test", minRpm: 2 });
    expect(res.load.loadNumber).toBe("SF-48213");
    expect(res.metrics.rpm).toBe(1.86);
    expect(res.flags[0].severity).toBe("high");
    expect(res.flags.some((f) => f.source === "ai")).toBe(true);
    expect(res.model).toBe("test");
  });

  it("retries once when the model returns malformed output, then succeeds", async () => {
    const client = clientReturning({ broker: 42 }, SAMPLE_EXTRACTION);
    const res = await analyzeLoad("text", { client, minRpm: 2 });
    expect(client.calls).toBe(2);
    expect(res.load.rateUsd).toBe(1450);
  });

  it("gives up with BAD_OUTPUT after two malformed responses", async () => {
    const client = clientReturning({ rateUsd: "lots" });
    await expect(analyzeLoad("text", { client })).rejects.toMatchObject({ code: "BAD_OUTPUT", status: 502 });
    expect(client.calls).toBe(2);
  });

  it("fails safely with MISSING_KEY when no API key is configured", async () => {
    await expect(analyzeLoad("text", { apiKey: "" })).rejects.toMatchObject({ code: "MISSING_KEY", status: 503 });
  });

  it("maps upstream SDK errors to safe error codes", async () => {
    const failing: MessagesClient = {
      messages: {
        create: async () => {
          throw Object.assign(new Error("rate"), { status: 429 });
        },
      },
    };
    await expect(analyzeLoad("text", { client: failing })).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("toAnalyzeError", () => {
  it.each([
    [{ name: "APIConnectionTimeoutError" }, "TIMEOUT"],
    [{ status: 401 }, "MISSING_KEY"],
    [{ status: 429 }, "RATE_LIMITED"],
    [{ status: 500 }, "UPSTREAM"],
  ])("%o → %s", (err, code) => {
    expect(toAnalyzeError(err).code).toBe(code);
  });

  it("passes AnalyzeError through unchanged", () => {
    const e = new AnalyzeError("TIMEOUT", 504, "x");
    expect(toAnalyzeError(e)).toBe(e);
  });
});

describe("parseMinRpm", () => {
  it("uses a valid env value and falls back to 2", () => {
    expect(parseMinRpm("2.5")).toBe(2.5);
    expect(parseMinRpm(undefined)).toBe(2);
    expect(parseMinRpm("abc")).toBe(2);
    expect(parseMinRpm("-1")).toBe(2);
  });
});
