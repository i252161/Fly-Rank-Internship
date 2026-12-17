import { computeMetrics, formatNumber, formatUsd, isReefer, mergeFlags, ruleFlags } from "@/lib/metrics";
import { SAMPLE_EXTRACTION } from "@/lib/mockClient";
import type { Flag, LoadExtraction } from "@/lib/schema";

const load = (over: Partial<LoadExtraction> = {}): LoadExtraction => ({ ...SAMPLE_EXTRACTION, ...over });

describe("computeMetrics", () => {
  it("calculates rate per mile in code, rounded to cents", () => {
    expect(computeMetrics(load({ rateUsd: 1450, loadedMiles: 781 })).rpm).toBe(1.86);
  });

  it("includes deadhead in all-in RPM when present", () => {
    const m = computeMetrics(load({ rateUsd: 2000, loadedMiles: 800, deadheadMiles: 200 }));
    expect(m).toEqual({ rpm: 2.5, allInRpm: 2 });
  });

  it("returns nulls when rate or miles are missing or zero", () => {
    expect(computeMetrics(load({ rateUsd: null }))).toEqual({ rpm: null, allInRpm: null });
    expect(computeMetrics(load({ loadedMiles: 0 }))).toEqual({ rpm: null, allInRpm: null });
  });
});

describe("ruleFlags", () => {
  it("flags low RPM and missing detention on the sample load", () => {
    const l = load();
    const msgs = ruleFlags(l, computeMetrics(l), 2).map((f) => f.message);
    expect(msgs.some((m) => m.includes("$1.86, below your $2.00"))).toBe(true);
    expect(msgs.some((m) => m.includes("No detention"))).toBe(true);
  });

  it("flags a reefer with no temperature", () => {
    const l = load({ temperature: null });
    expect(ruleFlags(l, computeMetrics(l), 1).some((f) => f.message.includes("Reefer load"))).toBe(true);
  });

  it("flags missing rate, miles and locations", () => {
    const l = load({ rateUsd: null, loadedMiles: null, pickup: { location: null, date: null } });
    const msgs = ruleFlags(l, computeMetrics(l), 2).map((f) => f.message);
    expect(msgs).toEqual(
      expect.arrayContaining([
        expect.stringContaining("No rate"),
        expect.stringContaining("No loaded miles"),
        expect.stringContaining("Pickup or delivery"),
      ]),
    );
  });

  it("raises nothing for a complete, well-paid load", () => {
    const l = load({ rateUsd: 3000, detention: "$50/hr after 2 hrs" });
    expect(ruleFlags(l, computeMetrics(l), 2)).toEqual([]);
  });
});

describe("mergeFlags", () => {
  it("sorts by severity and removes duplicates", () => {
    const rule: Flag[] = [{ severity: "medium", message: "No detention terms found.", source: "rule" }];
    const ai: Flag[] = [
      { severity: "low", message: "Team not required.", source: "ai" },
      { severity: "high", message: "Hazmat load.", source: "ai" },
      { severity: "medium", message: "No detention terms found!", source: "ai" },
    ];
    const merged = mergeFlags(rule, ai);
    expect(merged.map((f) => f.severity)).toEqual(["high", "medium", "low"]);
    expect(merged).toHaveLength(3);
  });
});

describe("helpers", () => {
  it("detects reefer equipment", () => {
    expect(isReefer("53' Reefer")).toBe(true);
    expect(isReefer("Refrigerated van")).toBe(true);
    expect(isReefer("Dry Van")).toBe(false);
    expect(isReefer(null)).toBe(false);
  });

  it("formats money and numbers, with a dash for missing values", () => {
    expect(formatUsd(1450)).toBe("$1,450.00");
    expect(formatUsd(null)).toBe("—");
    expect(formatNumber(41500, " lbs")).toBe("41,500 lbs");
    expect(formatNumber(null)).toBe("—");
  });
});
