import type { Flag, LoadExtraction, LoadMetrics, Severity } from "./schema";

/**
 * Money math is done in code, never by the model. LLMs are good at reading
 * messy text and bad at reliable arithmetic, so Claude extracts the numbers
 * and this file does the division.
 */
export function computeMetrics(load: LoadExtraction): LoadMetrics {
  const { rateUsd, loadedMiles, deadheadMiles } = load;
  if (rateUsd == null || loadedMiles == null || loadedMiles <= 0) {
    return { rpm: null, allInRpm: null };
  }
  const rpm = round2(rateUsd / loadedMiles);
  const totalMiles = loadedMiles + (deadheadMiles ?? 0);
  const allInRpm = deadheadMiles == null ? null : round2(rateUsd / totalMiles);
  return { rpm, allInRpm };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Deterministic red flags. These always run, even if the AI misses
 * something, so the important checks don't depend on the model.
 */
export function ruleFlags(load: LoadExtraction, metrics: LoadMetrics, minRpm: number): Flag[] {
  const flags: Flag[] = [];
  const add = (severity: Severity, message: string) => flags.push({ severity, message, source: "rule" });

  if (load.rateUsd == null) add("high", "No rate found. Confirm the all-in rate with the broker before booking.");
  if (load.loadedMiles == null) add("medium", "No loaded miles found, so rate-per-mile can't be checked.");
  if (metrics.rpm != null && metrics.rpm < minRpm) {
    add("high", `Rate-per-mile is $${metrics.rpm.toFixed(2)}, below your $${minRpm.toFixed(2)} minimum.`);
  }
  if (load.pickup.location == null || load.delivery.location == null) {
    add("high", "Pickup or delivery location is missing.");
  }
  if (load.detention == null) add("medium", "No detention terms found. Ask for detention pay in writing.");
  if (isReefer(load.equipment) && load.temperature == null) {
    add("high", "Reefer load with no temperature setting. Get the exact temp before pickup.");
  }
  return flags;
}

export function isReefer(equipment: string | null): boolean {
  return equipment != null && /reefer|refrigerated|\brf\b/i.test(equipment);
}

const ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

/** Merge rule + AI flags, drop near-duplicates, sort high → low. */
export function mergeFlags(rule: Flag[], ai: Flag[]): Flag[] {
  const seen = new Set<string>();
  const out: Flag[] = [];
  for (const f of [...rule, ...ai]) {
    const key = f.message.toLowerCase().replace(/[^a-z]/g, "").slice(0, 40);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

export function formatUsd(n: number | null): string {
  if (n == null) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

export function formatNumber(n: number | null, suffix = ""): string {
  if (n == null) return "—";
  return `${n.toLocaleString("en-US")}${suffix}`;
}
