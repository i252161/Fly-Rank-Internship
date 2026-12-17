"use client";

import { forwardRef, useState } from "react";
import type { LoadAnalysis } from "@/lib/schema";
import { formatNumber, formatUsd } from "@/lib/metrics";
import { FlagList } from "./FlagList";

function rpmText(n: number | null) {
  return n == null ? "—" : `$${n.toFixed(2)}`;
}

export function buildSummary({ load, metrics }: LoadAnalysis): string {
  const lane = `${load.pickup.location ?? "?"} → ${load.delivery.location ?? "?"}`;
  return [
    `Load ${load.loadNumber ?? "(no #)"}${load.broker ? ` — ${load.broker}` : ""}`,
    `Lane: ${lane}`,
    `PU: ${load.pickup.date ?? "—"} | DEL: ${load.delivery.date ?? "—"}`,
    `Equipment: ${load.equipment ?? "—"}${load.temperature ? ` @ ${load.temperature}` : ""}`,
    `Rate: ${formatUsd(load.rateUsd)} | Miles: ${formatNumber(load.loadedMiles)} | RPM: ${rpmText(metrics.rpm)}`,
  ].join("\n");
}

export const LoadResult = forwardRef<HTMLHeadingElement, { result: LoadAnalysis }>(function LoadResult(
  { result },
  headingRef,
) {
  const { load, metrics, flags } = result;
  const [copied, setCopied] = useState(false);
  const highCount = flags.filter((f) => f.severity === "high").length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(buildSummary(result));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const rows: [string, string][] = [
    ["Broker", load.broker ?? "—"],
    ["Pickup", [load.pickup.location, load.pickup.date].filter(Boolean).join(" · ") || "—"],
    ["Delivery", [load.delivery.location, load.delivery.date].filter(Boolean).join(" · ") || "—"],
    ["Equipment", load.equipment ?? "—"],
    ["Temperature", load.temperature ?? "—"],
    ["Weight", formatNumber(load.weightLbs, " lbs")],
    ["Deadhead", formatNumber(load.deadheadMiles, " mi")],
    ["Detention", load.detention ?? "—"],
    ["Lumper", load.lumper ?? "—"],
    ["Payment terms", load.paymentTerms ?? "—"],
  ];

  return (
    <section className="card result" aria-labelledby="result-heading">
      <div className="result__head">
        <h2 id="result-heading" ref={headingRef} tabIndex={-1}>
          Load {load.loadNumber ?? "summary"}
        </h2>
        <button type="button" className="btn btn--secondary btn--sm" onClick={copy}>
          {copied ? "Copied" : "Copy summary"}
        </button>
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? "Summary copied to clipboard" : ""}
      </span>

      <dl className="stats">
        <div className="stat">
          <dt>Rate</dt>
          <dd>{formatUsd(load.rateUsd)}</dd>
        </div>
        <div className="stat">
          <dt>Loaded miles</dt>
          <dd>{formatNumber(load.loadedMiles)}</dd>
        </div>
        <div className="stat">
          <dt>Rate per mile</dt>
          <dd>{rpmText(metrics.rpm)}</dd>
        </div>
        <div className="stat">
          <dt>All-in RPM</dt>
          <dd>{rpmText(metrics.allInRpm)}</dd>
        </div>
      </dl>

      <h3>
        Red flags{" "}
        <span className="muted">
          ({flags.length}
          {highCount ? `, ${highCount} high` : ""})
        </span>
      </h3>
      <FlagList flags={flags} />

      <h3>Details</h3>
      <dl className="details">
        {rows.map(([k, v]) => (
          <div key={k} className="details__row">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="fineprint">
        Extracted by AI ({result.model}). Rate-per-mile is calculated in code from the extracted numbers. Always confirm
        against the signed rate confirmation.
      </p>
    </section>
  );
});
