import type { AdjDocLine, AmountKey, GridRow } from "./types";

/** Grid columns in the legacy order, with the backend's limit for each. */
export const AMOUNTS: { key: AmountKey; label: string; max: number; step: number }[] = [
  { key: "adj_hr", label: "Adj HR", max: 999.99, step: 0.5 },
  { key: "adj_amt", label: "Adj Amt", max: 999.999, step: 0.01 },
  { key: "npf_amt", label: "NPF Amt", max: 99999.99, step: 0.01 },
  { key: "pf_amt", label: "PF Amt", max: 99999.99, step: 0.01 },
];

let nextKey = 0;
export const blankRow = (): GridRow => ({
  key: nextKey++, ecode: "", ename: "", adj_hr: "", adj_amt: "", npf_amt: "", pf_amt: "",
});

const show = (n: number) => (n ? String(n) : "");
export const toGridRow = (l: AdjDocLine): GridRow => ({
  key: nextKey++, ecode: l.ecode, ename: l.ename,
  adj_hr: show(l.adj_hr), adj_amt: show(l.adj_amt), npf_amt: show(l.npf_amt), pf_amt: show(l.pf_amt),
});

export const isBlank = (r: GridRow) => r.ecode === "" && AMOUNTS.every((a) => r[a.key].trim() === "");

/** First problem in the filled lines, with the row number the user sees; null when they can be saved. */
export function checkRows(rows: GridRow[]): string | null {
  const seen = new Map<string, number>();
  let filled = 0;
  for (const [i, r] of rows.entries()) {
    if (isBlank(r)) continue;
    filled++;
    if (!r.ecode) return `Kindly enter Employee Code/Name, in line no. ${i + 1}`;
    const first = seen.get(r.ecode);
    if (first != null) return `Line ${i + 1}: employee ${r.ecode} already selected in line no. ${first}`;
    seen.set(r.ecode, i + 1);
    for (const a of AMOUNTS) {
      const n = Number(r[a.key] || 0);
      if (!Number.isFinite(n)) return `Line ${i + 1}: ${a.label} must be a number`;
      if (Math.abs(n) > a.max) return `Line ${i + 1}: ${a.label} must be between -${a.max} and ${a.max}`;
    }
  }
  return filled ? null : "Kindly enter at least one employee entry";
}

export const totalOf = (rows: GridRow[], key: AmountKey) => rows.reduce((t, r) => t + (Number(r[key]) || 0), 0);
