/**
 * NBJCL PF Loan Register Summary as PDF: the legacy report PFLoanRegisterSummary_NJB.rpt redrawn with jsPDF,
 * landscape Letter. Rows are the loaded rows of NBJCL Reports > Loan & Advances > PF Loan Register Summay
 * (pyhback src/hrms/nbjclreports/loans.py _summary): one row per employee and a "Grand Total". Positions are
 * points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface PfLoanSummaryJob {
  filename: string;
  rows: Row[];
  /** Period (YYYY-MM-DD). */
  fromDate: string;
  toDate: string;
  company: string;
}

const LEFT = 40.5;
const RIGHT = 771.5;
const CENTER = 405.5;
/** Pairs of columns: [heading, centre, capital field, interest field, right edges of the two]. */
const PAIRS: [string, number, string, string, number, number][] = [
  ["Opening", 283, "op", "op_int", 280.6, 334.5],
  ["Addition", 391.8, "loan", "loan_int", 389.4, 443.2],
  ["Adjustment", 500.5, "repay", "repay_int", 498.2, 552],
  ["Return", 608.7, "ded", "ded_int", 606.4, 660.2],
  ["Closing", 718, "bal", "bal_int", 714.6, 769.5],
];
const NAME_RULE = 230;
/** Right of each pair but the last. */
const PAIR_RULES = [336.2, 445, 553, 662.8];
/** Dotted rules between a pair's capital and interest. */
const MIDDLE_RULES = [281.8, 391.5, 499.8, 607.8, 716];
/** Top of the frame: the first page has the report heading above it. */
const FIRST_TOP = 58.8;
const NEXT_TOP = 18.5;
const BOTTOM = 576;
const HEAD_HEIGHT = 26.2;
const ROW_HEIGHT = 14.5;
const TOTAL_HEIGHT = 15.4;
const GREY = 128;
const SIZE = 7.3; // Helvetica as wide as the legacy 6.6pt Verdana
const TOTAL_SIZE = 6.4;

const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;
/** Two decimals without commas, "-" for none. */
const amount = (r: Row, k: string) => (num(r, k) ? num(r, k).toFixed(2) : "-");
const totalAmount = (r: Row, k: string) =>
  num(r, k).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Build the register and save it under the job's filename. */
export async function saveNbjclPfLoanSummaryPdf(job: PfLoanSummaryJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });
  const stroke = (x1: number, y1: number, x2: number, y2: number, grey = GREY) =>
    doc.setDrawColor(grey).setLineWidth(0.5).line(x1, y1, x2, y2);

  const employees = job.rows.filter((r) => r.emp !== "Grand Total");
  const total = job.rows.find((r) => r.emp === "Grand Total");

  let top = FIRST_TOP;
  let y = 0; // top of the next row
  const startPage = () => {
    font(true, SIZE);
    doc.text("Employee", 44, top + 21.1);
    for (const [heading, x] of PAIRS) center(heading, x, top + 9.7);
    font(false, SIZE);
    for (const [, x] of PAIRS) {
      center("Capital", x - 26.9, top + 21.7);
      center("Interest", x + 26.3, top + 21.7);
    }
    stroke(NAME_RULE, top + 12.7, RIGHT, top + 12.7);
    stroke(NAME_RULE, top, NAME_RULE, top + HEAD_HEIGHT);
    stroke(LEFT, top + HEAD_HEIGHT, RIGHT, top + HEAD_HEIGHT);
    y = top + HEAD_HEIGHT;
  };
  /** Frame the page; the pair rules end with the last employee row. */
  const closePage = (rowsEnd: number) => {
    for (const x of PAIR_RULES) stroke(x, top, x, rowsEnd);
    doc.setDrawColor(0).setLineWidth(1).rect(LEFT, top, RIGHT - LEFT, BOTTOM - top);
  };
  const newPage = () => {
    closePage(y);
    doc.addPage();
    top = NEXT_TOP;
    startPage();
  };

  font(true, 9);
  // the legacy print abbreviates the company name
  center(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), CENTER, 29.5);
  font(true, SIZE);
  center("PF Loan Register Summary", CENTER, 43.5);
  center(`From : ${dmy(job.fromDate)} To : ${dmy(job.toDate)}`, CENTER, 53.2);
  startPage();

  for (const r of employees) {
    if (y + ROW_HEIGHT > BOTTOM) newPage();
    font(false, SIZE);
    doc.text(String(r.emp ?? ""), 44, y + 9.7);
    for (const [, , cap, int, capRight, intRight] of PAIRS) {
      right(amount(r, cap), capRight, y + 9.7);
      right(amount(r, int), intRight, y + 9.7);
    }
    stroke(NAME_RULE, y, NAME_RULE, y + ROW_HEIGHT);
    doc.setLineWidth(0.3).setLineDashPattern([1, 3], 0);
    for (const x of MIDDLE_RULES) doc.line(x, y + 1, x, y + ROW_HEIGHT - 1);
    doc.setLineDashPattern([], 0);
    y += ROW_HEIGHT;
    stroke(LEFT, y, RIGHT, y);
  }

  if (total) {
    if (y + TOTAL_HEIGHT > BOTTOM) newPage();
    font(false, TOTAL_SIZE);
    for (const [, , cap, int, capRight, intRight] of PAIRS) {
      right(totalAmount(total, cap), capRight, y + 10.1);
      right(totalAmount(total, int), intRight, y + 10.1);
    }
    stroke(LEFT, y, RIGHT, y, 0);
    stroke(LEFT, y + TOTAL_HEIGHT, RIGHT, y + TOTAL_HEIGHT, 0);
  }
  closePage(y);

  const [date, clock] = printedAt(new Date()); // 24/12/2026, 3:34:05PM
  const time = clock.replace(/:\d\d([AP]M)$/, (_, half: string) => ` ${half.toLowerCase()}`);
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    font(false, SIZE);
    doc.text(date.replace(/\//g, "-"), 37.5, 586.5);
    right(time, 125.9, 586.5);
    right(`Page ${page} of ${pages}`, 770.8, 586.5);
  }
  doc.save(job.filename);
}
