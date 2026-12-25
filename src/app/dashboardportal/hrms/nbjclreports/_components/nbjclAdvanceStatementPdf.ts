/**
 * NBJCL Advance Statement [ Worker ] and [ STAFF ] as PDF: the legacy Crystal reports AdvanceStatement_Worker_NJB
 * and AdvanceStatement_Staff_NJB (one form, two titles) redrawn with jsPDF, portrait A4. Rows are the loaded rows
 * of NBJCL Reports > New (pyhback src/hrms/nbjclreports/outsider.py _advance_statement): one row per employee and
 * a "Grand Total". Positions are points measured from the legacy prints.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface AdvanceStatementJob {
  filename: string;
  staff: boolean;
  rows: Row[];
  /** Fortnight end (YYYY-MM-DD). */
  date: string;
  company: string;
}

const LEFT = 41.5;
const RIGHT = 569.5;
const CENTER = 309;
/** Left-aligned columns: [heading, field, x]. */
const TEXTS: [string, string, number][] = [
  ["ECode", "ecode", 57.2],
  ["CardNo", "card", 100.8],
  ["EName", "ename", 167.2],
];
/** Right-aligned amounts: [heading, field, right edge]. */
const AMOUNTS: [string, string, number][] = [
  ["Spl Adv Ded", "spl", 382.5],
  ["Spl Adv Bal", "spl_bal", 441.5],
  ["Advance", "adv", 503.5],
  ["AdvanceBal", "adv_bal", 561.5],
];
const FRAME_TOP = 56.8;
const FRAME_BOTTOM = 790.2;
const FIRST_ROW = 80.6;
const ROW_HEIGHT = 16;
/** Leaves room under the last row for the total. */
const ROWS_PER_PAGE = 44;
const SIZE = 7.3; // Helvetica as wide as the legacy 6.6pt Verdana

const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;
/** Two decimals without commas, "-" for none. */
const amount = (r: Row, k: string) => (num(r, k) ? num(r, k).toFixed(2) : "-");
const totalAmount = (r: Row, k: string) =>
  num(r, k).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Build the statement and save it under the job's filename. */
export async function saveNbjclAdvanceStatementPdf(job: AdvanceStatementJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });

  const employees = job.rows.filter((r) => r.ecode !== "Grand Total");
  const total = job.rows.find((r) => r.ecode === "Grand Total");
  const pages = Math.max(1, Math.ceil(employees.length / ROWS_PER_PAGE));
  const title = `Advance Statement [ ${job.staff ? "STAFF" : "Worker"} ]`;
  const [date, time] = printedAt(new Date());

  for (let page = 1; page <= pages; page += 1) {
    if (page > 1) doc.addPage();
    font(true, 9);
    // the legacy print abbreviates the company name
    center(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), CENTER, 22.8);
    font(true, SIZE);
    center(title, CENTER, 35.3);
    const half = doc.getTextWidth(title) / 2;
    doc.setDrawColor(0).setLineWidth(0.6).line(CENTER - half, 36.2, CENTER + half, 36.2);
    doc.text(`Date :  ${dmy(job.date)}`, 46.8, 52.5);

    doc.setLineWidth(0.5).rect(LEFT, FRAME_TOP, RIGHT - LEFT, FRAME_BOTTOM - FRAME_TOP);
    doc.line(LEFT, 71.1, RIGHT, 71.1);
    for (const [heading, , x] of TEXTS) doc.text(heading, x, 66.3);
    for (const [heading, , x] of AMOUNTS) right(heading, x, 66.3);

    font(false, SIZE);
    doc.setDrawColor(128);
    const start = (page - 1) * ROWS_PER_PAGE;
    const shown = employees.slice(start, start + ROWS_PER_PAGE);
    shown.forEach((r, i) => {
      const y = FIRST_ROW + i * ROW_HEIGHT;
      for (const [, field, x] of TEXTS) doc.text(String(r[field] ?? "").trim(), x, y);
      for (const [, field, x] of AMOUNTS) right(amount(r, field), x, y);
      doc.line(LEFT + 0.7, y + 6.2, RIGHT - 0.3, y + 6.2);
    });
    if (page === pages && total) {
      const y = FIRST_ROW + shown.length * ROW_HEIGHT - 0.8;
      font(true, SIZE);
      for (const [, field, x] of AMOUNTS) right(totalAmount(total, field), x, y);
      // only the staff form rules off the total
      if (job.staff) doc.setDrawColor(0).line(LEFT, y + 4, RIGHT, y + 4);
    }

    font(false, 6.4);
    doc.text(`${date} ${time}`, 45, 799);
    doc.text(`Page ${page} of ${pages}`, 467.5, 798.5);
  }
  doc.save(job.filename);
}
