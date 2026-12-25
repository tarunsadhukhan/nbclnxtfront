/**
 * NBJCL Attendance Fort Night Wise MERGE as PDF: the legacy Crystal report
 * AttendanceRegisterFortNightWiseMERGE_NJB.rpt redrawn with jsPDF, landscape Letter. Rows are the loaded rows of
 * NBJCL Reports > Attendance Register > Attendance Fort Night Wise MERGE (pyhback
 * src/hrms/nbjclAttendanceReports.py fortnight_wise_merge): a heading row per department, its workers, a "Total"
 * row and a closing "Grand Total". Positions are points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface FortnightMergeJob {
  filename: string;
  rows: Row[];
  /** Period (YYYY-MM-DD), at most FORTNIGHT_MAX_DAYS long. */
  fromDate: string;
  toDate: string;
  shift: string;
  dept: string;
}

/** Day columns of the legacy form: the second half of a month has up to 16 days. */
export const FORTNIGHT_MAX_DAYS = 16;

/** Days of a period (YYYY-MM-DD), both ends included. */
export const periodDays = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;

const LEFT = 29.3;
const RIGHT = 760.3;
const TOTAL_RIGHT = 757;
/** Vertical rules: left of each day column and left of the Total column. */
const RULES = [
  255.6, 283.5, 312.5, 340.8, 369.5, 397.8, 427.3, 455, 483.5, 511.3, 539, 567.5, 595.3, 623.8, 652.3, 682, 713,
];
/** Centre of each day heading, and the right edge of the total under it (a worker's hours end 5.7 before). */
const DAY_CENTER = [
  268.3, 298.3, 326.8, 355.3, 383.8, 412.8, 441.3, 469, 497.5, 525.3, 553.3, 581, 609.5, 638.5, 667, 697,
];
const DAY_TOTAL_RIGHT = [
  281.7, 309.7, 338.2, 366.7, 395.2, 424.2, 452.7, 480.5, 509, 536.7, 564.7, 592.5, 621, 650, 678.5, 709,
];
const HOURS_INSET = 5.7;
/** Top of the frame: the first page has the report heading above it. */
const FIRST_TOP = 63.5;
const NEXT_TOP = 23.5;
const BOTTOM = 589.3;
/** Rows must end above this, a little inside the frame. */
const ROWS_END = 588;
const HEIGHT = { dept: 12, worker: 10, total: 12, grand: 14 } as const;
// Helvetica as wide as the legacy Verdana (5.8pt, totals 4.9pt)
const SIZE = 6.5;
const TOTAL_SIZE = 5.5;

const str = (r: Row, k: string) => String(r[k] ?? "").trim();
/** Hours with one decimal; legacy leaves zero blank. */
const hours = (r: Row, k: string) => {
  const n = Number(r[k] ?? 0) || 0;
  return n ? n.toFixed(1) : "";
};

const kindOf = (r: Row): keyof typeof HEIGHT => {
  if (r.grp === "Grand Total") return "grand";
  if (r.grp === "Total") return "total";
  return r.ecode ? "worker" : "dept";
};

/** "02 BATCHING" -> ["02", "BATCHING"]. */
const splitDept = (text: unknown): [string, string] => {
  const s = String(text ?? "");
  const at = s.indexOf(" ");
  return at < 0 ? [s, ""] : [s.slice(0, at), s.slice(at + 1).trim()];
};

/** Build the register and save it under the job's filename. */
export async function saveNbjclFortnightMergePdf(job: FortnightMergeJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => text && doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });
  const rule = (y: number) => doc.setLineWidth(0.5).line(LEFT, y, RIGHT, y);

  const firstDay = Date.parse(job.fromDate);
  const days = Array.from({ length: periodDays(job.fromDate, job.toDate) }, (_, i) =>
    new Date(firstDay + i * 86400000).toISOString().slice(8, 10),
  );

  let top = FIRST_TOP;
  let y = 0;
  const startPage = () => {
    font(true, SIZE);
    doc.text("Unit", 33.3, top + 9.2);
    doc.text("ECode", 68.3, top + 9.2);
    doc.text("EName", 112.5, top + 9.2);
    right("WType", 253, top + 9.2);
    days.forEach((d, i) => center(d, DAY_CENTER[i], top + 8.7));
    center("Total", 735.7, top + 9.2);
    y = top + 15.5;
    rule(y);
  };
  const closePage = (bottom: number) => {
    doc.setLineWidth(0.5);
    for (const x of RULES) doc.line(x, top, x, bottom);
    doc.setLineWidth(1).rect(LEFT, top, RIGHT - LEFT, bottom - top);
  };
  const drawDept = (text: unknown) => {
    const [code, name] = splitDept(text);
    font(true, SIZE);
    doc.text(code, 31.8, y + 9.2);
    doc.text(name, 61.8, y + 9.2);
    rule(y + 12.4);
    y += HEIGHT.dept;
  };

  font(true, SIZE + 1);
  center("Attendance Fort Night Wise MERGE", 394.2, 15.9);
  font(false, SIZE + 1);
  center(`From :${dmy(job.fromDate)}  To :${dmy(job.toDate)}`, 394.2, 29.5);
  startPage();

  let dept: unknown = "";
  for (const r of job.rows) {
    const kind = kindOf(r);
    // a department heading is not left alone at the foot of a page
    const needed = HEIGHT[kind] + (kind === "dept" ? HEIGHT.worker : 0);
    if (y + needed > ROWS_END) {
      closePage(BOTTOM);
      doc.addPage();
      top = NEXT_TOP;
      startPage();
      if (kind === "worker") drawDept(dept);
    }
    if (kind === "dept") {
      dept = r.grp;
      drawDept(dept);
      continue;
    }
    if (kind === "worker") {
      const base = y + 10.2;
      font(false, SIZE);
      doc.text("0", 33.3, base); // single mill: legacy prints unit 0
      doc.text(str(r, "ecode"), 68.3, base);
      doc.text(str(r, "ename"), 112.5, base);
      doc.text(str(r, "work_type"), 229, base);
      days.forEach((_, i) => right(hours(r, `d${i}`), DAY_TOTAL_RIGHT[i] - HOURS_INSET, base));
      right(hours(r, "total"), TOTAL_RIGHT, base);
      rule(y + 12.2);
    } else {
      font(true, SIZE);
      right(kind === "grand" ? "Grand Total :" : `${splitDept(r.ecode)[1]} Total :`, 215.5, y + 9.7);
      font(false, TOTAL_SIZE);
      days.forEach((_, i) => right(hours(r, `d${i}`), DAY_TOTAL_RIGHT[i], y + 8.2));
      right(hours(r, "total"), TOTAL_RIGHT, y + 8.2);
      if (kind === "total") rule(y + 12.4);
    }
    y += HEIGHT[kind];
  }
  closePage(Math.min(y, BOTTOM));

  const pages = doc.getNumberOfPages();
  const [date, time] = printedAt(new Date());
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    font(false, 6.2);
    doc.text(date, 43.5, 599);
    right(time, 126.5, 599);
    font(false, TOTAL_SIZE);
    doc.text(
      `From : ${dmy(job.fromDate)}  To : ${dmy(job.toDate)} Shift : ${job.shift} Dept: ${job.dept}`,
      141.8,
      598.5,
    );
    font(false, 7.2);
    center(`Page ${page} of ${pages}`, 713.8, 597);
  }
  doc.save(job.filename);
}
