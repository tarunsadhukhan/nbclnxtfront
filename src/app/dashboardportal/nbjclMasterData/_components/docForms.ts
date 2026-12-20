import type { GridColDef } from "@mui/x-data-grid";

/**
 * Types and helpers of the NBJCL Master Data menu: every screen is one entry (key fields on top, lines below)
 * saved as a whole. Backend: src/hrms/nbjclMasterData.py, `${NBJCL_MASTER_DATA}/{screen}/{setup|list|doc|lines|
 * save|delete}`.
 */

export interface Option {
  value: string;
  label: string;
  /** Select columns with filterBy: the value of that line field this option belongs to ("*" = every one). */
  group?: string;
}
export type Options = Record<string, Option[]>;

export interface KeyField {
  key: string;
  label: string;
  kind: "date" | "select";
  /** A blank select is a valid key (legacy entries saved without one). */
  optional?: boolean;
  /** select: only options whose group (comma list, or "*") holds this key's value; changing that key clears this one. */
  filterBy?: string;
  /** Value of a new entry. */
  default?: string;
}

export interface Column {
  key: string;
  label: string;
  /** num/text/select/flag are entered, ro is shown as loaded, calc is worked out (and again on the server). */
  kind: "num" | "flag" | "text" | "select" | "ro" | "calc";
  min?: number;
  max?: number;
  step?: number;
  /** select: only options whose group is this line field's value. */
  filterBy?: string;
  calc?: (v: Record<string, string>) => number;
  width?: number;
  /** num: a blank cell is refused (a typed 0 is fine). */
  required?: boolean;
}

/** Header inputs plus a button that changes every line at once (legacy Revise, or a rate copied to all lines). */
export interface Tool {
  label: string;
  inputs: { key: string; label: string }[];
  /** New lines, or a message saying what is missing. */
  apply: (rows: GridRow[], input: Record<string, string>) => GridRow[] | string;
}

export interface DocForm {
  screen: string;
  title: string;
  keys: KeyField[];
  /** pick: one line per employee (Fill / Add Employee); free: lines typed in (Add Row). */
  lines: "pick" | "free";
  columns: Column[];
  listColumns: GridColDef<DocRow>[];
  note: string;
  /** Defaults of a line added with Add Row. */
  newRow?: Record<string, string>;
  canDelete: boolean;
  searchPlaceholder: string;
  /** Screens that are one list (no key): the list shows one row that opens it. */
  single?: boolean;
  tools?: Tool[];
  /** Exactly one line, always shown: no Fill / Add / remove (single-employee forms). */
  oneLine?: boolean;
  /** Lines loaded from a saved entry can't be changed or removed, only new ones added (legacy Work Type Master). */
  lockSaved?: boolean;
}

export interface DocRow {
  id: string;
  editable: boolean;
  line_count: number;
  [key: string]: unknown;
}

export type ApiLine = Record<string, string | number | null>;
export interface DocData {
  lines: ApiLine[];
  /** Lines Fill puts in the grid; null = no Fill for this key. */
  fill?: ApiLine[] | null;
  /** Employees Add Employee offers. */
  candidates?: Option[];
  editable: boolean;
  note: string;
  /** Read-only facts shown under the key fields, e.g. the previous rate. */
  info?: { label: string; value: string | number | null }[];
  /** Defaults of a new line worked out by the server (e.g. the previous DA Hour). */
  newRow?: ApiLine;
}

/** One grid line; values are kept as typed: numbers as strings, flags "Y" / "N". */
export interface GridRow {
  k: number;
  id?: string;
  ecode?: string;
  ename?: string;
  /** Loaded from the saved entry (see DocForm.lockSaved). */
  saved?: boolean;
  v: Record<string, string>;
}

let seq = 0;
export function toRow(form: DocForm, line: ApiLine): GridRow {
  const v: Record<string, string> = {};
  for (const c of form.columns) {
    if (c.kind === "calc") continue;
    const x = line[c.key];
    v[c.key] = c.kind === "flag" ? (x === "Y" ? "Y" : "N") : x == null ? "" : String(x);
  }
  seq += 1;
  return {
    k: seq,
    id: line.id == null ? undefined : String(line.id),
    ecode: line.ecode == null ? undefined : String(line.ecode),
    ename: line.ename == null ? undefined : String(line.ename),
    v,
  };
}

export function blankRow(form: DocForm, defaults?: ApiLine): GridRow {
  const line: ApiLine = {};
  for (const c of form.columns) {
    line[c.key] = defaults?.[c.key] ?? form.newRow?.[c.key] ?? (c.kind === "flag" ? "N" : "");
  }
  return toRow(form, line);
}

export const cellValue = (c: Column, v: Record<string, string>): string | number =>
  c.kind === "calc" && c.calc ? Math.round(c.calc(v) * 100) / 100 : v[c.key] ?? "";

/** What the server gets for a line. */
export function toApi(form: DocForm, r: GridRow): ApiLine {
  const out: ApiLine = {};
  if (r.id != null) out.id = r.id;
  if (r.ecode != null && form.lines === "pick") out.ecode = r.ecode;
  for (const c of form.columns) {
    if (c.kind === "ro" || c.kind === "calc") continue;
    out[c.key] = c.kind === "num" ? Number(r.v[c.key] || 0) : r.v[c.key] ?? "";
  }
  return out;
}

/** First problem in the lines, with the row number the user sees; null when they can be saved. */
export function checkRows(form: DocForm, rows: GridRow[]): string | null {
  for (const [i, r] of rows.entries()) {
    for (const c of form.columns) {
      if (c.kind !== "num") continue;
      if (c.required && String(r.v[c.key] ?? "").trim() === "") return `Please Enter ${c.label} in Line No - ${i + 1}`;
      const n = Number(r.v[c.key] || 0);
      const lo = c.min ?? 0;
      const hi = c.max ?? 99999999.99;
      if (!(n >= lo && n <= hi)) return `Line ${i + 1}: ${c.label} must be between ${lo} and ${hi}`;
    }
  }
  return null;
}

export const num = (key: string, label: string, max = 99999999.99, min = 0, step = 0.01): Column => ({
  key, label, kind: "num", min, max, step,
});
export const hours = (key: string, label: string): Column => num(key, label, 999.99);
export const flag = (key: string, label: string): Column => ({ key, label, kind: "flag" });
export const ro = (key: string, label: string): Column => ({ key, label, kind: "ro" });

const ddmmyyyy = (v: unknown) => (typeof v === "string" ? v.split("-").reverse().join("-") : "");
export const dateCol = (field = "eff_date", headerName = "EFF. DATE"): GridColDef<DocRow> => ({
  field, headerName, width: 130, valueFormatter: ddmmyyyy,
});
export const countCol = (headerName = "LINES"): GridColDef<DocRow> => ({
  field: "line_count", headerName, type: "number", width: 110,
});
export const totalCol = (headerName: string): GridColDef<DocRow> => ({
  field: "total", headerName, type: "number", width: 150,
});
export const textCol = (field: string, headerName: string): GridColDef<DocRow> => ({
  field, headerName, flex: 1, minWidth: 140,
});
