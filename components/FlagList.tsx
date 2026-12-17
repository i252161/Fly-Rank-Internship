import type { Flag } from "@/lib/schema";

const LABEL: Record<Flag["severity"], string> = {
  high: "High",
  medium: "Check",
  low: "Note",
};

export function FlagList({ flags }: { flags: Flag[] }) {
  if (flags.length === 0) {
    return (
      <p className="flags-empty">
        <span aria-hidden="true">✓ </span>No red flags found. Still read the rate con before you book.
      </p>
    );
  }
  return (
    <ul className="flags">
      {flags.map((f, i) => (
        <li key={i} className={`flag flag--${f.severity}`}>
          <span className="flag__badge">{LABEL[f.severity]}</span>
          <span className="flag__msg">{f.message}</span>
          <span className="flag__src">{f.source === "ai" ? "AI" : "Rule"}</span>
        </li>
      ))}
    </ul>
  );
}
