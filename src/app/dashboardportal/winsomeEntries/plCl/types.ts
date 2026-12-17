/** Types for Winsome Entries > PL / CL (backend: src/hrms/winsomePlCl.py). */

export interface Option {
  value: string;
  label: string;
}

/** A fortnight open for entry; `value` is its end date. */
export type Period = Option & { from: string };

export type LeaveKind = "PL" | "CL";

/** A workman with the PL / CL balance for the fortnight (without what the open entry takes) and today's rates. */
export interface Worker {
  ecode: string;
  ename: string;
  egroup: string;
  dept_name: string | null;
  pl: number;
  cl: number;
  basic: number;
  basic_hr: number;
  inc: number;
  inc_hr: number;
  da: number;
  da_hr: number;
}

export interface PlClDocRow {
  id: number;
  doc_entry: number;
  fne_date: string;
  pname: string;
  doc_date: string;
  line_count: number;
  pl: number;
  cl: number;
  net: number;
  editable: boolean;
  [key: string]: unknown;
}

/** A saved line. */
export interface PlClLine {
  ecode: string;
  ename: string;
  egroup: string;
  dept_name: string;
  op_pl: number;
  op_cl: number;
  from_date: string;
  to_date: string;
  leave: LeaveKind;
  days: number;
  rate: number;
  earn: number;
  ded: number;
  net: number;
}

export interface PlClDoc {
  doc_entry: number;
  fne_date: string;
  pname: string;
  doc_date: string;
  editable: boolean;
  lines: PlClLine[];
}

/** One grid line; the rate is kept as typed. */
export interface GridRow {
  key: number;
  ecode: string;
  ename: string;
  from_date: string;
  to_date: string;
  leave: LeaveKind | "";
  rate: string;
  /** The line as saved: unchanged, it keeps its saved pay. */
  saved?: PlClLine;
}
