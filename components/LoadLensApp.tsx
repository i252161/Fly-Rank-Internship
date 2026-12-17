"use client";

import { useEffect, useRef, useState } from "react";
import { LoadForm } from "./LoadForm";
import { LoadResult } from "./LoadResult";
import { ErrorState } from "./ErrorState";
import { ClientError, requestAnalysis } from "@/lib/client";
import type { LoadAnalysis } from "@/lib/schema";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; result: LoadAnalysis }
  | { status: "error"; message: string; retryable: boolean };

interface Props {
  analyze?: (text: string) => Promise<LoadAnalysis>;
}

export function LoadLensApp({ analyze = requestAnalysis }: Props) {
  const [state, setState] = useState<State>({ status: "idle" });
  const lastText = useRef("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  async function run(text: string) {
    lastText.current = text;
    setState({ status: "loading" });
    try {
      const result = await analyze(text);
      setState({ status: "success", result });
    } catch (err) {
      const message = err instanceof ClientError ? err.message : "Something went wrong. Please try again.";
      const retryable = !(err instanceof ClientError && err.code === "INVALID_INPUT");
      setState({ status: "error", message, retryable });
    }
  }

  // Move focus to the result so keyboard and screen reader users land on it.
  useEffect(() => {
    if (state.status === "success") headingRef.current?.focus();
  }, [state]);

  return (
    <>
      <LoadForm onSubmit={run} loading={state.status === "loading"} />

      <div aria-live="polite" className="sr-only">
        {state.status === "loading" && "Checking load, please wait."}
        {state.status === "success" && `Load checked. ${state.result.flags.length} flags found.`}
      </div>

      {state.status === "loading" && (
        <div className="card skeleton" aria-hidden="true">
          <div className="skeleton__line skeleton__line--wide" />
          <div className="skeleton__line" />
          <div className="skeleton__line" />
        </div>
      )}
      {state.status === "error" && (
        <ErrorState message={state.message} onRetry={state.retryable ? () => run(lastText.current) : undefined} />
      )}
      {state.status === "success" && <LoadResult ref={headingRef} result={state.result} />}
    </>
  );
}
