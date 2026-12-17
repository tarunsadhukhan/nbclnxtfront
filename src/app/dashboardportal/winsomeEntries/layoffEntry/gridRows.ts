import type { GridRow, LayoffLine, Worker } from "./types";

/** Fill: every worker gets the header's LOF Hr, but never more than the hours worked. */
export const fillRows = (workers: Worker[], lofHr: number): GridRow[] =>
  workers.map((w) => ({ ...w, hr: String(Math.min(lofHr, w.work_hr)) }));

export const toGridRow = ({ layoff_hr, ...w }: LayoffLine): GridRow => ({ ...w, hr: String(layoff_hr) });

/** First problem in the lines, with the row number the user sees; null when they can be saved. */
export function checkRows(rows: GridRow[]): string | null {
  if (rows.length === 0) return "Kindly enter at least one employee entry";
  for (const [i, r] of rows.entries()) {
    const n = Number(r.hr || 0);
    if (!(n >= 0 && n <= r.work_hr)) {
      return `Line ${i + 1}: LOF Hr of ${r.ecode} must be between 0 and the ${r.work_hr} hours worked`;
    }
  }
  return null;
}
