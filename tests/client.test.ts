import { ClientError, requestAnalysis } from "@/lib/client";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("requestAnalysis", () => {
  it("returns the analysis on 200", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ load: {}, metrics: {}, flags: [], model: "m" }));
    const res = await requestAnalysis("text", fetchImpl);
    expect(res.model).toBe("m");
    expect(fetchImpl).toHaveBeenCalledWith("/api/analyze", expect.objectContaining({ method: "POST" }));
  });

  it("surfaces the server's safe error message and code", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({ error: { code: "RATE_LIMITED", message: "Too many requests." } }, 429));
    await expect(requestAnalysis("text", fetchImpl)).rejects.toMatchObject({
      code: "RATE_LIMITED",
      message: "Too many requests.",
    });
  });

  it("handles a non-JSON error page", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("<html>502</html>", { status: 502 }));
    await expect(requestAnalysis("text", fetchImpl)).rejects.toMatchObject({ code: "UPSTREAM" });
  });

  it("reports network failures as OFFLINE", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(requestAnalysis("text", fetchImpl)).rejects.toBeInstanceOf(ClientError);
    await expect(requestAnalysis("text", fetchImpl)).rejects.toMatchObject({ code: "OFFLINE" });
  });

  it("reports aborted requests as TIMEOUT", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(Object.assign(new Error("aborted"), { name: "AbortError" }));
    await expect(requestAnalysis("text", fetchImpl)).rejects.toMatchObject({ code: "TIMEOUT" });
  });
});
