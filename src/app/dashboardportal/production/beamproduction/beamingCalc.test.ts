import { describe, expect, it } from "vitest";
import { beamingTotals, fixed, lineValue } from "./beamingCalc";

const KATTA = 0.000757;
const LOADING = 0.3;

describe("beamingTotals", () => {
  // Documents as saved by the legacy screen: 1467 (SM0001, OCT/26/01, shift A) and 1497.
  it.each([
    [48, 6, 72590, 85, ["144.00", "42.00", "72675.00", "80.45", "11.49", "91.94", "4.597200", "0.606575", "0.143663", "0.095775"]],
    [48, 6, 55388, 65, ["144.00", "42.00", "55453.00", "61.43", "8.78", "70.20", "3.510229", "0.463155", "0.109695", "0.073130"]],
  ])("matches the legacy document (%d h, lost %d)", (mach, lost, katta, loading, expected) => {
    const t = beamingTotals(mach, lost, [
      { qty: katta, rate: KATTA },
      { qty: loading, rate: LOADING },
    ]);
    const d = t.derived!;
    expect([
      ...[t.divHrs, t.effHrs, t.prod, t.prodValue, d.lostValue, d.totalValue].map((n) => fixed(n, 2)),
      ...[d.kav, d.rate1, d.rate2, d.rate3].map((n) => fixed(n, 6)),
    ]).toEqual(expected);
  });

  it("has no derived values until the effective hours are above zero", () => {
    expect(beamingTotals(0, 0, [{ qty: 10, rate: 1 }]).derived).toBeNull();
    expect(beamingTotals(48, 48, [{ qty: 10, rate: 1 }]).derived).toBeNull();
  });

  it("rounds a line half up despite float noise", () => {
    expect(lineValue(1.005, 0.1)).toBe(0.101);
  });
});
