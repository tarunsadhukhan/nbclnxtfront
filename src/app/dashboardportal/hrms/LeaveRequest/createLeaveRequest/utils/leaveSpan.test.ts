import { describe, expect, it } from "vitest";
import { addDays, computeLeaveSpan } from "./leaveSpan";

// 2026-12-01 is a Tuesday, 2026-12-06 a Sunday.
describe("computeLeaveSpan", () => {
  it("counts every day without a day off or holidays", () => {
    expect(computeLeaveSpan("2026-12-01", 5, "", [])).toEqual({ toDate: "2026-12-05", restDays: 0, holidays: 0 });
  });

  it("skips the day off and holidays", () => {
    expect(computeLeaveSpan("2026-12-01", 6, "SUN", ["2026-12-03"])).toEqual({
      toDate: "2026-12-08", restDays: 1, holidays: 1,
    });
  });

  it("counts a holiday on the day off once", () => {
    expect(computeLeaveSpan("2026-12-01", 6, "SUN", ["2026-12-06"])).toEqual({
      toDate: "2026-12-07", restDays: 1, holidays: 0,
    });
  });

  it("extends over holidays right after the last day only", () => {
    expect(computeLeaveSpan("2026-12-01", 2, "", ["2026-12-03", "2026-12-04", "2026-12-06"])).toEqual({
      toDate: "2026-12-04", restDays: 0, holidays: 2,
    });
  });

  it("crosses month, year and leap day", () => {
    expect(computeLeaveSpan("2027-12-30", 4, "", [])?.toDate).toBe("2028-01-02");
    expect(computeLeaveSpan("2028-02-28", 3, "", [])?.toDate).toBe("2028-03-01");
  });

  it("refuses invalid days and dates", () => {
    for (const days of [0, -1, 1.5, NaN, Infinity, 367]) {
      expect(computeLeaveSpan("2026-12-01", days, "", [])).toBeNull();
    }
    for (const from of ["", "2026-02-30", "x"]) expect(computeLeaveSpan(from, 1, "", [])).toBeNull();
    expect(computeLeaveSpan("9999-12-30", 5, "", [])).toBeNull();
    expect(addDays("", 1)).toBe("");
  });
});
