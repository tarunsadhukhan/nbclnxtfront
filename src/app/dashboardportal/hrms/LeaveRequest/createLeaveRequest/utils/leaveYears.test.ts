import { describe, expect, it } from "vitest";
import { allocateLeaveYears } from "./leaveYears";

describe("allocateLeaveYears", () => {
  const years = [
    { leave_year: 2022, balance: 2 },
    { leave_year: 2023, balance: 11 },
  ];

  it("uses the oldest year first and runs into the next", () => {
    const res = allocateLeaveYears(years, 11);
    expect(res.years.map((y) => y.taken)).toEqual([2, 9]);
    expect(res.exceeded).toBe(false);
  });

  it("allows the whole balance but not a day more", () => {
    expect(allocateLeaveYears(years, 13).exceeded).toBe(false);
    expect(allocateLeaveYears(years, 14)).toMatchObject({ available: 13, exceeded: true });
  });

  it("has nothing to give without a positive balance", () => {
    expect(allocateLeaveYears([], 1).exceeded).toBe(true);
    expect(allocateLeaveYears([{ leave_year: 2025, balance: -3 }], 1)).toMatchObject({ available: 0, exceeded: true });
  });
});
