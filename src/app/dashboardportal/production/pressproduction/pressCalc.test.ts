import { describe, expect, it } from "vitest";
import { fixed } from "../beamproduction/beamingCalc";
import { pressRates } from "./pressCalc";

describe("pressRates", () => {
  // Lines as saved by the legacy screen.
  it.each([
    ["15/11/2026 A PM0001", [64, 256, 0, 577, 0.2669], ["154.001", "0.592454", "0.012150", "0.006943", "0.004050"]],
    ["15/11/2026 A PM0002", [16, 64, 0, 160, 0.2669], ["42.704", "0.658138", "0.003038", "0.001736", "0.001013"]],
    ["15/09/2026 A PM0002, keyed Div HR", [64, 336, 0, 627, 0.2669], ["167.346", "0.491111", "0.012150", "0.006943", "0.004050"]],
    ["31/07/2025 A PM0002, quality 0002", [104, 416, 0, 975, 0.305], ["297.375", "0.705731", "0.019744", "0.011282", "0.006581"]],
  ] as [string, [number, number, number, number, number], string[]][])("matches %s", (_, line, expected) => {
    const r = pressRates(...line)!;
    expect([fixed(r.amount, 3), ...[r.rate1, r.rate2, r.rate3, r.rate4].map((n) => fixed(n, 6))]).toEqual(expected);
  });

  it("is empty until the line is complete", () => {
    expect(pressRates(0, 0, 0, 10, 1)).toBeNull();
    expect(pressRates(8, 32, 32, 10, 1)).toBeNull();
    expect(pressRates(8, 32, 0, 0, 1)).toBeNull();
  });
});
