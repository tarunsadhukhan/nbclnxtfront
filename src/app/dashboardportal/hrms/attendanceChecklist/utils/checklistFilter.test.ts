import { describe, expect, it } from "vitest";
import { filterChecklistRows } from "./checklistUtils";
import type { ChecklistGridRow } from "../types/attendanceChecklistTypes";

const row = (o: Partial<ChecklistGridRow>): ChecklistGridRow => ({
  id: 1, ecode: "020837", ename: "ANOOJ PATHAK", grade: "", egroup: "", wdate: "2026-12-17",
  shift: "A", spell: "A1", wtime: "06:00:00", workHrs: 8, gatePassHrs: 0, attType: "Duty",
  deptCode: "12", deptName: "BATCHING", occuCode: "", occuName: "TEASER FEEDER",
  machineCodes: "", userName: "", status: "Approved", ...o,
});

const rows = [
  row({ id: 1 }),
  row({ id: 2, ecode: "031581", ename: "SUNIL SARMA", deptName: "SPINNING", workHrs: 4 }),
  row({ id: 3, ecode: "020808", attType: "Voucher", status: "Open" }),
];

describe("filterChecklistRows", () => {
  it("returns every row when nothing is filled in", () => {
    expect(filterChecklistRows(rows, { ename: "  " })).toHaveLength(3);
  });
  it("matches text columns by contains, ignoring case", () => {
    expect(filterChecklistRows(rows, { deptName: "spin" }).map((r) => r.id)).toEqual([2]);
  });
  it("matches hours by exact number", () => {
    expect(filterChecklistRows(rows, { workHrs: "8" }).map((r) => r.id)).toEqual([1, 3]);
    expect(filterChecklistRows(rows, { workHrs: "8.0" }).map((r) => r.id)).toEqual([1, 3]);
  });
  it("requires every filled-in column to match", () => {
    expect(filterChecklistRows(rows, { ecode: "0208", attType: "voucher" }).map((r) => r.id)).toEqual([3]);
  });
});
