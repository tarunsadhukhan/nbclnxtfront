/** Types for Winsome Entries > Wages Adjustment (backend: src/hrms/winsomeWagesAdjustment.py). */

export interface Option {
  value: string;
  label: string;
}

export interface AdjSetup {
  /** Latest fortnight entered; earlier ones are closed for entry. */
  last_fne: string | null;
  /** Fortnight end dates still open for entry, newest first. */
  periods: Option[];
  depts: Option[];
  shifts: Option[];
  employees: Option[];
}

/** A document: one fortnight end date + department + shift. */
export interface DocKey {
  fne_date: string;
  dept_code: string;
  wshift: string;
}

export interface AdjDocRow extends DocKey {
  id: string;
  dept_name: string;
  line_count: number;
  adj_hr: number;
  adj_amt: number;
  npf_amt: number;
  pf_amt: number;
  editable: boolean;
  [key: string]: unknown;
}

export interface AdjDocLine {
  ecode: string;
  ename: string;
  adj_hr: number;
  adj_amt: number;
  npf_amt: number;
  pf_amt: number;
}

export type AmountKey = "adj_hr" | "adj_amt" | "npf_amt" | "pf_amt";

/** One grid line; amounts are kept as typed. */
export type GridRow = { key: number; ecode: string; ename: string } & Record<AmountKey, string>;
