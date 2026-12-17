import type { ErrorCode } from "./schema";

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
