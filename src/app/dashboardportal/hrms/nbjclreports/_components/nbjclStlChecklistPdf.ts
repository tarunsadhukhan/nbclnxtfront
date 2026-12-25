/**
 * NBJCL STL Checklist and STL Payment Checklist as PDF: the legacy Crystal reports STLChecklist_NJB.rpt and
 * STLPaymentCheckList_NJB.rpt (one form, two titles) redrawn with jsPDF, portrait A4. Rows are the loaded rows of
 * NBJCL Reports > Wages (pyhback src/hrms/nbjclreports/wages.py _stl): one row per leave and a "Grand Total".
 * Positions are points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface StlChecklistJob {
  filename: string;
  title: "STL Checklist" | "STL Payment Checklist";
  rows: Row[];
  /** Fortnight end (YYYY-MM-DD). */
  date: string;
  company: string;
}

const LEFT = 41.5;
const RIGHT = 579.5;
const CENTER = 309;
const SLNO_RIGHT = 62.4;
const DAYS_RIGHT = 577.2;
const FRAME_TOP = 56.8;
const FRAME_BOTTOM = 790.2;
const FIRST_ROW = 82.1;
const ROW_HEIGHT = 15.25;
/** Leaves room under the last row for the total. */
const ROWS_PER_PAGE = 46;
const SIZE = 7.3; // Helvetica as wide as the legacy 6.6pt Verdana

/** Whole days without decimals. */
const days = (r: Row) => String(Number(r.days ?? 0) || 0);

/** Build the checklist and save it under the job's filename. */
export async function saveNbjclStlChecklistPdf(job: StlChecklistJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });

  const leaves = job.rows.filter((r) => r.grp !== "Grand Total");
  const total = job.rows.find((r) => r.grp === "Grand Total");
  const pages = Math.max(1, Math.ceil(leaves.length / ROWS_PER_PAGE));
  const [date, time] = printedAt(new Date());

  for (let page = 1; page <= pages; page += 1) {
    if (page > 1) doc.addPage();
    font(true, 9);
    // the legacy print abbreviates the company name
    center(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), CENTER, 22.8);
    font(true, SIZE);
    center(job.title, CENTER, 35.3);
    const half = doc.getTextWidth(job.title) / 2;
    doc.setDrawColor(0, 0, 0).setLineWidth(0.6).line(CENTER - half, 36.2, CENTER + half, 36.2);
    doc.text(`Date :  ${dmy(job.date)}`, 46.8, 52.5);
    font(false, SIZE);
    doc.setTextColor(128, 0, 0);
    right("** Year wise STL not entered.", 571.3, 52.3);
    doc.setTextColor(0, 0, 0);

    doc.setLineWidth(0.5).rect(LEFT, FRAME_TOP, RIGHT - LEFT, FRAME_BOTTOM - FRAME_TOP);
    doc.line(LEFT, 72.1, RIGHT, 72.1);
    font(true, SIZE);
    right("SlNo", SLNO_RIGHT, 66.3);
    doc.text("ECode", 77.2, 66.3);
    doc.text("EName", 121.2, 66.3);
    center("DEPT", 284.2, 66.3);
    center("GR", 332.6, 66.3);
    center("STL From", 392.5, 66.3);
    center("STL To", 446.2, 66.3);
    center("PAY IN", 500.7, 66.3);
    right("STL Days", 570.1, 66.3);

    font(false, SIZE);
    doc.setDrawColor(128, 128, 128);
    const start = (page - 1) * ROWS_PER_PAGE;
    const shown = leaves.slice(start, start + ROWS_PER_PAGE);
    shown.forEach((r, i) => {
      const y = FIRST_ROW + i * ROW_HEIGHT;
      right(String(r.grp ?? ""), SLNO_RIGHT, y);
      doc.text(String(r.ecode ?? ""), 77.2, y);
      doc.text(String(r.ename ?? ""), 121.2, y);
      center(String(r.dept ?? ""), 284.2, y);
      center(String(r.gr ?? ""), 332.6, y);
      center(String(r.from_date ?? ""), 392.5, y);
      center(String(r.to_date ?? ""), 446.2, y);
      center(String(r.pay_in ?? ""), 500.7, y);
      right(days(r), DAYS_RIGHT, y);
      doc.line(LEFT + 0.7, y + 5.5, RIGHT - 0.3, y + 5.5);
    });
    if (page === pages && total) {
      font(true, SIZE);
      right(days(total), DAYS_RIGHT, FIRST_ROW + shown.length * ROW_HEIGHT - 0.75);
    }

    font(false, 6.4);
    doc.text(`${date} ${time}`, 45, 799);
    doc.text(`Page ${page} of ${pages}`, 467.5, 798.5);
  }
  doc.save(job.filename);
}
