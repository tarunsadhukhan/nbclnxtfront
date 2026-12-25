/**
 * NBJCL Leave Register as PDF: the legacy Crystal report LeaveRegister_NJB.rpt redrawn with jsPDF, portrait Letter.
 * Rows are the loaded rows of NBJCL Reports > Attendance Register > Leave Register (pyhback
 * src/hrms/nbjclAttendanceReports.py leave_register): a heading row per department and its leaves. The grid's
 * total rows are left out, as the legacy form has none. Positions are points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface LeaveRegisterJob {
  filename: string;
  rows: Row[];
  /** Period (YYYY-MM-DD). */
  fromDate: string;
  toDate: string;
  company: string;
}

const LEFT = 20;
const RIGHT = 590.8;
const CENTER = 304.1;
const SLNO_CENTER = 38;
const DAYS_RIGHT = 569.2;
/** Left-aligned columns: [heading, field, x]. */
const COLS: [string, string, number][] = [
  ["ECode", "ecode", 51.8],
  ["CardNo", "card", 94],
  ["ESINo", "esi", 136],
  ["Name", "ename", 210.8],
  ["LeaveType", "leave_type", 347.2],
  ["FromDate", "from_date", 418.5],
  ["ToDate", "to_date", 470.5],
];
/** Leave names of the tenant's master as the legacy form prints them. */
const LEGACY_LEAVE_NAME: Record<string, string> = { "PAID LEAVE": "STL Leave", "SICK LEAVE": "ESI Leave" };

const TOP = 21;
const ROWS_TOP = 84;
const BOTTOM = 760.5;
const DEPT_HEIGHT = 14;
/** Height of a department heading repeated at the top of a page. */
const REPEATED_DEPT_HEIGHT = 13;
const ROW_HEIGHT = 13.75;
const GREY = 128;
const BAND_GREY = 192;
// Helvetica as wide as the legacy Verdana (6.6pt, headings 5.8pt)
const SIZE = 7.3;
const HEAD_SIZE = 6.7;

const str = (r: Row, k: string) => String(r[k] ?? "").trim();
const isTotal = (r: Row) => r.grp === "Total" || r.grp === "Grand Total";

/** Build the register and save it under the job's filename. */
export async function saveNbjclLeaveRegisterPdf(job: LeaveRegisterJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });
  const rule = (y: number, grey = 0) => doc.setDrawColor(grey).setLineWidth(0.5).line(LEFT, y, RIGHT, y);

  let y = ROWS_TOP;
  const startPage = () => {
    font(true, SIZE + 0.5);
    // the legacy print abbreviates the company name
    center(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), CENTER, 30);
    center("LEAVE REGISTER", CENTER, 41.2);
    center(`From :${dmy(job.fromDate)}  To :${dmy(job.toDate)}`, CENTER, 53.2);
    font(true, HEAD_SIZE);
    doc.text("SlNo", 29.4, 77.8);
    for (const [heading, , x] of COLS) doc.text(heading, x, 77.8);
    right("Days", DAYS_RIGHT, 77.8);
    rule(68.5);
    rule(83.8);
    y = ROWS_TOP;
  };
  const closePage = (bottom: number) =>
    doc.setDrawColor(0).setLineWidth(1).rect(LEFT, TOP, RIGHT - LEFT, bottom - TOP);
  const drawDept = (text: string, repeated: boolean) => {
    doc.setFillColor(BAND_GREY, BAND_GREY, BAND_GREY).rect(LEFT, y + 0.25, 569.2, 13, "F");
    font(true, SIZE + 0.2);
    doc.text(text, 31.4, y + 8.2);
    if (!repeated) rule(y + 14.2, GREY);
    y += repeated ? REPEATED_DEPT_HEIGHT : DEPT_HEIGHT;
  };

  startPage();
  let dept = "";
  for (const r of job.rows) {
    if (isTotal(r)) continue;
    const isDept = !r.ecode;
    // a department heading is not left alone at the foot of a page
    if (y + ROW_HEIGHT + (isDept ? DEPT_HEIGHT : 0) > BOTTOM) {
      closePage(759.8);
      doc.addPage();
      startPage();
      if (!isDept) drawDept(dept, true);
    }
    if (isDept) {
      dept = str(r, "grp");
      drawDept(dept, false);
      continue;
    }
    font(false, SIZE);
    center(str(r, "slno"), SLNO_CENTER, y + 8.2);
    for (const [, field, x] of COLS) {
      const text = str(r, field);
      doc.text(field === "leave_type" ? (LEGACY_LEAVE_NAME[text.toUpperCase()] ?? text) : text, x, y + 8.2);
    }
    right(str(r, "days"), DAYS_RIGHT, y + 8.2);
    rule(y + 13.95, GREY);
    y += ROW_HEIGHT;
  }
  rule(y);
  closePage(Math.min(y + 12.5, 759.8));

  const pages = doc.getNumberOfPages();
  const printed = printedAt(new Date()).join(" ");
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    font(false, 6.4);
    doc.text(printed, 96.4, 768.5);
    font(false, 7.2);
    doc.text(`Page ${page} of ${pages}`, 525, 768);
  }
  doc.save(job.filename);
}
