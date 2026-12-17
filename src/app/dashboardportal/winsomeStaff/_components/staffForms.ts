import { apiRoutesPortalMasters } from "@/utils/api";

/** Types and the two form definitions of the Winsome STAFF menu (backend: src/hrms/winsomeStaff.py). */

export interface Option {
  value: string;
  label: string;
}
export interface StaffSetup {
  groups: Option[];
  periods: Option[];
}
export interface StaffDocRow {
  id: string;
  edate: string;
  egroup: string;
  sub_group: string;
  line_count: number;
  editable: boolean;
  [key: string]: unknown;
}
export type ApiLine = { ecode: string; ename: string } & Record<string, string | number>;
export interface StaffDoc {
  lines: ApiLine[];
  /** Employees of the group that can be entered, with the values Fill starts from. */
  staff: ApiLine[];
  editable: boolean;
  /** Attendance: days of the month. */
  days?: number;
}
/** One grid line; numbers are kept as typed, flags are "Y" / "N". */
export interface GridRow {
  ecode: string;
  ename: string;
  v: Record<string, string>;
}
export interface Column {
  key: string;
  label: string;
  kind: "num" | "flag" | "calc";
  min?: number;
  max?: number;
  step?: number;
}

export interface StaffForm {
  kind: "rate" | "attn";
  title: string;
  url: string;
  dateLabel: string;
  columns: Column[];
  note: string;
  lockedNote: string;
  noStaff: string;
}

const money = (key: string, label: string, min = -99999.99, max = 99999.99): Column => ({
  key, label, kind: "num", min, max, step: 0.01,
});
const day = (key: string, label: string): Column => ({ key, label, kind: "num", min: 0, max: 31, step: 0.5 });
const flag = (key: string, label: string): Column => ({ key, label, kind: "flag" });

export const RATE_FORM: StaffForm = {
  kind: "rate",
  title: "Salary Rate Setup",
  url: apiRoutesPortalMasters.WINSOME_STAFF_RATE,
  dateLabel: "M. End Date",
  columns: [
    money("BasicAmt", "Basic", 0, 9999999.99), money("DAAmt", "DA", 0, 9999999.99), money("HRAPer", "HRA %", 0, 100),
    money("HRD", "HRD", 0, 9999999.99), money("FRent", "F. Rent", 0, 999.99),
    flag("PF", "PF"), flag("PFC", "PFC"), flag("FPC", "FPC"), flag("ESI", "ESI"), flag("PTax", "P.Tax"),
    flag("TDS", "TDS"), flag("PF12", "PF12"),
  ],
  note: "A rate applies from its date until a later one is entered. Employees left out keep their earlier rate.",
  lockedNote: "View only: a later rate entry exists for this group, or this date is earlier than the last one entered.",
  noStaff: "This group has no active employees.",
};

export const ATTN_FORM: StaffForm = {
  kind: "attn",
  title: "Staff Attendance",
  url: apiRoutesPortalMasters.WINSOME_STAFF_ATTN,
  dateLabel: "Salary Month",
  columns: [
    day("PresentDay", "Present"), day("RestDay", "Rest"), day("PLDay", "PL"), day("CLDay", "CL"), day("SLDay", "SL"),
    { key: "AbsentDay", label: "Absent", kind: "calc" },
    { key: "AdjDay", label: "Adj Day", kind: "num", min: -31, max: 31, step: 0.5 },
    { key: "PayableDay", label: "Payable", kind: "calc" },
    money("PFAdj", "PF Adj"), money("NPFAdj", "NPF Adj"), money("Chanda", "Chanda"), money("TDSAmt", "TDS"),
    money("Advance", "Advance"), money("SH_PAY", "SH Pay"), money("EXCESS", "Excess"),
    money("OT_Hrs", "OT Hrs", -999.99, 999.99),
  ],
  note: "Absent = days of the month less present, rest and leave days. Payable = days of the month + Adj Day - Absent.",
  lockedNote: "View only: this salary month is locked.",
  noStaff: "This group has no active employees with a salary rate. Enter their rate in Salary Rate Setup first.",
};

const DAY_KEYS = ["PresentDay", "RestDay", "PLDay", "CLDay", "SLDay"];
const num = (s: string | undefined) => Number(s || 0);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Value of a worked-out column (the backend works it out again on save). */
export function calc(key: string, v: GridRow["v"], days: number): number {
  const absent = round3(days - DAY_KEYS.reduce((t, k) => t + num(v[k]), 0));
  return key === "AbsentDay" ? absent : round3(days + num(v.AdjDay) - absent);
}

export function toRow(form: StaffForm, line: ApiLine, defaults: Record<string, string> = {}): GridRow {
  const v: Record<string, string> = {};
  for (const c of form.columns) {
    if (c.kind === "calc") continue;
    const x = line[c.key];
    v[c.key] = c.kind === "flag" ? (x === "Y" ? "Y" : "N") : (defaults[c.key] ?? (Number(x) ? String(x) : ""));
  }
  return { ecode: line.ecode, ename: line.ename, v };
}

/** First problem in the lines, with the row number the user sees; null when they can be saved. */
export function checkRows(form: StaffForm, rows: GridRow[], days: number): string | null {
  if (rows.length === 0) return "Kindly enter at least one employee";
  for (const [i, r] of rows.entries()) {
    for (const c of form.columns) {
      if (c.kind !== "num") continue;
      const n = num(r.v[c.key]);
      if (!(n >= (c.min ?? 0) && n <= (c.max ?? 0))) {
        return `Line ${i + 1}: ${c.label} of ${r.ecode} must be between ${c.min} and ${c.max}`;
      }
    }
    if (form.kind === "rate" && num(r.v.BasicAmt) <= 0) return `Line ${i + 1}: please enter the Basic Amount`;
    if (form.kind === "attn") {
      if (calc("AbsentDay", r.v, days) < 0) {
        return `Line ${i + 1}: days of ${r.ecode} can't be more than the ${days} days of the month`;
      }
      if (calc("PayableDay", r.v, days) < 0) return `Line ${i + 1}: payable days of ${r.ecode} can't be negative`;
    }
  }
  return null;
}

/** Last day of the month an ISO date falls in. */
export function monthEnd(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${iso.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}
