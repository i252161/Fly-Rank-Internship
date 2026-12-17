import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoadForm } from "@/components/LoadForm";
import { LoadLensApp } from "@/components/LoadLensApp";
import { ErrorState } from "@/components/ErrorState";
import { FlagList } from "@/components/FlagList";
import { buildSummary } from "@/components/LoadResult";
import { ClientError } from "@/lib/client";
import { SAMPLE_EXTRACTION } from "@/lib/mockClient";
import type { LoadAnalysis } from "@/lib/schema";

const RESULT: LoadAnalysis = {
  load: SAMPLE_EXTRACTION,
  metrics: { rpm: 1.86, allInRpm: null },
  flags: [
    { severity: "high", message: "Rate-per-mile is $1.86, below your $2.00 minimum.", source: "rule" },
    { severity: "medium", message: "Net 45 payment terms.", source: "ai" },
  ],
  model: "test-model",
};

describe("LoadForm", () => {
  it("has a labelled textarea and shows a validation error for empty input", async () => {
    const onSubmit = vi.fn();
    render(<LoadForm onSubmit={onSubmit} loading={false} />);
    const box = screen.getByLabelText("Load details");
    await userEvent.click(screen.getByRole("button", { name: "Check load" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/paste a broker email/i);
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveFocus();
  });

  it("rejects text that is too short", async () => {
    const onSubmit = vi.fn();
    render(<LoadForm onSubmit={onSubmit} loading={false} />);
    await userEvent.type(screen.getByLabelText("Load details"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Check load" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/too short/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("fills the sample and submits trimmed text", async () => {
    const onSubmit = vi.fn();
    render(<LoadForm onSubmit={onSubmit} loading={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Use sample load" }));
    await userEvent.click(screen.getByRole("button", { name: "Check load" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.stringContaining("SF-48213"));
  });

  it("clears the text", async () => {
    render(<LoadForm onSubmit={vi.fn()} loading={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Use sample load" }));
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByLabelText("Load details")).toHaveValue("");
  });

  it("disables controls while loading", () => {
    render(<LoadForm onSubmit={vi.fn()} loading />);
    expect(screen.getByRole("button", { name: "Checking load…" })).toBeDisabled();
    expect(screen.getByLabelText("Load details")).toBeDisabled();
  });
});

describe("LoadLensApp (integration)", () => {
  it("runs the happy path: paste → check → result card with focus on heading", async () => {
    const analyze = vi.fn().mockResolvedValue(RESULT);
    render(<LoadLensApp analyze={analyze} />);
    await userEvent.click(screen.getByRole("button", { name: "Use sample load" }));
    await userEvent.click(screen.getByRole("button", { name: "Check load" }));

    const heading = await screen.findByRole("heading", { name: "Load SF-48213" });
    expect(heading).toHaveFocus();
    expect(screen.getByText("$1.86")).toBeInTheDocument();
    expect(screen.getByText("$1,450.00")).toBeInTheDocument();
    const flags = screen.getAllByRole("listitem");
    expect(flags).toHaveLength(2);
    expect(within(flags[0]).getByText("High")).toBeInTheDocument();
  });

  it("shows an error state with retry, and retry succeeds", async () => {
    const analyze = vi
      .fn()
      .mockRejectedValueOnce(new ClientError("TIMEOUT", "The AI took too long to respond. Please try again."))
      .mockResolvedValueOnce(RESULT);
    render(<LoadLensApp analyze={analyze} />);
    await userEvent.click(screen.getByRole("button", { name: "Use sample load" }));
    await userEvent.click(screen.getByRole("button", { name: "Check load" }));

    expect(await screen.findByText(/took too long/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Load SF-48213" })).toBeInTheDocument();
    expect(analyze).toHaveBeenCalledTimes(2);
  });

  it("does not offer retry for invalid input errors", async () => {
    const analyze = vi.fn().mockRejectedValue(new ClientError("INVALID_INPUT", "Too short."));
    render(<LoadLensApp analyze={analyze} />);
    await userEvent.click(screen.getByRole("button", { name: "Use sample load" }));
    await userEvent.click(screen.getByRole("button", { name: "Check load" }));
    expect(await screen.findByText("Too short.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("copies a plain-text summary to the clipboard", async () => {
    const user = userEvent.setup();
    render(<LoadLensApp analyze={vi.fn().mockResolvedValue(RESULT)} />);
    await user.click(screen.getByRole("button", { name: "Use sample load" }));
    await user.click(screen.getByRole("button", { name: "Check load" }));
    await user.click(await screen.findByRole("button", { name: "Copy summary" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toContain("Load SF-48213");
  });
});

describe("ErrorState", () => {
  it("is announced as an alert and only shows retry when given", () => {
    const { rerender } = render(<ErrorState message="Boom" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Boom");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    rerender(<ErrorState message="Boom" onRetry={() => {}} />);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("FlagList", () => {
  it("shows a positive message when there are no flags", () => {
    render(<FlagList flags={[]} />);
    expect(screen.getByText(/no red flags/i)).toBeInTheDocument();
  });
});

describe("buildSummary", () => {
  it("produces a pasteable summary", () => {
    const s = buildSummary(RESULT);
    expect(s).toContain("Lane: Sysco Dallas");
    expect(s).toContain("RPM: $1.86");
    expect(s).toContain("34F continuous");
  });
});
