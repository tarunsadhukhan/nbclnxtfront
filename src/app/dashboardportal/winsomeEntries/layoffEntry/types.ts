/** Types for Winsome Entries > Layoff Entry (backend: src/hrms/winsomeLayoff.py). */

export interface Option {
  value: string;
  label: string;
}

export interface LayoffSetup {
  shifts: Option[];
  depts: Option[];
  ocps: (Option & { dept_code: string })[];
}

/** A document: one date + shift + department + occupation. */
export interface DocKey {
  wdate: string;
  wshift: string;
  dept_code: string;
  ocp_code: string;
}

export interface LayoffDocRow extends DocKey {
  id: string;
  dept_name: string;
  ocp_name: string;
  line_count: number;
  layoff_hr: number;
  editable: boolean;
  [key: string]: unknown;
}

/** A worker of the approved daily attendance. */
export interface Worker {
  entry_id: string;
  ecode: string;
  ename: string;
  grade: string;
  work_type: string;
  work_hr: number;
}

export type LayoffLine = Worker & { layoff_hr: number };

/** One grid line; the hours are kept as typed. */
export type GridRow = Worker & { hr: string };
