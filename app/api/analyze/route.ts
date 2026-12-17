import { NextResponse } from "next/server";
import { analyzeLoad, AnalyzeError } from "@/lib/analyze";
import { checkRateLimit } from "@/lib/rateLimit";
import { createMockClient } from "@/lib/mockClient";
import { AnalyzeRequestSchema, type ApiError, type ErrorCode } from "@/lib/schema";

export const runtime = "nodejs";
export const maxDuration = 60;

function fail(code: ErrorCode, status: number, message: string) {
  return NextResponse.json<ApiError>({ error: { code, message } }, { status });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(ip)) {
    return fail("RATE_LIMITED", 429, "Too many requests right now. Wait a minute and try again.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_INPUT", 400, "Request body must be JSON.");
  }

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("INVALID_INPUT", 400, parsed.error.issues[0]?.message ?? "Invalid input.");
  }

  try {
    const mock = process.env.MOCK_AI === "1";
    const result = await analyzeLoad(
      parsed.data.text,
      mock ? { client: createMockClient(), model: "mock (MOCK_AI=1)" } : {},
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AnalyzeError) return fail(err.code, err.status, err.message);
    console.error("[api/analyze] unexpected", err);
    return fail("UPSTREAM", 500, "Something went wrong on our side. Please try again.");
  }
}
