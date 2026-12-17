import { describe, expect, it } from "vitest";
import { blankRow, checkRows, toGridRow, totalOf } from "./gridRows";

const row = (over: object) => ({ ...blankRow(), ...over });

describe("wages adjustment grid", () => {
  it("accepts filled lines and ignores the blank trailing one", () => {
    expect(checkRows([row({ ecode: "096647", pf_amt: "190.73" }), row({ ecode: "096650", npf_amt: "-19.07" }), blankRow()])).toBeNull();
  });

  it("refuses an empty entry, a line without employee, a repeated employee and an amount out of range", () => {
    expect(checkRows([blankRow()])).toMatch(/at least one/);
    expect(checkRows([blankRow(), row({ pf_amt: "5" })])).toMatch(/line no\. 2/);
    expect(checkRows([row({ ecode: "1" }), row({ ecode: "1" })])).toMatch(/Line 2: employee 1 already selected in line no\. 1/);
    expect(checkRows([row({ ecode: "1", pf_amt: "100000" })])).toMatch(/PF Amt must be between/);
  });

  it("shows zero amounts as blank and totals what is typed", () => {
    const rows = [toGridRow({ ecode: "1", ename: "A", adj_hr: 0, adj_amt: 0, npf_amt: 0, pf_amt: 10.5 }), row({ pf_amt: "-0.5" })];
    expect(rows[0].adj_hr).toBe("");
    expect(totalOf(rows, "pf_amt")).toBe(10);
  });
});
