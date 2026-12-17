import type { GridRow, Period, PlClLine, Worker } from "./types";

let nextKey = 0;
export const blankRow = (): GridRow => ({
  key: nextKey++, ecode: "", ename: "", from_date: "", to_date: "", leave: "", rate: "",
});

export const toGridRow = (l: PlClLine): GridRow => ({
  key: nextKey++, ecode: l.ecode, ename: l.ename, from_date: l.from_date, to_date: l.to_date, leave: l.leave,
  rate: String(l.rate), saved: l,
});

export const isBlank = (r: GridRow) => !r.ecode && !r.from_date && !r.to_date && !r.leave && !r.rate.trim();

export const dmy = (iso: string) => iso.split("-").reverse().join("-");

/** Days from From to To, both included; 0 until both are there and in order. */
export const daysOf = (r: Pick<GridRow, "from_date" | "to_date">) =>
  r.from_date && r.to_date && r.from_date <= r.to_date
    ? Math.round((Date.parse(r.to_date) - Date.parse(r.from_date)) / 86_400_000) + 1
    : 0;

const unchanged = (r: GridRow) =>
  r.saved != null && r.saved.ecode === r.ecode && r.saved.from_date === r.from_date &&
  r.saved.to_date === r.to_date && r.saved.leave === r.leave && r.saved.rate === Number(r.rate);

const round = (x: number, places: number) => Math.round((x + 1e-9) * 10 ** places) / 10 ** places;

/**
 * Pay of a line, to show while typing; the backend's _pay() works out what is saved. Null while incomplete.
 */
export function payOf(r: GridRow, w: Worker | undefined): { earn: number; ded: number; net: number } | null {
  if (r.saved && unchanged(r)) return r.saved;
  const days = daysOf(r);
  const rate = Number(r.rate);
  if (!w || !days || !(rate > 0)) return null;
  const part = (amt: number, hr: number) => (hr ? round((amt * days * 8) / hr, 2) : 0);
  const earn = round(part(rate, w.basic_hr) + part(w.inc, w.inc_hr) + part(w.da, w.da_hr), 2);
  const pf = w.egroup.toUpperCase() === "RETIRE" ? 0 : round(earn * 0.0833, 0) + round(earn * 0.0167, 0);
  const ded = pf + Math.ceil(earn * 0.0075 - 1e-9);
  return { earn, ded, net: round(earn - ded, 0) };
}

/** First problem in the filled lines, with the row number the user sees; null when they can be saved. */
export function checkRows(rows: GridRow[], period: Period, workers: Map<string, Worker>): string | null {
  const seen = new Map<string, number>();
  for (const [i, r] of rows.entries()) {
    if (isBlank(r)) continue;
    const at = `Line ${i + 1}: `;
    if (!r.ecode) return `Kindly enter Employee Code/Name, in line no. ${i + 1}`;
    const first = seen.get(r.ecode);
    if (first != null) return `${at}employee ${r.ecode} already selected in line no. ${first}`;
    seen.set(r.ecode, i + 1);
    if (!r.from_date) return `${at}From Date can't be blank`;
    if (!r.to_date) return `${at}To Date can't be blank`;
    if (r.from_date > r.to_date) return `${at}To Date can't be earlier than From Date`;
    if (r.from_date < period.from || r.to_date > period.value) {
      return `${at}dates must be from ${dmy(period.from)} to ${dmy(period.value)}`;
    }
    if (!r.leave) return `${at}select PL or CL`;
    if (!(Number(r.rate) > 0)) return `${at}Basic Rate must be more than 0`;
    const w = workers.get(r.ecode);
    const balance = w && (r.leave === "PL" ? w.pl : w.cl);
    if (!unchanged(r) && balance != null && daysOf(r) > balance) {
      return `${at}${daysOf(r)} day(s) ${r.leave} taken by ${r.ecode}, balance ${r.leave} is ${balance}`;
    }
  }
  return seen.size ? null : "Kindly enter at least one employee entry";
}
